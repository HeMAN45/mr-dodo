const { DatabaseSync } = require("node:sqlite");
const { randomUUID } = require("node:crypto");
const { mkdirSync } = require("node:fs");
const { dirname } = require("node:path");

const MINUTE = 60_000;
const CHARACTERS = [
  "patch",
  "jelly",
  "spirit",
  "alien",
  "pika",
  "boo",
  "smooth-patch",
  "smooth-jelly",
  "smooth-spirit",
  "smooth-alien",
  "smooth-pika",
  "smooth-boo",
  "ripple",
];
const DEFAULTS = Object.freeze({
  character: "patch",
  name: "Dodo",
  colors: {},
  size: 0.9,
  opacity: 1,
  position: "bottom-right",
  personality: "playful",
  animationFrequency: "normal",
  persistent: true,
  showDot: true,
  hotkey: "CommandOrControl+Shift+D",
  sound: true,
  volume: 0.5,
  nativeNotifications: false,
  launchOnLogin: false,
  onboardingComplete: false,
  activityAwareness: false,
  adaptive: false,
  maxDelayMinutes: 30,
  waterEnabled: true,
  waterScheduleMode: "interval",
  waterInterval: 60,
  waterTimes: [],
  taskReminders: true,
  breakEnabled: false,
  breakScheduleMode: "interval",
  breakInterval: 50,
  breakTimes: [],
  quietEnabled: false,
  quietStart: "22:00",
  quietEnd: "07:00",
  allowUrgent: false,
  pomodoroWork: 25,
  pomodoroBreak: 5,
});

const bounded = (value, min, max, fallback) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
const validTime = (value) =>
  typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const SCHEDULE_MODES = ["interval", "times", "both"];
function inferredScheduleMode(interval, times) {
  if (interval <= 0) return "times";
  return times?.length ? "both" : "interval";
}
const boolKeys = [
  "persistent",
  "showDot",
  "sound",
  "nativeNotifications",
  "launchOnLogin",
  "onboardingComplete",
  "activityAwareness",
  "adaptive",
  "waterEnabled",
  "taskReminders",
  "breakEnabled",
  "quietEnabled",
  "allowUrgent",
];

function cleanSettings(input, previous = DEFAULTS) {
  const s = { ...previous };
  if (!input || typeof input !== "object") return s;
  for (const key of boolKeys)
    if (typeof input[key] === "boolean") s[key] = input[key];
  if (CHARACTERS.includes(input.character)) s.character = input.character;
  if (typeof input.name === "string")
    s.name = input.name.trim().slice(0, 32) || "Dodo";
  if (["bottom-right", "bottom-left", "center"].includes(input.position))
    s.position = input.position;
  if (["playful", "quiet", "mischievous"].includes(input.personality))
    s.personality = input.personality;
  if (["low", "normal", "high"].includes(input.animationFrequency))
    s.animationFrequency = input.animationFrequency;
  if (
    typeof input.hotkey === "string" &&
    input.hotkey.length < 70 &&
    /^[\w+ -]+$/.test(input.hotkey)
  )
    s.hotkey = input.hotkey;
  for (const [key, min, max] of [
    ["size", 0.45, 1.6],
    ["opacity", 0.35, 1],
    ["volume", 0, 1],
    ["waterInterval", 0, 360],
    ["breakInterval", 5, 180],
    ["maxDelayMinutes", 5, 60],
    ["pomodoroWork", 1, 120],
    ["pomodoroBreak", 1, 60],
  ]) {
    if (key in input) s[key] = bounded(input[key], min, max, s[key]);
  }
  for (const kind of ["water", "break"]) {
    const intervalKey = kind + "Interval";
    const timesKey = kind + "Times";
    const modeKey = kind + "ScheduleMode";
    if (Array.isArray(input[timesKey]))
      s[timesKey] = [...new Set(input[timesKey].filter(validTime))]
        .sort()
        .slice(0, 24);
    if (SCHEDULE_MODES.includes(input[modeKey])) s[modeKey] = input[modeKey];
    else if (intervalKey in input || timesKey in input)
      s[modeKey] = inferredScheduleMode(s[intervalKey], s[timesKey]);
    if (s[modeKey] !== "times" && s[intervalKey] <= 0)
      s[intervalKey] = DEFAULTS[intervalKey];
  }
  if (validTime(input.quietStart)) s.quietStart = input.quietStart;
  if (validTime(input.quietEnd)) s.quietEnd = input.quietEnd;
  if (input.colors && typeof input.colors === "object") {
    s.colors = { ...s.colors };
    for (const key of CHARACTERS)
      if (/^#[0-9a-f]{6}$/i.test(input.colors[key] || ""))
        s.colors[key] = input.colors[key];
  }
  return s;
}

function dayKey(timestamp) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function reminderSchedule(settings, kind) {
  const interval = settings[kind + "Interval"];
  const times = settings[kind + "Times"] || [];
  const mode =
    settings[kind + "ScheduleMode"] || inferredScheduleMode(interval, times);
  return {
    enabled: settings[kind + "Enabled"],
    mode,
    interval: mode === "times" ? 0 : interval,
    times: mode === "interval" ? [] : times,
  };
}
function nextScheduledAt(schedule, now) {
  if (!schedule.enabled) return null;
  const times = [];
  if (schedule.interval > 0) times.push(now + schedule.interval * MINUTE);
  for (const value of schedule.times) {
    const [hour, minute] = value.split(":").map(Number);
    const candidate = new Date(now);
    candidate.setHours(hour, minute, 0, 0);
    if (candidate.getTime() <= now) candidate.setDate(candidate.getDate() + 1);
    times.push(candidate.getTime());
  }
  return times.length ? Math.min(...times) : null;
}
function nextWaterAt(settings, now) {
  return nextScheduledAt(reminderSchedule(settings, "water"), now);
}

function isQuiet(settings, now) {
  if (!settings.quietEnabled || settings.quietStart === settings.quietEnd)
    return false;
  const d = new Date(now);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const { quietStart: start, quietEnd: end } = settings;
  return start < end
    ? time >= start && time < end
    : time >= start || time < end;
}

function contextKey(kind, now) {
  const date = new Date(now);
  const day =
    date.getDay() === 0 || date.getDay() === 6 ? "weekend" : "weekday";
  return `${kind}:${day}:${String(Math.floor(date.getHours() / 2) * 2).padStart(2, "0")}`;
}

/** A contextual bandit with conservative exploration and a bounded postponement. */
function chooseDelay(stats, maximum) {
  const entries = new Map(stats.map((row) => [row.action, row]));
  const immediate = entries.get(0);
  if (
    !immediate ||
    immediate.samples < 4 ||
    immediate.reward / immediate.samples >= 0.25
  )
    return 0;
  const actions = [0, 5, 15, 30, 60].filter((action) => action <= maximum);
  const total = stats.reduce((sum, entry) => sum + entry.samples, 0);
  return actions.reduce(
    (best, action) => {
      const row = entries.get(action);
      const score = row?.samples
        ? row.reward / row.samples +
          Math.sqrt((0.8 * Math.log(total + 1)) / row.samples) -
          action / 150
        : 0.8 - action / 150;
      return score > best.score ? { action, score } : best;
    },
    { action: 0, score: -Infinity },
  ).action;
}

class DodoStore {
  constructor(filename) {
    if (filename !== ":memory:")
      mkdirSync(dirname(filename), { recursive: true });
    this.db = new DatabaseSync(filename);
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
        due_at INTEGER, priority TEXT NOT NULL, repeat_days INTEGER NOT NULL DEFAULT 0,
        flexible INTEGER NOT NULL DEFAULT 0, completed_at INTEGER, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, task_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
        title TEXT NOT NULL, occurrence INTEGER NOT NULL, due_at INTEGER NOT NULL,
        priority TEXT NOT NULL DEFAULT 'normal', status TEXT NOT NULL DEFAULT 'pending',
        adaptive_decided INTEGER NOT NULL DEFAULT 0, context TEXT, action INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL, shown_at INTEGER, responded_at INTEGER
      );
      CREATE UNIQUE INDEX IF NOT EXISTS reminder_task_occurrence ON reminders(task_id, occurrence) WHERE task_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS reminders_due ON reminders(status,due_at);
      CREATE TABLE IF NOT EXISTS habits (id TEXT PRIMARY KEY, title TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS habit_checks (habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE, day TEXT NOT NULL, PRIMARY KEY(habit_id,day));
      CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, detail TEXT, timestamp INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS bandit (context TEXT NOT NULL, action INTEGER NOT NULL, samples INTEGER NOT NULL, reward REAL NOT NULL, PRIMARY KEY(context,action));
    `);
  }

  get(key, fallback = null) {
    const row = this.db.prepare("SELECT value FROM kv WHERE key=?").get(key);
    return row ? JSON.parse(row.value) : fallback;
  }
  set(key, value) {
    this.db
      .prepare(
        "INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .run(key, JSON.stringify(value));
    return value;
  }
  transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      this.db.exec("COMMIT");
      return value;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  settings() {
    return cleanSettings(this.get("settings", {}));
  }
  saveSettings(patch, now = Date.now()) {
    const before = this.settings(),
      after = cleanSettings(patch, before);
    return this.transaction(() => {
      this.set("settings", after);
      for (const kind of ["water", "break"]) {
        const oldSchedule = reminderSchedule(before, kind);
        const newSchedule = reminderSchedule(after, kind);
        if (JSON.stringify(oldSchedule) !== JSON.stringify(newSchedule)) {
          this.set(kind + "Next", nextScheduledAt(newSchedule, now));
          this.db
            .prepare(
              "UPDATE reminders SET status='cancelled' WHERE kind=? AND status IN ('pending','showing')",
            )
            .run(kind);
        }
      }
      return after;
    });
  }
  recordHistory(kind, detail, now = Date.now()) {
    this.db
      .prepare("INSERT INTO history(kind,detail,timestamp) VALUES(?,?,?)")
      .run(kind, detail || null, now);
  }
  startSession(now = Date.now()) {
    this.set(
      "previousActiveAt",
      this.get("lastActiveAt") ?? this.get("lastSeenAt"),
    );
    this.set("sessionStartedAt", now);
    this.set("lastSeenAt", now);
    this.db
      .prepare(
        "UPDATE reminders SET status='pending',due_at=MIN(due_at,?) WHERE status='showing'",
      )
      .run(now);
  }
  heartbeat(now, idleSeconds, consent) {
    this.set("lastSeenAt", now);
    if (consent && Number.isFinite(idleSeconds)) {
      const active = now - Math.max(0, idleSeconds) * 1000;
      this.set("lastActiveAt", Math.max(this.get("lastActiveAt", 0), active));
      this.set("idleSeconds", idleSeconds);
    } else this.set("idleSeconds", null);
  }

  upsertTask(input, now = Date.now()) {
    if (!input || typeof input.title !== "string" || !input.title.trim())
      throw new Error("A task title is required.");
    const id =
      typeof input.id === "string" && input.id ? input.id : randomUUID();
    const title = input.title.trim().slice(0, 160),
      notes = String(input.notes || "").slice(0, 1000);
    const due =
      typeof input.due_at === "number" && Number.isFinite(input.due_at)
        ? input.due_at
        : null;
    const priority = ["low", "normal", "urgent"].includes(input.priority)
      ? input.priority
      : "normal";
    const repeat = Math.round(bounded(input.repeat_days, 0, 365, 0));
    return this.transaction(() => {
      const previous = this.db
        .prepare("SELECT * FROM tasks WHERE id=?")
        .get(id);
      this.db
        .prepare(
          `INSERT INTO tasks(id,title,notes,due_at,priority,repeat_days,flexible,created_at)
        VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,notes=excluded.notes,
        due_at=excluded.due_at,priority=excluded.priority,repeat_days=excluded.repeat_days,flexible=excluded.flexible`,
        )
        .run(
          id,
          title,
          notes,
          due,
          priority,
          repeat,
          input.flexible ? 1 : 0,
          now,
        );
      if (previous && previous.due_at !== due)
        this.db
          .prepare(
            "DELETE FROM reminders WHERE task_id=? AND status IN ('pending','showing','cancelled')",
          )
          .run(id);
      else if (previous)
        this.db
          .prepare(
            "UPDATE reminders SET title=?,priority=? WHERE task_id=? AND status IN ('pending','showing')",
          )
          .run(title, priority, id);
      return this.db.prepare("SELECT * FROM tasks WHERE id=?").get(id);
    });
  }
  completeTask(id, now = Date.now()) {
    return this.transaction(() => this.completeTaskInside(id, now));
  }
  completeTaskInside(id, now) {
    const task = this.db.prepare("SELECT * FROM tasks WHERE id=?").get(id);
    if (!task || task.completed_at) return false;
    this.recordHistory("task", task.title, now);
    this.db
      .prepare(
        "UPDATE reminders SET status='done',responded_at=? WHERE task_id=? AND status IN ('pending','showing')",
      )
      .run(now, id);
    if (task.repeat_days > 0) {
      const date = new Date(task.due_at || now);
      do {
        date.setDate(date.getDate() + task.repeat_days);
      } while (date.getTime() <= now);
      this.db
        .prepare("UPDATE tasks SET due_at=?,completed_at=NULL WHERE id=?")
        .run(date.getTime(), id);
    } else
      this.db
        .prepare("UPDATE tasks SET completed_at=? WHERE id=?")
        .run(now, id);
    return true;
  }
  deleteTask(id) {
    this.db.prepare("DELETE FROM tasks WHERE id=?").run(id);
  }
  addHabit(title, now = Date.now()) {
    if (typeof title !== "string" || !title.trim())
      throw new Error("A habit name is required.");
    const id = randomUUID();
    this.db
      .prepare("INSERT INTO habits(id,title,created_at) VALUES(?,?,?)")
      .run(id, title.trim().slice(0, 100), now);
    return id;
  }
  toggleHabit(id, now = Date.now()) {
    const day = dayKey(now);
    if (
      this.db
        .prepare("SELECT 1 FROM habit_checks WHERE habit_id=? AND day=?")
        .get(id, day)
    )
      this.db
        .prepare("DELETE FROM habit_checks WHERE habit_id=? AND day=?")
        .run(id, day);
    else
      this.db
        .prepare(
          "INSERT INTO habit_checks(habit_id,day) SELECT id,? FROM habits WHERE id=?",
        )
        .run(day, id);
  }
  deleteHabit(id) {
    this.db.prepare("DELETE FROM habits WHERE id=?").run(id);
  }
  logWater(now = Date.now()) {
    this.recordHistory("water", "Water consumed", now);
  }
  startFocus(minutes, now = Date.now()) {
    const s = this.settings();
    return this.set("focus", {
      phase: "work",
      endsAt: now + bounded(minutes, 1, 120, s.pomodoroWork) * MINUTE,
      breakMinutes: s.pomodoroBreak,
    });
  }
  stopFocus() {
    this.set("focus", null);
  }
  pause(minutes, now = Date.now()) {
    this.set("pausedUntil", now + bounded(minutes, 0, 1440, 30) * MINUTE);
  }
  enqueue(kind, title, due, now, options = {}) {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO reminders(id,kind,task_id,title,occurrence,due_at,priority,created_at)
      VALUES(?,?,?,?,?,?,?,?)`,
      )
      .run(
        randomUUID(),
        kind,
        options.taskId || null,
        title,
        due,
        due,
        options.priority || "normal",
        now,
      );
  }
  hasActive(kind) {
    return Boolean(
      this.db
        .prepare(
          "SELECT 1 FROM reminders WHERE kind=? AND status IN ('pending','showing') LIMIT 1",
        )
        .get(kind),
    );
  }
  queueDue(now) {
    const s = this.settings();
    this.transaction(() => {
      for (const [kind, title] of [
        ["water", "Time to drink water!"],
        ["break", "Take a short movement break"],
      ]) {
        const schedule = reminderSchedule(s, kind);
        if (!schedule.enabled) continue;
        const nextKey = kind + "Next";
        let due = this.get(nextKey);
        if (due === null) {
          due = nextScheduledAt(schedule, now);
          if (due !== null) this.set(nextKey, due);
        }
        if (due !== null && due <= now) {
          if (!this.hasActive(kind)) this.enqueue(kind, title, due, now);
          this.set(nextKey, nextScheduledAt(schedule, now));
        }
      }
      if (s.taskReminders) {
        const tasks = this.db
          .prepare(
            `SELECT * FROM tasks t WHERE completed_at IS NULL AND due_at IS NOT NULL AND due_at<=?
          AND NOT EXISTS(SELECT 1 FROM reminders r WHERE r.task_id=t.id AND r.occurrence=t.due_at)`,
          )
          .all(now);
        tasks.forEach((t) =>
          this.enqueue("task", t.title, t.due_at, now, {
            taskId: t.id,
            priority: t.priority,
          }),
        );
      }
      const focus = this.get("focus");
      if (focus && focus.endsAt <= now) {
        if (focus.phase === "work") {
          this.recordHistory("focus", "Focus session completed", now);
          this.enqueue(
            "focus",
            "Focus complete! Time for a break.",
            focus.endsAt,
            now,
          );
          this.set("focus", {
            phase: "break",
            endsAt: now + focus.breakMinutes * MINUTE,
            breakMinutes: focus.breakMinutes,
          });
        } else {
          this.enqueue(
            "focus",
            "Break complete. Ready when you are!",
            focus.endsAt,
            now,
          );
          this.set("focus", null);
        }
      }
    });
  }
  banditStats(context) {
    return this.db
      .prepare(
        "SELECT context,action,samples,reward FROM bandit WHERE context=?",
      )
      .all(context);
  }
  learn(context, action, reward) {
    if (!context) return;
    this.db
      .prepare(
        `INSERT INTO bandit(context,action,samples,reward) VALUES(?,?,1,?)
      ON CONFLICT(context,action) DO UPDATE SET samples=samples+1,reward=reward+excluded.reward`,
      )
      .run(context, action, reward);
  }
  resetLearning() {
    this.db.exec("DELETE FROM bandit");
  }
  nextReminder(now, idleSeconds = null) {
    this.queueDue(now);
    const s = this.settings();
    if (
      this.db
        .prepare("SELECT 1 FROM reminders WHERE status='showing' LIMIT 1")
        .get()
    )
      return null;
    const paused =
      Number(this.get("pausedUntil", 0)) > now ||
      isQuiet(s, now) ||
      this.get("focus")?.phase === "work" ||
      (s.activityAwareness && idleSeconds !== null && idleSeconds >= 300);
    return this.transaction(() => {
      const pending = this.db
        .prepare(
          `SELECT r.*,t.flexible FROM reminders r LEFT JOIN tasks t ON t.id=r.task_id
        WHERE r.status='pending' AND r.due_at<=? ORDER BY CASE r.priority WHEN 'urgent' THEN 0 ELSE 1 END,r.due_at`,
        )
        .all(now);
      for (const event of pending) {
        if (event.kind === "task" && !s.taskReminders) continue;
        if (paused && !(event.priority === "urgent" && s.allowUrgent)) continue;
        const flexible =
          event.kind === "water" ||
          event.kind === "break" ||
          (event.kind === "task" &&
            event.flexible &&
            event.priority !== "urgent");
        const context = contextKey(event.kind, now);
        if (s.adaptive && flexible && !event.adaptive_decided) {
          const delay = chooseDelay(
            this.banditStats(context),
            s.maxDelayMinutes,
          );
          this.db
            .prepare(
              "UPDATE reminders SET adaptive_decided=1,context=?,action=?,due_at=? WHERE id=?",
            )
            .run(context, delay, now + delay * MINUTE, event.id);
          if (delay > 0) {
            this.recordHistory(
              "adaptive",
              `${event.title} postponed by ${delay} minutes`,
              now,
            );
            continue;
          }
        }
        this.db
          .prepare(
            "UPDATE reminders SET status='showing',shown_at=?,context=COALESCE(context,?) WHERE id=?",
          )
          .run(now, context, event.id);
        return this.db
          .prepare("SELECT * FROM reminders WHERE id=?")
          .get(event.id);
      }
      return null;
    });
  }
  respond(id, response, minutes = 5, now = Date.now()) {
    if (!["accept", "dismiss", "snooze"].includes(response))
      throw new Error("Invalid reminder response.");
    return this.transaction(() => {
      const event = this.db
        .prepare("SELECT * FROM reminders WHERE id=? AND status='showing'")
        .get(id);
      if (!event) return null;
      if (this.settings().adaptive)
        this.learn(
          event.context,
          event.action,
          response === "accept" ? 1 : response === "snooze" ? -0.35 : -1,
        );
      if (response === "snooze") {
        this.db
          .prepare(
            "UPDATE reminders SET status='pending',due_at=?,adaptive_decided=1,context=NULL,action=0,responded_at=? WHERE id=?",
          )
          .run(now + bounded(minutes, 1, 120, 5) * MINUTE, now, id);
      } else {
        this.db
          .prepare("UPDATE reminders SET status=?,responded_at=? WHERE id=?")
          .run(response === "accept" ? "done" : "dismissed", now, id);
        if (response === "accept") {
          if (event.kind === "water") this.logWater(now);
          if (event.kind === "task" && event.task_id)
            this.completeTaskInside(event.task_id, now);
        }
      }
      this.recordHistory("feedback", `${event.kind}:${response}`, now);
      return event;
    });
  }
  snapshot(now = Date.now()) {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const since = start.getTime(),
      today = dayKey(now);
    const count = (kind) =>
      this.db
        .prepare(
          "SELECT COUNT(*) AS n FROM history WHERE kind=? AND timestamp>=?",
        )
        .get(kind, since).n;
    return {
      settings: this.settings(),
      tasks: this.db
        .prepare(
          "SELECT * FROM tasks ORDER BY completed_at IS NOT NULL, due_at IS NULL,due_at,created_at DESC",
        )
        .all(),
      habits: this.db
        .prepare(
          "SELECT h.*, EXISTS(SELECT 1 FROM habit_checks c WHERE c.habit_id=h.id AND c.day=?) AS checked FROM habits h ORDER BY created_at",
        )
        .all(today),
      reminders: this.db
        .prepare(
          "SELECT * FROM reminders WHERE status IN ('pending','showing') ORDER BY due_at LIMIT 50",
        )
        .all(),
      history: this.db
        .prepare("SELECT * FROM history ORDER BY timestamp DESC LIMIT 30")
        .all(),
      learning: this.db
        .prepare("SELECT * FROM bandit ORDER BY samples DESC LIMIT 60")
        .all(),
      stats: {
        water: count("water"),
        completed: count("task"),
        focus: count("focus"),
      },
      focus: this.get("focus"),
      pausedUntil: this.get("pausedUntil", 0),
      nextWater: this.get("waterNext"),
      nextBreak: this.get("breakNext"),
      activity: {
        lastActiveAt: this.get("lastActiveAt"),
        previousActiveAt: this.get("previousActiveAt"),
        lastSeenAt: this.get("lastSeenAt"),
        idleSeconds: this.get("idleSeconds"),
        lastSleepAt: this.get("lastSleepAt"),
        lastWakeAt: this.get("lastWakeAt"),
      },
    };
  }
  close() {
    this.db.close();
  }
}

module.exports = {
  DodoStore,
  DEFAULTS,
  MINUTE,
  cleanSettings,
  nextWaterAt,
  contextKey,
  chooseDelay,
  isQuiet,
};
