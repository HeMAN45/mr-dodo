const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DodoStore, MINUTE, contextKey } = require("../desktop/store.cjs");

const at = (day, hour, minute = 0) =>
  new Date(2026, 11, 21 + day, hour, minute).getTime();

test("four weeks of real reminder feedback learn busy mornings across daily restarts", () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "dodo-soak-"));
  const filename = path.join(profile, "dodo.sqlite");
  let store = new DodoStore(filename);
  let busyDismissals = 0;
  let busyDeferrals = 0;
  let accepted = 0;
  let lastActive = null;
  try {
    store.saveSettings(
      {
        adaptive: true,
        activityAwareness: true,
        waterInterval: 0,
        waterTimes: ["10:00", "16:00"],
        maxDelayMinutes: 15,
      },
      at(0, 9),
    );

    for (let day = 0; day < 28; day++) {
      store.startSession(at(day, 9, 55));
      assert.equal(store.snapshot().activity.previousActiveAt, lastActive);
      const morning = at(day, 10);
      const busy = day % 7 < 5;
      assert.equal(store.nextReminder(morning - 1), null);
      const immediate = store.nextReminder(morning);
      if (busy && immediate) {
        assert.equal(immediate.kind, "water");
        assert.equal(immediate.action, 0);
        store.respond(immediate.id, "dismiss", 5, morning);
        busyDismissals++;
      } else if (busy) {
        const pending = store.snapshot(morning).reminders;
        assert.equal(pending.length, 1);
        assert.ok(pending[0].action >= 5 && pending[0].action <= 15);
        assert.equal(store.nextReminder(pending[0].due_at - 1), null);
        const delayed = store.nextReminder(pending[0].due_at);
        assert.equal(delayed.id, pending[0].id);
        store.respond(delayed.id, "accept", 5, pending[0].due_at);
        busyDeferrals++;
        accepted++;
      } else {
        assert.equal(immediate.kind, "water");
        assert.equal(immediate.action, 0);
        store.respond(immediate.id, "accept", 5, morning);
        accepted++;
      }

      const afternoon = at(day, 16);
      const free = store.nextReminder(afternoon);
      assert.equal(free.kind, "water");
      assert.equal(free.action, 0);
      store.respond(free.id, "accept", 5, afternoon);
      accepted++;
      assert.equal(store.nextReminder(afternoon), null);
      assert.equal(store.snapshot(afternoon).reminders.length, 0);
      store.heartbeat(at(day, 18), 20, true);
      lastActive = at(day, 18) - 20_000;
      store.close();
      store = new DodoStore(filename);
      assert.equal(store.snapshot().activity.lastActiveAt, lastActive);
    }

    assert.equal(busyDismissals, 4);
    assert.equal(busyDeferrals, 16);
    assert.equal(accepted, 52);
    assert.equal(
      store.db
        .prepare("SELECT COUNT(*) AS n FROM reminders WHERE status='done'")
        .get().n,
      accepted,
    );
    assert.equal(
      store.db
        .prepare("SELECT COUNT(*) AS n FROM history WHERE kind='water'")
        .get().n,
      accepted,
    );
    assert.equal(
      store
        .banditStats(contextKey("water", at(0, 10)))
        .find((row) => row.action === 0).samples,
      4,
    );
    assert.equal(
      store.db.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
  } finally {
    store.close();
    for (const name of fs.readdirSync(profile))
      fs.unlinkSync(path.join(profile, name));
    fs.rmdirSync(profile);
  }
});

test("consent changes, quiet hours, urgent tasks, and idle detection respect user preferences", () => {
  const store = new DodoStore(":memory:");
  try {
    const time = at(0, 10);
    store.saveSettings(
      { waterEnabled: false, activityAwareness: false, adaptive: false },
      time,
    );
    store.heartbeat(time, 10, false);
    assert.equal(store.snapshot().activity.lastActiveAt, null);
    const normal = store.upsertTask(
      { title: "Normal", due_at: time, flexible: true },
      time,
    );
    const urgent = store.upsertTask(
      { title: "Urgent", due_at: time, priority: "urgent" },
      time,
    );
    store.saveSettings(
      {
        activityAwareness: true,
        quietEnabled: true,
        quietStart: "09:00",
        quietEnd: "11:00",
        allowUrgent: true,
      },
      time,
    );
    const allowed = store.nextReminder(time, 600);
    assert.equal(allowed.task_id, urgent.id);
    store.respond(allowed.id, "accept", 5, time);
    assert.equal(store.nextReminder(time, 0), null);
    const endQuiet = at(0, 11);
    assert.equal(store.nextReminder(endQuiet, 600), null);
    const available = store.nextReminder(endQuiet, 0);
    assert.equal(available.task_id, normal.id);
    store.respond(available.id, "dismiss", 5, endQuiet);
    assert.equal(store.snapshot().learning.length, 0);
    store.heartbeat(endQuiet, 5, true);
    const lastActive = endQuiet - 5000;
    store.saveSettings(
      { activityAwareness: false, adaptive: false, quietEnabled: false },
      endQuiet,
    );
    store.heartbeat(endQuiet + MINUTE, 0, false);
    assert.equal(store.snapshot().activity.lastActiveAt, lastActive);
    assert.equal(store.snapshot().activity.idleSeconds, null);
    const newTask = store.upsertTask(
      { title: "After opting out", due_at: endQuiet + MINUTE },
      endQuiet,
    );
    const event = store.nextReminder(endQuiet + MINUTE, 600);
    assert.equal(event.task_id, newTask.id);
  } finally {
    store.close();
  }
});

test("task edits, snoozes, completion, and habit history preserve consistent records", () => {
  const store = new DodoStore(":memory:");
  try {
    const now = at(0, 10);
    store.saveSettings({ waterEnabled: false }, now);
    const task = store.upsertTask({ title: "First title", due_at: now }, now);
    const first = store.nextReminder(now);
    store.respond(first.id, "snooze", 5, now);
    store.upsertTask(
      { id: task.id, title: "Rescheduled title", due_at: now + 20 * MINUTE },
      now,
    );
    assert.equal(store.nextReminder(now + 5 * MINUTE), null);
    const moved = store.nextReminder(now + 20 * MINUTE);
    assert.notEqual(moved.id, first.id);
    assert.equal(moved.title, "Rescheduled title");
    store.respond(moved.id, "accept", 5, now + 20 * MINUTE);
    assert.equal(store.respond(moved.id, "accept", 5, now + 20 * MINUTE), null);
    assert.equal(store.snapshot(now + 20 * MINUTE).stats.completed, 1);
    assert.equal(store.nextReminder(now + 20 * MINUTE), null);
    const habit = store.addHabit("Stretch", now);
    store.toggleHabit(habit, now);
    assert.equal(store.snapshot(now).habits[0].checked, 1);
    assert.equal(store.snapshot(at(1, 10)).habits[0].checked, 0);
    store.toggleHabit(habit, at(1, 10));
    assert.equal(store.snapshot(at(1, 10)).habits[0].checked, 1);
    store.toggleHabit(habit, at(1, 10));
    assert.equal(store.snapshot(at(1, 10)).habits[0].checked, 0);
    assert.equal(store.snapshot(now).habits[0].checked, 1);
  } finally {
    store.close();
  }
});
