import { useEffect, useState } from "react";
import type { Snapshot } from "./types";

export function useDesktopState() {
  const [state, setState] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!window.dodo) {
      setError("Open Mr. Dodo using the desktop application.");
      return;
    }
    let mounted = true;
    const unsubscribe = window.dodo.onState((value) => {
      if (mounted) setState(value);
    });
    window.dodo
      .action("snapshot")
      .then((value) => {
        if (mounted) setState(value);
      })
      .catch((e) => {
        if (mounted) setError(String(e.message || e));
      });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);
  async function run(type: string, value?: unknown) {
    try {
      setError("");
      const next = await window.dodo.action(type, value);
      if (next?.settings) setState(next);
      return next;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    }
  }
  return { state, error, run, setError };
}
