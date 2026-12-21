import { useEffect, useRef } from "react";
import { createMascotEngine } from "./mascot/engine.js";
import type { Settings } from "./types";

interface Props {
  character: string;
  color?: string;
  animation: string;
  size?: number;
  className?: string;
  sequence?: number;
  thumbnail?: boolean;
}
export function MascotPreview({
  character,
  color,
  animation,
  size = 1,
  className = "",
  sequence = 0,
  thumbnail = false,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof createMascotEngine> | null>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const instance = createMascotEngine(canvas.current, {
      character,
      color,
      size,
      thumbnail,
    });
    engine.current = instance;
    return () => {
      instance.destroy();
      engine.current = null;
    };
  }, []);
  useEffect(() => {
    engine.current?.configure({ character, color, size });
  }, [character, color, size]);
  useEffect(() => {
    engine.current?.play(animation);
  }, [animation, sequence]);
  return (
    <canvas
      ref={canvas}
      className={`mascot-canvas ${className}`}
      aria-label={`${character} companion animation preview`}
    />
  );
}

export function previewColor(
  settings: Settings,
  character = settings.character,
) {
  return settings.colors[character];
}
