import { useEffect, useRef, useState } from "react";
import { createMascotEngine } from "./mascot/engine.js";
import { CHARACTERS } from "./mascot/catalog.js";
import { useDesktopState } from "./state";
import type { Box, Frame, OverlayState } from "./types";

const initial: OverlayState = {
  animation: "idle",
  message: "",
  reminder: null,
  sequence: 0,
  duration: 0,
  chime: false,
  visible: false,
  phase: null,
};
function bounds(element: HTMLElement | null): Box | null {
  if (!element || !element.isConnected) return null;
  const r = element.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}
function chime(volume: number) {
  try {
    const audio = new AudioContext(),
      gain = audio.createGain();
    gain.connect(audio.destination);
    gain.gain.setValueAtTime(0.001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, volume * 0.13),
      audio.currentTime + 0.045,
    );
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.65);
    [523.25, 659.25, 783.99].forEach((frequency, i) => {
      const tone = audio.createOscillator();
      tone.type = "sine";
      tone.frequency.value = frequency;
      tone.connect(gain);
      tone.start(audio.currentTime + i * 0.12);
      tone.stop(audio.currentTime + 0.65);
    });
    setTimeout(() => void audio.close(), 800);
  } catch {
    /* The user can still read the reminder if audio is unavailable. */
  }
}

export function Overlay() {
  const { state } = useDesktopState();
  const [event, setEvent] = useState<OverlayState>(initial);
  const canvas = useRef<HTMLCanvasElement>(null),
    bubble = useRef<HTMLDivElement>(null),
    controls = useRef<HTMLDivElement>(null);
  const engine = useRef<ReturnType<typeof createMascotEngine> | null>(null);
  const lastReport = useRef(0),
    soundSequence = useRef(-1);
  const lastFrame = useRef<Frame | null>(null);
  useEffect(() => {
    const unsubscribe = window.dodo.onOverlay(setEvent);
    window.dodo
      .action<OverlayState>("overlayState")
      .then(setEvent)
      .catch(() => {});
    return unsubscribe;
  }, []);
  useEffect(() => {
    if (!canvas.current) return;
    const instance = createMascotEngine(canvas.current, {
      desktop: true,
      character: "patch",
      size: 0.9,
      onPet: () => void window.dodo.action("pet"),
      onFrame: (frame: Frame) => {
        lastFrame.current = frame;
        if (bubble.current) {
          const w = bubble.current.offsetWidth,
            h = bubble.current.offsetHeight;
          const top = frame.y - frame.scale * 120 - h - 12;
          const left = Math.max(
            12,
            Math.min(frame.width - w - 12, frame.x - w / 2),
          );
          bubble.current.style.left = `${left}px`;
          bubble.current.style.top = `${Math.max(12, top)}px`;
        }
        const now = performance.now();
        if (now - lastReport.current > 75) {
          lastReport.current = now;
          const boxes = [
            frame.hitbox,
            bounds(bubble.current),
            bounds(controls.current),
          ].filter((box): box is Box => Boolean(box));
          window.dodo.reportHitbox(boxes);
        }
      },
    });
    engine.current = instance;
    const unsubscribe = window.dodo.onPointer((point) =>
      instance.updatePointer(point.x, point.y, point.active),
    );
    return () => {
      unsubscribe();
      instance.destroy();
      engine.current = null;
    };
  }, []);
  useEffect(() => {
    if (!state) return;
    const s = state.settings;
    engine.current?.configure({
      character: s.character,
      color: s.colors[s.character],
      size: s.size,
      opacity: s.opacity,
      position: s.position,
    });
  }, [
    state?.settings.character,
    state?.settings.colors,
    state?.settings.size,
    state?.settings.opacity,
    state?.settings.position,
  ]);
  useEffect(() => {
    if (!event.visible) {
      engine.current?.setSceneAnchor(null);
      engine.current?.pause();
      window.dodo.reportHitbox([]);
      return;
    }
    if (event.phase === "message" && lastFrame.current) {
      const { x, y } = lastFrame.current;
      engine.current?.setSceneAnchor({ x, y });
    } else if (event.phase !== "aftermath") {
      engine.current?.setSceneAnchor(null);
    }
    engine.current?.play(event.animation);
    engine.current?.resume();
  }, [event.sequence, event.animation, event.visible, event.phase]);
  useEffect(() => {
    if (
      event.visible &&
      event.chime &&
      state?.settings.sound &&
      soundSequence.current !== event.sequence
    ) {
      soundSequence.current = event.sequence;
      chime(state.settings.volume);
    }
  }, [
    event.sequence,
    event.visible,
    event.chime,
    state?.settings.sound,
    state?.settings.volume,
  ]);
  useEffect(() => () => window.dodo.reportHitbox([]), []);
  const respond = (response: string, minutes = 5) => {
    if (event.reminder)
      void window.dodo.action("respond", {
        id: event.reminder.id,
        response,
        minutes,
      });
  };
  return (
    <div className="overlay-root">
      <canvas
        className="overlay-canvas"
        ref={canvas}
        aria-label="Mr. Dodo desktop companion"
      />
      {(event.message || event.reminder) && (
        <div ref={bubble} className="speech-bubble">
          <p>{event.message || event.reminder?.title}</p>
          {event.reminder && (
            <div className="speech-actions">
              <button
                className="button primary small"
                onClick={() => respond("accept")}
              >
                {event.reminder.kind === "water"
                  ? "Drank water"
                  : event.reminder.kind === "task"
                    ? "Complete"
                    : "Okay"}
              </button>
              <button
                className="button small"
                onClick={() => respond("snooze")}
              >
                5m later
              </button>
              <button
                className="button subtle small"
                onClick={() => respond("dismiss")}
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}
      <div
        ref={controls}
        className="companion-tools"
        data-position={state?.settings.position || "bottom-right"}
      >
        <button
          aria-label="Open dashboard"
          title="Open dashboard"
          onClick={() => void window.dodo.action("dashboard")}
        >
          ⚙
        </button>
        <button
          aria-label="Hide companion"
          title="Hide companion"
          onClick={() => void window.dodo.action("hide")}
        >
          ×
        </button>
      </div>
    </div>
  );
}

export function Dot() {
  const { state } = useDesktopState();
  const drag = useRef<{
    x: number;
    y: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const character = state?.settings.character || "patch";
  const color =
    state?.settings.colors[character] ||
    (CHARACTERS as Record<string, { color: string }>)[character]?.color ||
    "#79bfc7";
  return (
    <div className="dot-root">
      <button
        className="summon-dot"
        style={{ "--dot-color": color } as React.CSSProperties}
        aria-label="Summon Mr. Dodo"
        title="Click to summon, drag to move, right-click for dashboard"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          drag.current = {
            x: window.screenX,
            y: window.screenY,
            startX: e.screenX,
            startY: e.screenY,
            moved: false,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.screenX - d.startX,
            dy = e.screenY - d.startY;
          if (Math.hypot(dx, dy) > 5) d.moved = true;
          if (d.moved)
            void window.dodo.action("moveDot", { x: d.x + dx, y: d.y + dy });
        }}
        onPointerUp={() => {
          if (drag.current && !drag.current.moved)
            void window.dodo.action("summon");
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            void window.dodo.action("summon");
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          void window.dodo.action("dashboard");
        }}
      >
        <span className="dot-eye" />
        <span className="dot-eye" />
        <span className="dot-pixel" />
      </button>
    </div>
  );
}
