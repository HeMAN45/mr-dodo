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

test("specific-time mode stops interval reminders immediately and remembers both schedules", () =>
  withStore((store) => {
    store.saveSettings({ waterInterval: 5, waterTimes: ["13:00"] }, noon);
    assert.equal(store.settings().waterScheduleMode, "both");
    const scheduled = store.nextReminder(noon + 5 * MINUTE);
    store.respond(scheduled.id, "snooze", 5, noon + 5 * MINUTE);
    store.saveSettings({ waterScheduleMode: "times" }, noon + 6 * MINUTE);
    assert.equal(store.settings().waterInterval, 5);
    assert.equal(store.snapshot().reminders.length, 0);
    assert.equal(store.snapshot().nextWater, noon + 60 * MINUTE);
    assert.equal(store.nextReminder(noon + 10 * MINUTE), null);
    const fixed = store.nextReminder(noon + 60 * MINUTE);
    assert.equal(fixed.kind, "water");
    assert.notEqual(fixed.id, scheduled.id);
    store.respond(fixed.id, "accept", 5, noon + 60 * MINUTE);
    assert.equal(store.nextReminder(noon + 65 * MINUTE), null);
    store.saveSettings({ waterScheduleMode: "interval" }, noon + 66 * MINUTE);
    assert.deepEqual(store.settings().waterTimes, ["13:00"]);
    assert.equal(store.snapshot().nextWater, noon + 71 * MINUTE);
    store.saveSettings({ waterScheduleMode: "times" }, noon + 72 * MINUTE);
    assert.equal(
      store.snapshot().nextWater,
      new Date(2026, 11, 22, 13, 0).getTime(),
    );
  }));

test("selecting specific times without any times stops reminders until the first time is added", () =>
  withStore((store) => {
    store.saveSettings({ waterInterval: 5 }, noon);
    const active = store.nextReminder(noon + 5 * MINUTE);
    store.saveSettings({ waterScheduleMode: "times" }, noon + 5 * MINUTE);
    assert.equal(store.snapshot().nextWater, null);
    assert.equal(store.snapshot().reminders.length, 0);
    assert.equal(store.respond(active.id, "accept"), null);
    assert.equal(store.nextReminder(noon + 10 * MINUTE), null);
    store.saveSettings(
      { waterScheduleMode: "times", waterTimes: ["12:30"] },
      noon + 10 * MINUTE,
    );
    assert.equal(store.nextReminder(noon + 29 * MINUTE), null);
    assert.equal(store.nextReminder(noon + 30 * MINUTE).kind, "water");
  }));

test("movement breaks can use daily times, independently of hydration and task deadlines", () =>
  withStore((store) => {
    store.saveSettings(
      { waterEnabled: false, breakEnabled: true, breakInterval: 5 },
      noon,
    );
    store.saveSettings(
      { breakScheduleMode: "times", breakTimes: ["12:45"] },
      noon + MINUTE,
    );
    assert.equal(store.snapshot().nextBreak, noon + 45 * MINUTE);
    assert.equal(store.nextReminder(noon + 5 * MINUTE), null);
    const task = store.upsertTask(
      { title: "Submit notes", due_at: noon + 20 * MINUTE },
      noon,
    );
    const taskReminder = store.nextReminder(noon + 20 * MINUTE);
    assert.equal(taskReminder.task_id, task.id);
    store.respond(taskReminder.id, "accept", 5, noon + 20 * MINUTE);
    assert.equal(store.nextReminder(noon + 30 * MINUTE), null);
    const breakReminder = store.nextReminder(noon + 45 * MINUTE);
    assert.equal(breakReminder.kind, "break");
    store.respond(breakReminder.id, "accept", 5, noon + 45 * MINUTE);
    assert.equal(store.nextReminder(noon + 50 * MINUTE), null);
    store.saveSettings({ breakScheduleMode: "interval" }, noon + 51 * MINUTE);
    assert.equal(store.snapshot().nextBreak, noon + 56 * MINUTE);
    assert.deepEqual(store.settings().breakTimes, ["12:45"]);
  }));

test("existing interval, daily-only and mixed reminder preferences survive the schedule mode upgrade", () =>
  withStore((store) => {
    for (const [interval, times, expected] of [
      [30, [], "interval"],
      [0, ["13:00"], "times"],
      [30, ["13:00"], "both"],
    ]) {
      store.set("settings", {
        waterEnabled: true,
        waterInterval: interval,
        waterTimes: times,
        breakEnabled: true,
        breakInterval: 50,
      });
      const settings = store.settings();
      assert.equal(settings.waterScheduleMode, expected);
      assert.equal(settings.waterInterval, interval);
      assert.deepEqual(settings.waterTimes, times);
      assert.equal(settings.breakScheduleMode, "interval");
      assert.equal(settings.breakInterval, 50);
    }
  }));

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
