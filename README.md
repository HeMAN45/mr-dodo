# Mr. Dodo

**Your little digital companion.** Mr. Dodo is an offline-first desktop companion for Windows and macOS, with animated characters, productivity tools, and personalized reminders.

## Getting started

Install Node.js 24 or newer, then run:

```sh
npm ci
npm run dev
```

The first launch presents optional permissions for activity awareness, adaptive reminders, login startup, and native notifications. The companion can be summoned using the floating dot, the tray/menu-bar icon, or `Ctrl+Shift+D` (Windows) / `Cmd+Shift+D` (macOS). Closing the dashboard keeps the background application running. Use **Quit Mr. Dodo** from its tray/menu-bar menu to exit fully.

## Companions

- **Pixel** — Patch, Ember, Moon Wisp, Sprig, Pikachu, and Boo.
- **Smooth** — Patch, Ember, Moon Wisp, Sprig, Pikachu, and Boo with rounded, individually drawn silhouettes, plus Ripple with a continuously animated wavy hem.

The gallery includes 70 procedural animations covering emotions, entrances, movements, gestures, and productivity. You can change the companion's color, name, size, opacity, personality, and position. The animation engine is shared by the gallery and the real transparent desktop overlay. Summons use a shuffled deck of 48 performances, without repeating a pattern until the deck is exhausted.

## Features in this initial development release

- Water and movement-break reminders by interval, specific daily times, or both, with one-click schedule modes, time pickers, acknowledgements, and snoozing.
- Task creation, priority, notes, deadlines, reminders, recurring tasks, and completion history.
- Daily habits, recorded hydration, breaks, Pomodoro focus sessions, and activity summaries.
- A global shortcut, floating summon dot, system tray/menu bar, and optional startup. The dot appears only while the character is hidden, and closing the character cancels its scene immediately.
- Scheduled reminders select from 26 short entrances in a separate, non-repeating deck, then reveal the notification at the point where the companion enters. Entrances include sneaky crawls, wall peeks, web hero drops, playful haunts, and star bursts.
- Two visual categories, random entrances, interactive reactions, and repeated-dismissal behavior.
- SQLite persistence for schedules, tasks, reminder responses, companion preferences, last active timestamps, and sleep/wake events.
- An optional contextual bandit that learns from reminder feedback. Explicit quiet hours, focus sessions, user-configured limits, and task urgency control delivery. Flexible reminders can be postponed once per occurrence.

Activity awareness is opt-in and uses system idle duration. All application data and learning state are stored in the Electron user data directory (`dodo.sqlite`) and remain on the computer. The app uses local renderer resources and a narrow sandboxed preload interface.

## Build and verify

```sh
npm test
npm run build
npm start
```

Create a platform installer on the matching operating system:

```sh
npm run dist:win  # Windows NSIS installer
npm run dist:mac  # macOS universal DMG (Intel and Apple Silicon)
```

The GitHub Actions workflow builds Windows and macOS packages. These development installers are unsigned. A public release requires platform signing and, for macOS, notarization credentials. A macOS build and hardware-specific overlay behavior should be verified on a Mac before public distribution.

## Project layout

| Path                  | Responsibility                                                         |
| --------------------- | ---------------------------------------------------------------------- |
| `desktop/main.cjs`    | Electron windows, desktop integrations, scheduler, and IPC             |
| `desktop/store.cjs`   | SQLite data model, time calculations, task recurrence, learning policy |
| `desktop/preload.cjs` | Restricted renderer bridge                                             |
| `src/mascot/`         | Character catalog and reusable animation renderer                      |
| `src/Dashboard.tsx`   | Productivity and companion configuration interface                     |
| `src/Overlay.tsx`     | Transparent desktop companion and floating summon dot                  |
| `tests/`              | Reminder timing, persistence, and learning regression checks           |

## Roadmap

This release establishes the character engine, desktop windows, reminders, adaptive scheduling, productivity dashboard, and packaging workflow. Subsequent releases will focus on platform integration refinement, animation polish, resource profiling, signing, additional companions, and optional integrations.
