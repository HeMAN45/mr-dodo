export type ReminderScheduleMode = "interval" | "times" | "both";
export interface Settings {
  character: string;
  name: string;
  colors: Record<string, string>;
  size: number;
  opacity: number;
  position: "bottom-right" | "bottom-left" | "center";
  personality: "playful" | "quiet" | "mischievous";
  animationFrequency: "low" | "normal" | "high";
  persistent: boolean;
  showDot: boolean;
  hotkey: string;
  sound: boolean;
  volume: number;
  nativeNotifications: boolean;
  launchOnLogin: boolean;
  onboardingComplete: boolean;
  activityAwareness: boolean;
  adaptive: boolean;
  maxDelayMinutes: number;
  waterEnabled: boolean;
  waterScheduleMode: ReminderScheduleMode;
  waterInterval: number;
  waterTimes: string[];
  taskReminders: boolean;
  breakEnabled: boolean;
  breakScheduleMode: ReminderScheduleMode;
  breakInterval: number;
  breakTimes: string[];
  quietEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  allowUrgent: boolean;
  pomodoroWork: number;
  pomodoroBreak: number;
}
export interface Task {
  id: string;
  title: string;
  notes: string;
  due_at: number | null;
  priority: "low" | "normal" | "urgent";
  repeat_days: number;
  flexible: number;
  completed_at: number | null;
  created_at: number;
}
export interface Reminder {
  id: string;
  kind: string;
  title: string;
  due_at: number;
  priority: string;
  status: string;
  task_id?: string | null;
  context?: string | null;
  action?: number;
}
export interface Habit {
  id: string;
  title: string;
  checked: number;
  created_at: number;
}
export interface Activity {
  lastActiveAt: number | null;
  previousActiveAt: number | null;
  lastSeenAt: number | null;
  idleSeconds: number | null;
  lastSleepAt: number | null;
  lastWakeAt: number | null;
}
export interface Snapshot {
  settings: Settings;
  tasks: Task[];
  reminders: Reminder[];
  habits: Habit[];
  history: {
    id: number;
    kind: string;
    detail: string | null;
    timestamp: number;
  }[];
  learning: {
    context: string;
    action: number;
    samples: number;
    reward: number;
  }[];
  stats: { water: number; completed: number; focus: number };
  focus: {
    phase: "work" | "break";
    endsAt: number;
    breakMinutes: number;
  } | null;
  pausedUntil: number;
  nextWater: number | null;
  nextBreak: number | null;
  activity: Activity;
  shortcut: { registered: boolean; accelerator: string };
  platform: string;
  version: string;
  companionVisible: boolean;
  currentAnimation: string;
}
export interface OverlayState {
  animation: string;
  message: string;
  reminder: Reminder | null;
  sequence: number;
  duration: number;
  chime: boolean;
  visible: boolean;
  phase: "entrance" | "message" | "aftermath" | null;
}
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Frame {
  x: number;
  y: number;
  scale: number;
  clip: string;
  width: number;
  height: number;
  hitbox: Box;
}
export interface DesktopApi {
  action<T = Snapshot>(type: string, input?: unknown): Promise<T>;
  onState(callback: (state: Snapshot) => void): () => void;
  onOverlay(callback: (state: OverlayState) => void): () => void;
  onPointer(
    callback: (point: { x: number; y: number; active: boolean }) => void,
  ): () => void;
  reportHitbox(boxes: Box[]): void;
}
declare global {
  interface Window {
    dodo: DesktopApi;
  }
}

export const formatTime = (time: number | null | undefined) =>
  time
    ? new Date(time).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
export const localDateTime = (time: number | null) =>
  time
    ? new Date(time - new Date(time).getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16)
    : "";
