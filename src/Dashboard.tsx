import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { CHARACTERS, ANIMATIONS, ANIMATION_GROUPS } from "./mascot/catalog.js";
import { MascotPreview, previewColor } from "./MascotPreview";
import { useDesktopState } from "./state";
import { formatTime, localDateTime } from "./types";
import type { Settings, Snapshot, Task } from "./types";

type Run = (type: string, value?: unknown) => Promise<Snapshot | null>;
type Section =
  | "Home"
  | "Companions"
  | "Reminders"
  | "Tasks"
  | "Focus"
  | "Habits"
  | "Insights"
  | "Settings";
const catalog: Record<string, { name: string; color: string }> = CHARACTERS;
const labels: Record<string, string> = {
  patch: "Patch",
  jelly: "Ember",
  spirit: "Moon Wisp",
  alien: "Sprig",
  pika: "Pikachu",
  boo: "Boo",
  ripple: "Ripple",
};
const groups: Record<string, string> = {
  emotions: "Emotions",
  movement: "Movement",
  gestures: "Playful reactions",
  tasks: "Daily life",
};
const navigation: Array<[Section, string]> = [
  ["Home", "⌂"],
  ["Companions", "✦"],
  ["Reminders", "◷"],
  ["Tasks", "✓"],
  ["Focus", "◉"],
  ["Habits", "☷"],
  ["Insights", "▥"],
  ["Settings", "⚙"],
];
const displayName = (key: string) => labels[key] || key;

function Button({
  children,
  onClick,
  kind = "",
  type = "button",
  disabled = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: string;
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  return (
    <button
      className={`button ${kind}`}
      type={type}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
function Panel({
  title,
  subtitle,
  children,
  action,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <header className="panel-heading">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="toggle-row">
      <div>
        <strong>{label}</strong>
        {description && <span>{description}</span>}
      </div>
      <input
        type="checkbox"
        className="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
function useClock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}
function SettingToggle({
  state,
  run,
  setting,
  label,
  description,
}: {
  state: Snapshot;
  run: Run;
  setting: keyof Settings;
  label: string;
  description?: string;
}) {
  return (
    <Toggle
      label={label}
      description={description}
      checked={Boolean(state.settings[setting])}
      onChange={(value) => void run("saveSettings", { [setting]: value })}
    />
  );
}

function Home({
  state,
  run,
  navigate,
}: {
  state: Snapshot;
  run: Run;
  navigate: (section: Section) => void;
}) {
  const s = state.settings;
  const tasks = state.tasks.filter((t) => !t.completed_at);
  const habitsDone = state.habits.filter((h) => h.checked).length;
  return (
    <>
      <div className="home-hero">
        <div>
          <span className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</span>
          <h1>Good to see you.</h1>
          <p>{s.name} is here to help you take things one step at a time.</p>
          <div className="row">
            <Button kind="primary" onClick={() => void run("summon")}>
              Say hello to {s.name} <span>↗</span>
            </Button>
            <Button onClick={() => navigate("Companions")}>Customize</Button>
          </div>
        </div>
        <div className="hero-art">
          <div className="hero-orbit" />
          <MascotPreview
            character={s.character}
            color={previewColor(s)}
            animation="wave"
          />
        </div>
      </div>
      <div className="stat-grid">
        <button className="stat" onClick={() => navigate("Reminders")}>
          <span className="stat-icon water">◈</span>
          <span>Water today</span>
          <strong>
            {state.stats.water}
            <small> glasses</small>
          </strong>
          <small>Next {formatTime(state.nextWater)}</small>
        </button>
        <button className="stat" onClick={() => navigate("Tasks")}>
          <span className="stat-icon tasks">✓</span>
          <span>Tasks completed</span>
          <strong>
            {state.stats.completed}
            <small> today</small>
          </strong>
          <small>{tasks.length} remaining</small>
        </button>
        <button className="stat" onClick={() => navigate("Habits")}>
          <span className="stat-icon habits">✦</span>
          <span>Habits</span>
          <strong>
            {habitsDone}
            <small> / {state.habits.length}</small>
          </strong>
          <small>Daily progress</small>
        </button>
      </div>
      <div className="two-grid">
        <Panel
          title="Upcoming tasks"
          subtitle="Stay on top of what matters."
          action={
            <Button kind="small" onClick={() => navigate("Tasks")}>
              Manage
            </Button>
          }
        >
          {tasks.length ? (
            tasks.slice(0, 5).map((task) => (
              <div className="task-row" key={task.id}>
                <button
                  className="check-button"
                  aria-label={`Complete ${task.title}`}
                  onClick={() => void run("completeTask", task.id)}
                >
                  ✓
                </button>
                <div>
                  <strong>{task.title}</strong>
                  <span>{formatTime(task.due_at)}</span>
                </div>
                {task.priority === "urgent" && (
                  <span className="priority urgent">Urgent</span>
                )}
              </div>
            ))
          ) : (
            <Empty>All clear! Add something you want to remember.</Empty>
          )}
        </Panel>
        <Panel
          title="Right now"
          subtitle="Your companion is ready when you are."
        >
          <div className="quick-row">
            <span className="quick-icon">◈</span>
            <div>
              <strong>Take a sip</strong>
              <span>Log water when you drink.</span>
            </div>
            <Button kind="small" onClick={() => void run("logWater")}>
              Log
            </Button>
          </div>
          <div className="quick-row">
            <span className="quick-icon">◉</span>
            <div>
              <strong>
                {state.focus ? "Focus session active" : "Focus together"}
              </strong>
              <span>
                {state.focus
                  ? `Ends ${formatTime(state.focus.endsAt)}`
                  : "One calm Pomodoro at a time."}
              </span>
            </div>
            <Button kind="small" onClick={() => navigate("Focus")}>
              Open
            </Button>
          </div>
          <div className="quick-row">
            <span className="quick-icon">⚙</span>
            <div>
              <strong>Last laptop activity</strong>
              <span>
                {s.activityAwareness
                  ? formatTime(state.activity.lastActiveAt)
                  : "Activity permission is off"}
              </span>
            </div>
            <Button kind="small" onClick={() => navigate("Insights")}>
              Details
            </Button>
          </div>
        </Panel>
      </div>
    </>
  );
}

function Companions({ state, run }: { state: Snapshot; run: Run }) {
  const [selected, setSelected] = useState(state.settings.character),
    [category, setCategory] = useState(
      state.settings.character === "ripple" ? "smooth" : "pixel",
    );
  const [animationGroup, setAnimationGroup] = useState("emotions"),
    [animation, setAnimation] = useState("idle"),
    [sequence, setSequence] = useState(0),
    [tour, setTour] = useState(false);
  useEffect(() => {
    if (!tour) return;
    const timer = setInterval(() => {
      setAnimation((previous) => {
        const index = ANIMATIONS.findIndex((item) => item.id === previous);
        const next = ANIMATIONS[(index + 1) % ANIMATIONS.length];
        setAnimationGroup(next.category);
        setSequence((value) => value + 1);
        return next.id;
      });
    }, 4900);
    return () => clearInterval(timer);
  }, [tour]);
  const choices = Object.keys(catalog).filter((key) =>
    category === "smooth" ? key === "ripple" : key !== "ripple",
  );
  const selectStyle = (style: string) => {
    setCategory(style);
    if (style === "smooth") setSelected("ripple");
    else if (selected === "ripple") setSelected("patch");
  };
  const item = ANIMATIONS.find((a) => a.id === animation);
  return (
    <>
      <div className="section-heading">
        <h1>Find your little buddy</h1>
        <p>
          Two visual styles, seven companions, and 55 ways to express
          themselves.
        </p>
      </div>
      <div className="segmented">
        <button
          className={category === "pixel" ? "selected" : ""}
          onClick={() => selectStyle("pixel")}
        >
          Pixel · 6
        </button>
        <button
          className={category === "smooth" ? "selected" : ""}
          onClick={() => selectStyle("smooth")}
        >
          Smooth ghost · 1
        </button>
      </div>
      <div className="gallery-layout">
        <Panel
          className="gallery-preview"
          title={displayName(selected)}
          subtitle={
            catalog[selected].name.split("·")[1]?.trim() || "Desktop companion"
          }
          action={
            <span className="status-pill">
              {selected === state.settings.character ? "Active" : "Preview"}
            </span>
          }
        >
          <div className="gallery-stage">
            <MascotPreview
              character={selected}
              color={previewColor(state.settings, selected)}
              animation={animation}
              sequence={sequence}
            />
            <div className="stage-caption">{item?.label}</div>
          </div>
          <p className="animation-description">{item?.desc}</p>
          <div className="row">
            <Button
              kind="primary"
              onClick={() => void run("saveSettings", { character: selected })}
            >
              {selected === state.settings.character
                ? "Selected companion"
                : "Choose this companion"}
            </Button>
            <Button
              onClick={() => {
                setTour(!tour);
                setSequence((v) => v + 1);
              }}
            >
              {tour ? "Ⅱ Pause tour" : "▶ Play all"}
            </Button>
            <Button kind="subtle" onClick={() => setSequence((v) => v + 1)}>
              Replay
            </Button>
          </div>
        </Panel>
        <Panel title="Characters" subtitle="Find a style that feels like you.">
          <div className="character-list">
            {choices.map((key) => (
              <button
                key={key}
                className={`character-choice ${selected === key ? "selected" : ""}`}
                onClick={() => {
                  setSelected(key);
                  setSequence((v) => v + 1);
                }}
              >
                <span
                  className={`character-mark ${key === "ripple" ? "smooth" : ""}`}
                  style={{
                    background:
                      state.settings.colors[key] || catalog[key].color,
                  }}
                >
                  <i />
                  <i />
                </span>
                <span>
                  <strong>{displayName(key)}</strong>
                  <small>{catalog[key].name.split("·")[1]?.trim()}</small>
                </span>
                {state.settings.character === key && <span>✓</span>}
              </button>
            ))}
          </div>
          <Field label="Body color">
            <div className="row">
              <input
                type="color"
                value={
                  state.settings.colors[selected] || catalog[selected].color
                }
                onChange={(e) =>
                  void run("saveSettings", {
                    colors: { [selected]: e.target.value },
                  })
                }
              />
              <Button
                kind="small"
                onClick={() =>
                  void run("saveSettings", {
                    colors: { [selected]: catalog[selected].color },
                  })
                }
              >
                Original
              </Button>
            </div>
          </Field>
        </Panel>
      </div>
      <Panel
        title="Animation library"
        subtitle="Preview the companion's expressions and movements."
      >
        <div className="segmented wrap">
          {Object.entries(groups).map(([key, label]) => (
            <button
              key={key}
              className={animationGroup === key ? "selected" : ""}
              onClick={() => setAnimationGroup(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="animation-buttons">
          {ANIMATION_GROUPS[
            animationGroup as keyof typeof ANIMATION_GROUPS
          ].map(([id, label]) => (
            <button
              key={id}
              className={animation === id ? "selected" : ""}
              onClick={() => {
                setTour(false);
                setAnimation(id);
                setSequence((v) => v + 1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <Button
          kind="subtle"
          onClick={() => void run("playAnimation", animation)}
        >
          Play on desktop ↗
        </Button>
      </Panel>
    </>
  );
}

function Reminders({ state, run }: { state: Snapshot; run: Run }) {
  const s = state.settings;
  const [interval, setIntervalValue] = useState(s.waterInterval);
  const [times, setTimes] = useState(s.waterTimes.join(", "));
  const [breakInterval, setBreakInterval] = useState(s.breakInterval);
  const [message, setMessage] = useState("");
  async function saveWater(e: FormEvent) {
    e.preventDefault();
    const entries = times
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    if (entries.some((v) => !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v))) {
      setMessage("Enter daily times as HH:MM, separated by commas.");
      return;
    }
    setMessage("");
    await run("saveSettings", { waterInterval: interval, waterTimes: entries });
    setMessage("Water schedule saved.");
  }
  return (
    <>
      <div className="section-heading">
        <h1>Little reminders</h1>
        <p>Gentle nudges on your own schedule.</p>
      </div>
      <div className="two-grid">
        <Panel
          title="Hydration"
          subtitle="Your companion brings the water reminder to your desktop."
          action={
            <span className="status-pill">{state.stats.water} today</span>
          }
        >
          <SettingToggle
            state={state}
            run={run}
            setting="waterEnabled"
            label="Water reminders"
            description="Enable the hydration schedule."
          />
          <form className="form-stack" onSubmit={saveWater}>
            <Field
              label="Every (minutes)"
              hint="Set 0 to use only fixed times."
            >
              <input
                type="number"
                min="0"
                max="360"
                value={interval}
                onChange={(e) => setIntervalValue(Number(e.target.value))}
              />
            </Field>
            <Field
              label="Daily reminder times"
              hint="Use 24-hour times, for example 09:00, 13:30, 18:00."
            >
              <input
                value={times}
                onChange={(e) => setTimes(e.target.value)}
                placeholder="09:00, 13:00"
              />
            </Field>
            <div className="row">
              <Button kind="primary" type="submit">
                Save schedule
              </Button>
              <Button onClick={() => void run("previewReminder", "water")}>
                Preview
              </Button>
              <Button kind="subtle" onClick={() => void run("logWater")}>
                Log a glass
              </Button>
            </div>
            {message && <p className="muted">{message}</p>}
          </form>
          <div className="info-line">
            Next reminder <strong>{formatTime(state.nextWater)}</strong>
          </div>
        </Panel>
        <Panel
          title="Tasks & breaks"
          subtitle="Choose the other reminders you want."
        >
          <SettingToggle
            state={state}
            run={run}
            setting="taskReminders"
            label="Task reminders"
            description="Display due tasks through your buddy."
          />
          <Button
            kind="small"
            onClick={() => void run("previewReminder", "task")}
          >
            Preview task reminder
          </Button>
          <SettingToggle
            state={state}
            run={run}
            setting="breakEnabled"
            label="Movement breaks"
            description="Take a short break during long sessions."
          />
          <Field label="Break interval (minutes)">
            <div className="row">
              <input
                type="number"
                min="5"
                max="180"
                value={breakInterval}
                onChange={(e) => setBreakInterval(Number(e.target.value))}
              />
              <Button
                onClick={() => void run("saveSettings", { breakInterval })}
              >
                Save
              </Button>
            </div>
          </Field>
          <SettingToggle
            state={state}
            run={run}
            setting="sound"
            label="Soft chime"
            description="A quiet sound when your reminder appears."
          />
          <Field label={`Chime volume ${Math.round(s.volume * 100)}%`}>
            <input
              type="range"
              min="0"
              max="1"
              step=".05"
              value={s.volume}
              onChange={(e) =>
                void run("saveSettings", { volume: Number(e.target.value) })
              }
            />
          </Field>
        </Panel>
      </div>
      <Panel
        title="Pending reminders"
        subtitle="Snoozed and deferred reminders remain here until their next delivery."
      >
        {state.reminders.length ? (
          state.reminders.map((r) => (
            <div className="task-row" key={r.id}>
              <span className="quick-icon">◷</span>
              <div>
                <strong>{r.title}</strong>
                <span>
                  {r.kind} · {formatTime(r.due_at)}
                </span>
              </div>
              <span className="priority">
                {r.status === "showing" ? "On screen" : "Scheduled"}
              </span>
            </div>
          ))
        ) : (
          <Empty>No pending reminders.</Empty>
        )}
      </Panel>
    </>
  );
}

const blankTask = {
  id: "",
  title: "",
  notes: "",
  due: "",
  priority: "normal" as Task["priority"],
  repeat: 0,
  flexible: false,
};
function Tasks({ state, run }: { state: Snapshot; run: Run }) {
  const [draft, setDraft] = useState(blankTask),
    [showCompleted, setShowCompleted] = useState(false);
  const update = (
    key: keyof typeof blankTask,
    value: string | number | boolean,
  ) => setDraft((d) => ({ ...d, [key]: value }));
  async function submit(e: FormEvent) {
    e.preventDefault();
    const result = await run("upsertTask", {
      id: draft.id || undefined,
      title: draft.title,
      notes: draft.notes,
      due_at: draft.due ? new Date(draft.due).getTime() : null,
      priority: draft.priority,
      repeat_days: draft.repeat,
      flexible: draft.flexible,
    });
    if (result) setDraft(blankTask);
  }
  function edit(t: Task) {
    setDraft({
      id: t.id,
      title: t.title,
      notes: t.notes,
      due: localDateTime(t.due_at),
      priority: t.priority,
      repeat: t.repeat_days,
      flexible: Boolean(t.flexible),
    });
  }
  const list = state.tasks.filter((t) => showCompleted || !t.completed_at);
  return (
    <>
      <div className="section-heading">
        <h1>Your to-do list</h1>
        <p>Plan the day, then let your companion nudge you along.</p>
      </div>
      <div className="task-layout">
        <Panel
          title="Tasks"
          action={
            <Button
              kind="small"
              onClick={() => setShowCompleted(!showCompleted)}
            >
              {showCompleted ? "Hide completed" : "Show completed"}
            </Button>
          }
        >
          {list.length ? (
            list.map((t) => (
              <div
                className={`task-row ${t.completed_at ? "completed" : ""}`}
                key={t.id}
              >
                <button
                  className="check-button"
                  disabled={Boolean(t.completed_at)}
                  aria-label={`Complete ${t.title}`}
                  onClick={() => void run("completeTask", t.id)}
                >
                  {t.completed_at ? "✓" : "○"}
                </button>
                <div className="task-copy">
                  <strong>{t.title}</strong>
                  <span>
                    {t.due_at ? formatTime(t.due_at) : "No deadline"}
                    {t.repeat_days ? ` · Every ${t.repeat_days} day(s)` : ""}
                    {t.notes ? ` · ${t.notes}` : ""}
                  </span>
                </div>
                {t.priority === "urgent" && (
                  <span className="priority urgent">Urgent</span>
                )}
                <button className="text-action" onClick={() => edit(t)}>
                  Edit
                </button>
                <button
                  className="text-action danger"
                  aria-label={`Delete ${t.title}`}
                  onClick={() => void run("deleteTask", t.id)}
                >
                  ×
                </button>
              </div>
            ))
          ) : (
            <Empty>Add your first task using the form.</Empty>
          )}
        </Panel>
        <Panel title={draft.id ? "Edit task" : "New task"}>
          <form className="form-stack" onSubmit={submit}>
            <Field label="Task">
              <input
                required
                maxLength={160}
                value={draft.title}
                onChange={(e) => update("title", e.target.value)}
                placeholder="Revise Big Data notes"
              />
            </Field>
            <Field label="Due date & time">
              <input
                type="datetime-local"
                value={draft.due}
                onChange={(e) => update("due", e.target.value)}
              />
            </Field>
            <div className="field-grid">
              <Field label="Priority">
                <select
                  value={draft.priority}
                  onChange={(e) => update("priority", e.target.value)}
                >
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent</option>
                  <option value="low">Low</option>
                </select>
              </Field>
              <Field label="Repeat">
                <select
                  value={draft.repeat}
                  onChange={(e) => update("repeat", Number(e.target.value))}
                >
                  <option value={0}>Never</option>
                  <option value={1}>Daily</option>
                  <option value={7}>Weekly</option>
                  <option value={30}>Every 30 days</option>
                </select>
              </Field>
            </div>
            <Field label="Notes">
              <textarea
                rows={3}
                value={draft.notes}
                onChange={(e) => update("notes", e.target.value)}
                placeholder="Optional details"
              />
            </Field>
            <Toggle
              checked={draft.flexible}
              onChange={(v) => update("flexible", v)}
              label="Flexible reminder"
              description="Allow the learning system to postpone this nudge."
            />
            <div className="row">
              <Button kind="primary" type="submit">
                {draft.id ? "Save changes" : "Add task"}
              </Button>
              {draft.id && (
                <Button onClick={() => setDraft(blankTask)}>Cancel</Button>
              )}
            </div>
          </form>
        </Panel>
      </div>
    </>
  );
}

function Focus({ state, run }: { state: Snapshot; run: Run }) {
  const s = state.settings,
    now = useClock(),
    focus = state.focus;
  const seconds = focus
    ? Math.max(0, Math.ceil((focus.endsAt - now) / 1000))
    : s.pomodoroWork * 60;
  const display = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <>
      <div className="section-heading">
        <h1>Focus together</h1>
        <p>A quiet desk, a little buddy, and one thing at a time.</p>
      </div>
      <div className="two-grid">
        <Panel className="focus-panel">
          <div className="focus-preview">
            <MascotPreview
              character={s.character}
              color={previewColor(s)}
              animation={
                focus?.phase === "work"
                  ? "study"
                  : focus?.phase === "break"
                    ? "happy"
                    : "thinking"
              }
            />
          </div>
          <p className="eyebrow">
            {focus?.phase === "work"
              ? "FOCUS SESSION"
              : focus?.phase === "break"
                ? "BREAK TIME"
                : "READY TO FOCUS"}
          </p>
          <div className="timer-display">{display}</div>
          <div className="row centered">
            {focus ? (
              <Button kind="primary" onClick={() => void run("stopFocus")}>
                End session
              </Button>
            ) : (
              <Button
                kind="primary"
                onClick={() => void run("startFocus", s.pomodoroWork)}
              >
                Start focus session
              </Button>
            )}
          </div>
        </Panel>
        <Panel
          title="Pomodoro settings"
          subtitle="Scheduled nudges pause during your work session."
        >
          <Field label="Work duration (minutes)">
            <input
              type="number"
              min="1"
              max="120"
              value={s.pomodoroWork}
              onChange={(e) =>
                void run("saveSettings", {
                  pomodoroWork: Number(e.target.value),
                })
              }
            />
          </Field>
          <Field label="Break duration (minutes)">
            <input
              type="number"
              min="1"
              max="60"
              value={s.pomodoroBreak}
              onChange={(e) =>
                void run("saveSettings", {
                  pomodoroBreak: Number(e.target.value),
                })
              }
            />
          </Field>
          <div className="info-line">
            Sessions completed today <strong>{state.stats.focus}</strong>
          </div>
          <SettingToggle
            state={state}
            run={run}
            setting="allowUrgent"
            label="Allow urgent tasks"
            description="Let urgent task reminders through quiet or focus periods."
          />
        </Panel>
      </div>
    </>
  );
}

function Habits({ state, run }: { state: Snapshot; run: Run }) {
  const [title, setTitle] = useState("");
  const checked = state.habits.filter((h) => h.checked).length;
  return (
    <>
      <div className="section-heading">
        <h1>Small daily wins</h1>
        <p>Build consistency, one checkmark at a time.</p>
      </div>
      <Panel
        title="Today's habits"
        subtitle={`${checked} of ${state.habits.length} completed`}
      >
        <form
          className="inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run("addHabit", title)) setTitle("");
          }}
        >
          <input
            required
            placeholder="Read a chapter, stretch, journal…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Button type="submit" kind="primary">
            Add habit
          </Button>
        </form>
        {state.habits.length ? (
          state.habits.map((h) => (
            <div className="task-row" key={h.id}>
              <button
                className={`check-button ${h.checked ? "checked" : ""}`}
                aria-label={`Toggle ${h.title}`}
                onClick={() => void run("toggleHabit", h.id)}
              >
                {h.checked ? "✓" : "○"}
              </button>
              <div>
                <strong>{h.title}</strong>
                <span>{h.checked ? "Done today" : "Ready for today"}</span>
              </div>
              <button
                className="text-action danger"
                aria-label={`Delete ${h.title}`}
                onClick={() => void run("deleteHabit", h.id)}
              >
                ×
              </button>
            </div>
          ))
        ) : (
          <Empty>Start with one small habit.</Empty>
        )}
      </Panel>
    </>
  );
}

function Insights({ state, run }: { state: Snapshot; run: Run }) {
  const { settings: s, activity: a } = state;
  const learned = state.learning.reduce((sum, row) => sum + row.samples, 0);
  return (
    <>
      <div className="section-heading">
        <h1>What Dodo remembers</h1>
        <p>
          Activity timestamps and reminder preferences are stored on your
          device.
        </p>
      </div>
      <div className="two-grid">
        <Panel
          title="Device activity"
          subtitle="Persistent history across sleep and restart."
        >
          <div className="info-line">
            Last system activity{" "}
            <strong>
              {s.activityAwareness
                ? formatTime(a.lastActiveAt)
                : "Permission off"}
            </strong>
          </div>
          <div className="info-line">
            Previous session activity{" "}
            <strong>{formatTime(a.previousActiveAt)}</strong>
          </div>
          <div className="info-line">
            Last app heartbeat <strong>{formatTime(a.lastSeenAt)}</strong>
          </div>
          <div className="info-line">
            Last sleep <strong>{formatTime(a.lastSleepAt)}</strong>
          </div>
          <div className="info-line">
            Last wake <strong>{formatTime(a.lastWakeAt)}</strong>
          </div>
          <SettingToggle
            state={state}
            run={run}
            setting="activityAwareness"
            label="Activity awareness"
            description="Use only the operating system's idle duration to learn when you are active."
          />
        </Panel>
        <Panel
          title="Adaptive reminders"
          subtitle="A local contextual bandit learns from your responses."
        >
          <div className="big-stat">
            {learned}
            <small> feedback signals</small>
          </div>
          <SettingToggle
            state={state}
            run={run}
            setting="adaptive"
            label="Learn my preferences"
            description="Permit flexible reminders to be delayed when timing has been inconvenient."
          />
          <Field label={`Maximum delay: ${s.maxDelayMinutes} min`}>
            <input
              type="range"
              min="5"
              max="60"
              step="5"
              value={s.maxDelayMinutes}
              onChange={(e) =>
                void run("saveSettings", {
                  maxDelayMinutes: Number(e.target.value),
                })
              }
            />
          </Field>
          <Button onClick={() => void run("resetLearning")}>
            Reset learned preferences
          </Button>
        </Panel>
      </div>
      <Panel
        title="Learned timing"
        subtitle="Feedback is grouped by reminder type, day type and two-hour time window."
      >
        {state.learning.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Context</th>
                  <th>Delay</th>
                  <th>Signals</th>
                  <th>Average reward</th>
                </tr>
              </thead>
              <tbody>
                {state.learning.map((row) => (
                  <tr key={`${row.context}:${row.action}`}>
                    <td>{row.context.replaceAll(":", " · ")}</td>
                    <td>{row.action ? `${row.action} min` : "On time"}</td>
                    <td>{row.samples}</td>
                    <td>{(row.reward / row.samples).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>
            {s.adaptive
              ? "Dodo is learning. Feedback will appear as you respond to reminders."
              : "Enable adaptive reminders to begin learning."}
          </Empty>
        )}
      </Panel>
      <Panel title="Recent activity">
        {state.history.length ? (
          state.history.slice(0, 15).map((h) => (
            <div className="info-line" key={h.id}>
              <span>{h.detail || h.kind}</span>
              <small>{formatTime(h.timestamp)}</small>
            </div>
          ))
        ) : (
          <Empty>No activity yet.</Empty>
        )}
      </Panel>
    </>
  );
}

function SettingsPage({ state, run }: { state: Snapshot; run: Run }) {
  const s = state.settings;
  const [hotkey, setHotkey] = useState(s.hotkey);
  const [name, setName] = useState(s.name);
  const save = (patch: Partial<Settings>) => void run("saveSettings", patch);
  return (
    <>
      <div className="section-heading">
        <h1>Make it yours</h1>
        <p>Customize the companion, desktop behavior and permissions.</p>
      </div>
      <div className="two-grid">
        <Panel title="Appearance & personality">
          <Field label="Companion nickname">
            <div className="row">
              <input
                value={name}
                maxLength={32}
                onChange={(e) => setName(e.target.value)}
              />
              <Button onClick={() => save({ name })}>Save</Button>
            </div>
          </Field>
          <Field label="Personality">
            <select
              value={s.personality}
              onChange={(e) =>
                save({ personality: e.target.value as Settings["personality"] })
              }
            >
              <option value="playful">Playful & caring</option>
              <option value="quiet">Quiet & focused</option>
              <option value="mischievous">Mischievous</option>
            </select>
          </Field>
          <Field label="Animation frequency">
            <select
              value={s.animationFrequency}
              onChange={(e) =>
                save({
                  animationFrequency: e.target
                    .value as Settings["animationFrequency"],
                })
              }
            >
              <option value="low">Occasional</option>
              <option value="normal">Balanced</option>
              <option value="high">Energetic</option>
            </select>
          </Field>
          <Field label={`Companion size ${Math.round(s.size * 100)}%`}>
            <input
              type="range"
              min=".45"
              max="1.6"
              step=".05"
              value={s.size}
              onChange={(e) => save({ size: Number(e.target.value) })}
            />
          </Field>
          <Field label={`Opacity ${Math.round(s.opacity * 100)}%`}>
            <input
              type="range"
              min=".35"
              max="1"
              step=".05"
              value={s.opacity}
              onChange={(e) => save({ opacity: Number(e.target.value) })}
            />
          </Field>
          <Field label="Idle desktop position">
            <select
              value={s.position}
              onChange={(e) =>
                save({ position: e.target.value as Settings["position"] })
              }
            >
              <option value="bottom-right">Bottom right</option>
              <option value="bottom-left">Bottom left</option>
              <option value="center">Center</option>
            </select>
          </Field>
        </Panel>
        <Panel title="Desktop controls">
          <SettingToggle
            state={state}
            run={run}
            setting="persistent"
            label="Keep buddy on the desktop"
            description="The mascot remains visible between reminders."
          />
          <SettingToggle
            state={state}
            run={run}
            setting="showDot"
            label="Floating summon dot"
            description="Click the dot to summon or drag it to another position."
          />
          <Field
            label="Global keyboard shortcut"
            hint="Examples: CommandOrControl+Shift+D, Alt+Shift+D"
          >
            <div className="row">
              <input
                value={hotkey}
                onChange={(e) => setHotkey(e.target.value)}
              />
              <Button onClick={() => save({ hotkey })}>Save</Button>
            </div>
          </Field>
          <p className={state.shortcut.registered ? "success" : "muted"}>
            {state.shortcut.registered
              ? "Shortcut registered and ready."
              : "Shortcut unavailable. Choose another combination."}
          </p>
          <Button onClick={() => void run("summon")}>Summon now</Button>
          <SettingToggle
            state={state}
            run={run}
            setting="quietEnabled"
            label="Quiet hours"
            description="Schedule a daily period without interruptions."
          />
          <div className="field-grid">
            <Field label="From">
              <input
                type="time"
                value={s.quietStart}
                onChange={(e) => save({ quietStart: e.target.value })}
              />
            </Field>
            <Field label="Until">
              <input
                type="time"
                value={s.quietEnd}
                onChange={(e) => save({ quietEnd: e.target.value })}
              />
            </Field>
          </div>
          <div className="row">
            <Button onClick={() => void run("pause", 30)}>Pause 30m</Button>
            <Button onClick={() => void run("pause", 0)}>Resume</Button>
          </div>
        </Panel>
      </div>
      <Panel
        title="Permissions & privacy"
        subtitle="Optional permissions can be changed any time."
      >
        <SettingToggle
          state={state}
          run={run}
          setting="launchOnLogin"
          label="Start with your computer"
          description="Registers Mr. Dodo as a login application using your operating system."
        />
        <SettingToggle
          state={state}
          run={run}
          setting="nativeNotifications"
          label="System notifications"
          description="Allow native notification banners alongside the companion."
        />
        <SettingToggle
          state={state}
          run={run}
          setting="activityAwareness"
          label="Remember laptop activity"
          description="Read operating-system idle time and save the last active timestamp locally."
        />
        <SettingToggle
          state={state}
          run={run}
          setting="adaptive"
          label="Personalized reminder timing"
          description="Learn from reminder acknowledgements, snoozes and dismissals on your device."
        />
        <div className="info-line">
          Database <strong>Local SQLite storage</strong>
        </div>
        <div className="info-line">
          Version{" "}
          <strong>
            {state.version} ·{" "}
            {state.platform === "win32"
              ? "Windows"
              : state.platform === "darwin"
                ? "macOS"
                : state.platform}
          </strong>
        </div>
      </Panel>
    </>
  );
}

function Onboarding({ run }: { run: Run }) {
  const [activity, setActivity] = useState(false),
    [adaptive, setAdaptive] = useState(false),
    [startup, setStartup] = useState(false),
    [notifications, setNotifications] = useState(false);
  return (
    <div className="modal-backdrop">
      <section className="onboarding">
        <div className="onboarding-art">
          <MascotPreview character="patch" animation="wave" />
        </div>
        <h1>Meet Mr. Dodo.</h1>
        <p>
          A little buddy for reminders, focus, and everyday wins. Choose the
          optional features you want to enable.
        </p>
        <div className="onboarding-options">
          <Toggle
            label="Remember laptop activity"
            description="Store operating-system idle timestamps to remember your last active moment."
            checked={activity}
            onChange={setActivity}
          />
          <Toggle
            label="Learn my reminder preferences"
            description="Use your responses to adapt flexible reminders locally."
            checked={adaptive}
            onChange={setAdaptive}
          />
          <Toggle
            label="Start on login"
            description="Keep Dodo ready when you turn on your computer."
            checked={startup}
            onChange={setStartup}
          />
          <Toggle
            label="Native notifications"
            description="Show system banners in addition to animated reminders."
            checked={notifications}
            onChange={setNotifications}
          />
        </div>
        <Button
          kind="primary full"
          onClick={() =>
            void run("saveSettings", {
              onboardingComplete: true,
              activityAwareness: activity,
              adaptive,
              launchOnLogin: startup,
              nativeNotifications: notifications,
            })
          }
        >
          Meet my companion →
        </Button>
      </section>
    </div>
  );
}

export function Dashboard() {
  const { state, error, run, setError } = useDesktopState();
  const [section, setSection] = useState<Section>("Home");
  if (!state)
    return (
      <div className="loading">
        <div className="brand-icon">▦</div>
        <h1>Mr. Dodo</h1>
        <p>{error || "Getting your companion ready…"}</p>
      </div>
    );
  const views: Record<Section, ReactNode> = {
    Home: <Home state={state} run={run} navigate={setSection} />,
    Companions: <Companions state={state} run={run} />,
    Reminders: <Reminders state={state} run={run} />,
    Tasks: <Tasks state={state} run={run} />,
    Focus: <Focus state={state} run={run} />,
    Habits: <Habits state={state} run={run} />,
    Insights: <Insights state={state} run={run} />,
    Settings: <SettingsPage state={state} run={run} />,
  };
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <span />
            <span />
            <i />
          </div>
          <div>
            <strong>Mr. Dodo</strong>
            <small>YOUR DESKTOP BUDDY</small>
          </div>
        </div>
        <nav aria-label="Main navigation">
          {navigation.map(([name, icon]) => (
            <button
              key={name}
              aria-label={name}
              className={`nav-item ${section === name ? "active" : ""}`}
              onClick={() => setSection(name)}
            >
              <span aria-hidden="true">{icon}</span>
              {name}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="mini-companion">
            <span className="online-dot" />
            <div>
              <strong>{state.settings.name}</strong>
              <small>{displayName(state.settings.character)} · ready</small>
            </div>
          </div>
          <button className="nav-item" onClick={() => void run("summon")}>
            <span aria-hidden="true">✦</span>Summon buddy
          </button>
        </div>
      </aside>
      <main className="content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">Mr. Dodo</span>
            <span className="breadcrumb current"> / {section}</span>
          </div>
          <div className="row">
            <span className="local-status">
              <span className="online-dot" /> Local
            </span>
            <Button kind="small" onClick={() => void run("summon")}>
              Summon ↗
            </Button>
          </div>
        </header>
        {error && (
          <div className="error-banner" role="alert">
            {error}
            <button onClick={() => setError("")}>×</button>
          </div>
        )}
        <div className="page-content" key={section}>
          {views[section]}
        </div>
      </main>
      {!state.settings.onboardingComplete && <Onboarding run={run} />}
    </div>
  );
}
