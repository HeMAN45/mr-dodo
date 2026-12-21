const test = require("node:test");
const assert = require("node:assert/strict");
const {
  DodoStore,
  MINUTE,
  chooseDelay,
  contextKey,
  nextWaterAt,
} = require("../desktop/store.cjs");

const noon = new Date(2026, 11, 21, 12, 0, 0).getTime();
function withStore(fn) {
  const store = new DodoStore(":memory:");
  try {
    fn(store);
  } finally {
    store.close();
  }
}

test("a laptop resuming after hours queues just one water reminder", () =>
  withStore((store) => {
    store.saveSettings({ waterInterval: 30 }, noon);
    const wake = noon + 8 * 60 * MINUTE;
    const event = store.nextReminder(wake);
    assert.equal(event.kind, "water");
    assert.equal(store.nextReminder(wake), null);
    store.respond(event.id, "accept", 5, wake);
    assert.equal(store.nextReminder(wake), null);
    assert.equal(store.snapshot(wake).stats.water, 1);
    assert.equal(store.snapshot(wake).nextWater, wake + 30 * MINUTE);
  }));

test("fixed daily times work with interval disabled", () => {
  assert.equal(
    nextWaterAt(
      { waterEnabled: true, waterInterval: 0, waterTimes: ["12:30", "17:00"] },
      noon,
    ),
    noon + 30 * MINUTE,
  );
  assert.equal(
    nextWaterAt(
      { waterEnabled: false, waterInterval: 30, waterTimes: ["12:30"] },
      noon,
    ),
    null,
  );
});

test("a snoozed reminder survives session restart and is delivered only when due", () =>
  withStore((store) => {
    store.saveSettings({ waterInterval: 1 }, noon);
    const at = noon + MINUTE;
    const event = store.nextReminder(at);
    store.respond(event.id, "snooze", 5, at);
    store.startSession(at + 2 * MINUTE);
    assert.equal(store.nextReminder(at + 4 * MINUTE), null);
    assert.equal(store.nextReminder(at + 5 * MINUTE).id, event.id);
  }));

test("quiet hours hold reminders until the user is available", () =>
  withStore((store) => {
    const night = new Date(2026, 11, 21, 23, 0).getTime();
    store.saveSettings(
      {
        waterEnabled: false,
        quietEnabled: true,
        quietStart: "22:00",
        quietEnd: "07:00",
      },
      night,
    );
    store.upsertTask(
      { title: "Review lecture", due_at: night, priority: "normal" },
      night,
    );
    assert.equal(store.nextReminder(night), null);
    const morning = new Date(2026, 11, 22, 7, 0).getTime();
    assert.equal(store.nextReminder(morning).kind, "task");
  }));

test("focus holds flexible reminders while expiring the timer persists the completed session", () =>
  withStore((store) => {
    store.saveSettings({ waterEnabled: false }, noon);
    store.upsertTask(
      { title: "Read notes", due_at: noon, priority: "normal" },
      noon,
    );
    store.startFocus(10, noon);
    assert.equal(store.nextReminder(noon + 5 * MINUTE), null);
    store.queueDue(noon + 10 * MINUTE);
    assert.equal(store.snapshot(noon + 10 * MINUTE).focus.phase, "break");
    assert.equal(store.snapshot(noon + 10 * MINUTE).stats.focus, 1);
  }));

test("recurring task completion advances its occurrence without duplicating reminder", () =>
  withStore((store) => {
    store.saveSettings({ waterEnabled: false }, noon);
    const t = store.upsertTask(
      { title: "Read", due_at: noon, repeat_days: 1 },
      noon,
    );
    const reminder = store.nextReminder(noon);
    store.respond(reminder.id, "accept", 5, noon);
    const updated = store.snapshot(noon).tasks.find((task) => task.id === t.id);
    assert.equal(updated.completed_at, null);
    assert.ok(updated.due_at > noon);
    assert.equal(store.nextReminder(noon), null);
    assert.equal(store.snapshot(noon).stats.completed, 1);
  }));

test("adaptive decisions defer only after negative feedback and credit the selected action", () =>
  withStore((store) => {
    store.saveSettings(
      { adaptive: true, waterInterval: 1, maxDelayMinutes: 15 },
      noon,
    );
    const at = noon + MINUTE,
      context = contextKey("water", at);
    assert.equal(chooseDelay([], 15), 0);
    for (let i = 0; i < 4; i++) store.learn(context, 0, -1);
    assert.equal(store.nextReminder(at), null);
    const pending = store.snapshot(at).reminders[0];
    assert.ok(pending.action > 0 && pending.action <= 15);
    assert.ok(pending.due_at > at);
    const event = store.nextReminder(pending.due_at);
    assert.equal(event.id, pending.id);
    store.respond(event.id, "accept", 5, pending.due_at);
    assert.equal(
      store.banditStats(context).find((row) => row.action === pending.action)
        .reward,
      1,
    );
  }));

test("activity consent and the previous active instant are tracked separately", () =>
  withStore((store) => {
    store.startSession(noon);
    store.heartbeat(noon + MINUTE, 10, false);
    assert.equal(store.snapshot().activity.lastActiveAt, null);
    store.heartbeat(noon + 2 * MINUTE, 17, true);
    const active = noon + 2 * MINUTE - 17_000;
    assert.equal(store.snapshot().activity.lastActiveAt, active);
    store.startSession(noon + 10 * MINUTE);
    assert.equal(store.snapshot().activity.previousActiveAt, active);
  }));

test("an interrupted on-screen reminder is recovered rather than lost", () =>
  withStore((store) => {
    store.saveSettings({ waterEnabled: false }, noon);
    store.upsertTask(
      { title: "Submit assignment", due_at: noon, priority: "urgent" },
      noon,
    );
    const event = store.nextReminder(noon);
    store.startSession(noon + 10 * MINUTE);
    assert.equal(store.nextReminder(noon + 10 * MINUTE).id, event.id);
  }));
