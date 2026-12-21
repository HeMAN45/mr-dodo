const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  nativeImage,
  screen,
  powerMonitor,
  globalShortcut,
  ipcMain,
  Notification,
  session,
} = require("electron");
const path = require("node:path");
const { DodoStore, isQuiet } = require("./store.cjs");
const {
  SUMMON_PATTERNS,
  REACTION_PATTERNS,
  REMINDER_ENTRANCES,
  createShuffleDeck,
} = require("./animation-deck.cjs");

app.setName("Mr. Dodo");
if (process.platform === "win32") app.setAppUserModelId("com.mrdodo.desktop");
if (process.env.DODO_DATA_DIR)
  app.setPath("userData", process.env.DODO_DATA_DIR);
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

const renderer = path.join(__dirname, "..", "dist", "index.html");
const icon = path.join(__dirname, "icon.png");
let store,
  dashboard,
  overlay,
  dot,
  tray,
  quitting = false,
  reminder = null;
let animationTimer, scheduledTick, pointerTimer, activityTimer, behaviorTimer;
let overlayReady = false,
  dotReady = false,
  clickThrough = true,
  hitboxes = [],
  dismissalStreak = 0,
  pendingSulk = false,
  manuallyHidden = false;
let shortcutResult = { registered: false, accelerator: "" };
let overlayState = {
  animation: "idle",
  message: "",
  reminder: null,
  sequence: 0,
  duration: 0,
  chime: false,
  visible: false,
  phase: null,
};
const summonDeck = createShuffleDeck(SUMMON_PATTERNS);
const reactionDeck = createShuffleDeck(REACTION_PATTERNS);
const reminderDeck = createShuffleDeck(Object.keys(REMINDER_ENTRANCES));

function preferences() {
  return {
    preload: path.join(__dirname, "preload.cjs"),
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    autoplayPolicy: "no-user-gesture-required",
  };
}
function secure(window) {
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file:")) event.preventDefault();
  });
}
function send(window, channel, value) {
  if (window && !window.isDestroyed() && !window.webContents.isDestroyed())
    window.webContents.send(channel, value);
}
function state() {
  return {
    ...store.snapshot(),
    shortcut: shortcutResult,
    platform: process.platform,
    version: app.getVersion(),
    companionVisible: overlayState.visible,
    currentAnimation: overlayState.animation,
  };
}
function broadcast() {
  const value = state();
  send(dashboard, "dodo:state", value);
  send(overlay, "dodo:state", value);
  send(dot, "dodo:state", value);
}
function load(window, view) {
  secure(window);
  return window.loadFile(renderer, { query: { view } });
}

function openDashboard() {
  if (dashboard && !dashboard.isDestroyed()) {
    dashboard.show();
    dashboard.focus();
    return;
  }
  dashboard = new BrowserWindow({
    width: 1150,
    height: 820,
    minWidth: 720,
    minHeight: 580,
    show: false,
    title: "Mr. Dodo",
    icon,
    backgroundColor: "#f5f2e9",
    webPreferences: preferences(),
  });
  dashboard.on("close", (event) => {
    if (!quitting) {
      event.preventDefault();
      dashboard.hide();
    }
  });
  dashboard.once("ready-to-show", () => dashboard.show());
  dashboard.on("closed", () => {
    dashboard = null;
  });
  load(dashboard, "dashboard").catch(console.error);
}

function nearestDisplay() {
  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
}
function overlayBounds() {
  return nearestDisplay().workArea;
}
function ensureOverlay() {
  if (overlay && !overlay.isDestroyed()) return overlay;
  overlay = new BrowserWindow({
    ...overlayBounds(),
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    resizable: false,
    fullscreenable: false,
    backgroundColor: "#00000000",
    webPreferences: preferences(),
  });
  overlay.setIgnoreMouseEvents(true, { forward: true });
  clickThrough = true;
  if (process.platform === "darwin")
    overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  overlay.on("closed", () => {
    overlay = null;
    overlayReady = false;
    hitboxes = [];
    overlayState.visible = false;
    if (!quitting && store) syncDot();
  });
  load(overlay, "overlay")
    .then(() => {
      overlayReady = true;
      send(overlay, "dodo:overlay", overlayState);
      send(overlay, "dodo:state", state());
      if (overlayState.phase === "entrance") scheduleReminderReveal();
    })
    .catch(console.error);
  return overlay;
}
function showOverlay(moveDisplay = false) {
  overlayState.visible = true;
  syncDot();
  const win = ensureOverlay();
  if (moveDisplay) win.setBounds(overlayBounds());
  if (!win.isVisible()) win.showInactive();
}
function hideOverlay() {
  clearTimeout(animationTimer);
  animationTimer = null;
  overlayState = {
    animation: "idle",
    message: "",
    reminder: null,
    sequence: overlayState.sequence + 1,
    duration: 0,
    chime: false,
    visible: false,
    phase: null,
  };
  if (overlay && !overlay.isDestroyed()) {
    overlay.hide();
    overlay.setIgnoreMouseEvents(true, { forward: true });
    clickThrough = true;
    if (overlayReady) send(overlay, "dodo:overlay", overlayState);
  }
  hitboxes = [];
  syncDot();
  if (!quitting && store) broadcast();
}

function setManuallyHidden(hidden) {
  manuallyHidden = hidden;
  store.set("companionHidden", hidden);
}

function keepVisibleAfterAnimation() {
  const s = store.settings();
  return s.persistent && s.onboardingComplete && !manuallyHidden;
}

function registerDismissal() {
  if (++dismissalStreak >= 3) {
    dismissalStreak = 0;
    pendingSulk = true;
  }
}

function positionDot(saved) {
  const area = (
    saved
      ? screen.getDisplayNearestPoint({ x: saved.x, y: saved.y })
      : nearestDisplay()
  ).workArea;
  return {
    x: Math.round(
      Math.max(
        area.x,
        Math.min(
          area.x + area.width - 58,
          saved?.x ?? area.x + area.width - 77,
        ),
      ),
    ),
    y: Math.round(
      Math.max(
        area.y,
        Math.min(
          area.y + area.height - 58,
          saved?.y ?? area.y + area.height - 88,
        ),
      ),
    ),
  };
}
function syncDot() {
  if (!store || quitting) return;
  const s = store.settings();
  if (!s.showDot || !s.onboardingComplete || overlayState.visible) {
    if (dot && !dot.isDestroyed()) dot.hide();
    return;
  }
  if (dot && !dot.isDestroyed()) {
    if (dotReady && !dot.isVisible()) dot.showInactive();
    return;
  }
  const bounds = positionDot(store.get("dotPosition"));
  dot = new BrowserWindow({
    ...bounds,
    width: 58,
    height: 58,
    show: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    hasShadow: false,
    focusable: false,
    skipTaskbar: true,
    resizable: false,
    fullscreenable: false,
    backgroundColor: "#00000000",
    webPreferences: preferences(),
  });
  if (process.platform === "darwin")
    dot.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  dot.once("ready-to-show", () => {
    dotReady = true;
    syncDot();
  });
  dot.on("closed", () => {
    dot = null;
    dotReady = false;
  });
  load(dot, "dot").catch(console.error);
}
function syncShortcut() {
  globalShortcut.unregisterAll();
  const accelerator = store.settings().hotkey;
  try {
    shortcutResult = {
      accelerator,
      registered: globalShortcut.register(accelerator, () => summon()),
    };
  } catch {
    shortcutResult = { accelerator, registered: false };
  }
}
function syncLogin() {
  try {
    app.setLoginItemSettings({ openAtLogin: store.settings().launchOnLogin });
  } catch (error) {
    console.warn("Login item unavailable:", error.message);
  }
}
function refreshTray() {
  if (!tray) return;
  const s = store.settings();
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open Mr. Dodo", click: openDashboard },
      { label: "Summon companion", click: summon },
      { label: "Hide companion", click: hideCompanion },
      {
        label: "Preview water reminder",
        click: () => previewReminder("water"),
      },
      { type: "separator" },
      {
        label: "Keep companion visible",
        type: "checkbox",
        checked: s.persistent,
        click: (item) => updateSettings({ persistent: item.checked }),
      },
      {
        label: "Pause reminders for 30 minutes",
        click: () => {
          store.pause(30);
          broadcast();
        },
      },
      {
        label: "Resume reminders",
        click: () => {
          store.pause(0);
          broadcast();
          tick();
        },
      },
      { type: "separator" },
      { label: "Quit Mr. Dodo", click: () => app.quit() },
    ]),
  );
}
function updateSettings(patch) {
  const before = store.settings(),
    after = store.saveSettings(patch);
  if (before.hotkey !== after.hotkey) syncShortcut();
  if (before.launchOnLogin !== after.launchOnLogin) syncLogin();
  syncDot();
  refreshTray();
  if (
    after.onboardingComplete &&
    after.persistent &&
    !before.persistent &&
    !reminder
  ) {
    setManuallyHidden(false);
    play("idle", "", 0);
  }
  if (
    after.onboardingComplete &&
    !before.onboardingComplete &&
    after.persistent
  ) {
    setManuallyHidden(false);
    play("welcome", "Hello! I am here whenever you need me.", 5500);
  }
  if (!after.persistent && !reminder && before.persistent) hideOverlay();
  if (
    [
      "waterEnabled",
      "waterScheduleMode",
      "waterInterval",
      "waterTimes",
      "breakEnabled",
      "breakScheduleMode",
      "breakInterval",
      "breakTimes",
    ].some((key) => Object.hasOwn(patch || {}, key))
  )
    tick();
  else broadcast();
  return state();
}
function play(animation, message = "", duration = 4200, options = {}) {
  clearTimeout(animationTimer);
  animationTimer = null;
  overlayState = {
    animation,
    message,
    reminder: options.reminder || null,
    sequence: overlayState.sequence + 1,
    duration,
    chime: Boolean(options.chime),
    visible: true,
    phase: options.phase || null,
  };
  showOverlay(Boolean(options.moveDisplay));
  if (overlayReady) send(overlay, "dodo:overlay", overlayState);
  if (options.phase === "entrance") {
    if (overlayReady) scheduleReminderReveal();
  } else if (duration > 0 && !options.reminder)
    animationTimer = setTimeout(() => {
      if (reminder) return;
      if (keepVisibleAfterAnimation()) play("idle", "", 0);
      else hideOverlay();
    }, duration);
  broadcast();
}
function summon() {
  setManuallyHidden(false);
  if (reminder) {
    showOverlay(false);
    send(overlay, "dodo:overlay", overlayState);
    return;
  }
  if (pendingSulk) {
    pendingSulk = false;
    play("sulk", "I missed you a little…", 5400, { moveDisplay: true });
    return;
  }
  play(summonDeck.next(), "", 5400, { moveDisplay: true });
}
function hideCompanion() {
  if (!overlayState.visible && !reminder) return;
  setManuallyHidden(true);
  if (reminder) {
    respond(reminder.id, "dismiss");
    return;
  }
  registerDismissal();
  hideOverlay();
}
function animationFor(kind) {
  return (
    { water: "water", task: "todo", break: "break", focus: "celebrate" }[
      kind
    ] || "wave"
  );
}
function showReminder(event) {
  reminder = event;
  const entrance = reminderDeck.next();
  play(entrance, "", REMINDER_ENTRANCES[entrance], {
    phase: "entrance",
    moveDisplay: true,
  });
}
function scheduleReminderReveal() {
  if (
    !reminder ||
    !overlayReady ||
    !overlayState.visible ||
    overlayState.phase !== "entrance" ||
    animationTimer
  )
    return;
  const id = reminder.id;
  const sequence = overlayState.sequence;
  animationTimer = setTimeout(() => {
    animationTimer = null;
    if (
      reminder?.id !== id ||
      overlayState.sequence !== sequence ||
      !overlayState.visible
    )
      return;
    revealReminder(reminder);
  }, overlayState.duration);
}
function revealReminder(event) {
  play(animationFor(event.kind), event.title, 0, {
    reminder: event,
    chime: store.settings().sound,
    phase: "message",
  });
  const s = store.settings();
  if (
    event.id !== "preview" &&
    s.nativeNotifications &&
    Notification.isSupported()
  ) {
    try {
      const note = new Notification({
        title: "Mr. Dodo",
        body: event.title,
        silent: true,
      });
      note.on("click", () => showOverlay(false));
      note.show();
    } catch (error) {
      console.warn("Notification unavailable:", error.message);
    }
  }
}
function previewReminder(kind = "water") {
  if (reminder) {
    showOverlay(false);
    return;
  }
  showReminder({
    id: "preview",
    kind: kind === "task" ? "task" : "water",
    title:
      kind === "task" ? "Your next task is ready." : "Time to drink water!",
    priority: "normal",
    status: "showing",
  });
}
function respond(id, response, minutes = 5) {
  if (!reminder || reminder.id !== id) return state();
  const event = reminder;
  reminder = null;
  if (id !== "preview") store.respond(id, response, minutes);
  if (response === "dismiss") {
    registerDismissal();
    setManuallyHidden(true);
    hideOverlay();
    return state();
  }
  dismissalStreak = 0;
  pendingSulk = false;
  if (response === "accept")
    play(
      event.kind === "task" ? "done" : "happy",
      event.kind === "water" ? "Nice! Stay hydrated." : "You did it!",
      3800,
      { phase: "aftermath" },
    );
  else if (response === "snooze")
    play("wave", "I will come back later.", 2800, { phase: "aftermath" });
  else if (keepVisibleAfterAnimation()) play("idle", "", 0);
  else hideOverlay();
  broadcast();
  return state();
}
function idleSeconds() {
  try {
    return store.settings().activityAwareness
      ? powerMonitor.getSystemIdleTime()
      : null;
  } catch {
    return null;
  }
}
function recordActivity() {
  const s = store.settings();
  store.heartbeat(Date.now(), idleSeconds(), s.activityAwareness);
}
function tick() {
  if (!store || quitting) return;
  const now = Date.now();
  if (reminder && reminder.id !== "preview") {
    const active = store.db
      .prepare("SELECT 1 FROM reminders WHERE id=? AND status='showing'")
      .get(reminder.id);
    if (!active) {
      reminder = null;
      if (keepVisibleAfterAnimation()) play("idle", "", 0);
      else hideOverlay();
    }
  }
  if (store.settings().onboardingComplete && !reminder) {
    const event = store.nextReminder(now, idleSeconds());
    if (event) showReminder(event);
  } else if (store.settings().onboardingComplete) store.queueDue(now);
  broadcast();
}
function pointerTick() {
  if (
    !overlayState.visible ||
    !overlay ||
    overlay.isDestroyed() ||
    !overlay.isVisible()
  )
    return;
  const cursor = screen.getCursorScreenPoint(),
    bounds = overlay.getBounds();
  const point = {
    x: cursor.x - bounds.x,
    y: cursor.y - bounds.y,
    active: true,
  };
  const dotBounds =
    dot && !dot.isDestroyed() && dot.isVisible() ? dot.getBounds() : null;
  const overDot =
    dotBounds &&
    cursor.x >= dotBounds.x &&
    cursor.x <= dotBounds.x + dotBounds.width &&
    cursor.y >= dotBounds.y &&
    cursor.y <= dotBounds.y + dotBounds.height;
  const hit =
    !overDot &&
    hitboxes.some(
      (box) =>
        point.x >= box.x &&
        point.x <= box.x + box.width &&
        point.y >= box.y &&
        point.y <= box.y + box.height,
    );
  if (clickThrough === hit) {
    clickThrough = !hit;
    overlay.setIgnoreMouseEvents(clickThrough, { forward: true });
  }
  send(overlay, "dodo:pointer", point);
}
let nextBehavior = Date.now() + 90_000;
function behaviorTick() {
  const s = store.settings(),
    now = Date.now();
  if (now < nextBehavior) return;
  nextBehavior =
    now +
    ({ low: 360_000, normal: 150_000, high: 65_000 }[s.animationFrequency] ||
      150_000) +
    Math.random() * 45_000;
  if (
    !s.onboardingComplete ||
    !s.persistent ||
    manuallyHidden ||
    s.personality === "quiet" ||
    reminder ||
    overlayState.animation !== "idle" ||
    isQuiet(s, now) ||
    store.get("focus")?.phase === "work" ||
    !overlay?.isVisible()
  )
    return;
  const choices =
    s.personality === "mischievous"
      ? ["hide", "roll", "swing", "dance", "left", "laugh"]
      : ["wave", "thinking", "dance", "pet", "sleep"];
  play(choices[Math.floor(Math.random() * choices.length)], "", 4300);
}

function trusted(event) {
  return [dashboard, overlay, dot].some(
    (win) => win && !win.isDestroyed() && win.webContents === event.sender,
  );
}
ipcMain.handle("dodo:action", (event, type, input) => {
  if (!trusted(event)) throw new Error("Untrusted desktop window.");
  switch (type) {
    case "snapshot":
      return state();
    case "overlayState":
      return overlayState;
    case "saveSettings":
      return updateSettings(input);
    case "summon":
      summon();
      break;
    case "hide":
      hideCompanion();
      break;
    case "dashboard":
      openDashboard();
      break;
    case "previewReminder":
      previewReminder(input);
      break;
    case "respond":
      return respond(String(input?.id || ""), input?.response, input?.minutes);
    case "playAnimation":
      if (!reminder && typeof input === "string" && /^[a-z]+$/.test(input))
        play(input, "", 5000);
      break;
    case "pet":
      if (!reminder) play(reactionDeck.next(), "", 4200);
      break;
    case "upsertTask":
      store.upsertTask(input);
      tick();
      break;
    case "completeTask":
      if (store.completeTask(String(input))) {
        if (reminder?.task_id === input) reminder = null;
        if (!reminder) play("done", "Task complete!", 4000);
      }
      break;
    case "deleteTask":
      store.deleteTask(String(input));
      tick();
      break;
    case "addHabit":
      store.addHabit(input);
      break;
    case "toggleHabit":
      store.toggleHabit(String(input));
      break;
    case "deleteHabit":
      store.deleteHabit(String(input));
      break;
    case "logWater":
      if (reminder?.kind === "water" && reminder.id !== "preview")
        return respond(reminder.id, "accept");
      store.logWater();
      if (!reminder) play("happy", "Nice! Stay hydrated.", 3000);
      break;
    case "startFocus":
      store.startFocus(input);
      if (!reminder) play("study", "Let’s focus together.", 0);
      break;
    case "stopFocus":
      store.stopFocus();
      if (!reminder) {
        if (keepVisibleAfterAnimation()) play("idle", "", 0);
        else hideOverlay();
      }
      break;
    case "pause":
      store.pause(input);
      break;
    case "resetLearning":
      store.resetLearning();
      break;
    case "moveDot":
      if (
        event.sender === dot?.webContents &&
        Number.isFinite(input?.x) &&
        Number.isFinite(input?.y)
      ) {
        const point = positionDot(input);
        dot.setPosition(point.x, point.y);
        store.set("dotPosition", point);
      }
      break;
    case "quit": {
      const value = state();
      app.quit();
      return value;
    }
    default:
      throw new Error(`Unknown desktop action: ${type}`);
  }
  broadcast();
  return state();
});
ipcMain.on("dodo:hitbox", (event, boxes) => {
  if (
    !overlayState.visible ||
    !overlay ||
    event.sender !== overlay.webContents ||
    !Array.isArray(boxes)
  )
    return;
  hitboxes = boxes
    .slice(0, 5)
    .filter(
      (box) =>
        ["x", "y", "width", "height"].every((key) =>
          Number.isFinite(box?.[key]),
        ) &&
        box.width >= 0 &&
        box.height >= 0,
    );
  pointerTick();
});

if (gotLock) {
  app
    .whenReady()
    .then(() => {
      session.defaultSession.setPermissionRequestHandler(
        (_contents, _permission, callback) => callback(false),
      );
      session.defaultSession.setPermissionCheckHandler(() => false);
      store = new DodoStore(path.join(app.getPath("userData"), "dodo.sqlite"));
      manuallyHidden = Boolean(store.get("companionHidden", false));
      store.startSession();
      recordActivity();
      const trayImage = nativeImage.createFromPath(icon);
      tray = new Tray(trayImage.resize({ width: 24, height: 24 }));
      tray.setToolTip("Mr. Dodo");
      tray.on("click", openDashboard);
      syncShortcut();
      syncLogin();
      syncDot();
      refreshTray();
      openDashboard();
      if (keepVisibleAfterAnimation()) play("welcome", "Welcome back!", 3800);
      scheduledTick = setInterval(tick, 5000);
      pointerTimer = setInterval(pointerTick, 24);
      activityTimer = setInterval(recordActivity, 30000);
      behaviorTimer = setInterval(behaviorTick, 10000);
      tick();
      powerMonitor.on("suspend", () => {
        recordActivity();
        store.set("lastSleepAt", Date.now());
      });
      powerMonitor.on("resume", () => {
        const now = Date.now(),
          slept = store.get("lastSleepAt", now);
        store.set("lastWakeAt", now);
        recordActivity();
        tick();
        if (
          !reminder &&
          keepVisibleAfterAnimation() &&
          now - slept > 5 * 60000 &&
          !isQuiet(store.settings(), now)
        )
          play("welcome", "Welcome back!", 3500);
      });
      powerMonitor.on("lock-screen", recordActivity);
      powerMonitor.on("unlock-screen", () => {
        recordActivity();
        tick();
      });
      screen.on("display-removed", () => {
        if (overlay && !overlay.isDestroyed())
          overlay.setBounds(overlayBounds());
        if (dot && !dot.isDestroyed()) {
          const point = positionDot(store.get("dotPosition"));
          dot.setPosition(point.x, point.y);
        }
      });
    })
    .catch((error) => {
      console.error("Mr. Dodo startup failed:", error);
      app.quit();
    });
  app.on("second-instance", () => {
    if (store) openDashboard();
  });
  app.on("activate", () => {
    if (store) openDashboard();
  });
  app.on("window-all-closed", () => {});
  app.on("before-quit", () => {
    quitting = true;
    clearTimeout(animationTimer);
    [scheduledTick, pointerTimer, activityTimer, behaviorTimer].forEach(
      clearInterval,
    );
    globalShortcut.unregisterAll();
    if (store) {
      recordActivity();
      store.close();
      store = null;
    }
  });
}
