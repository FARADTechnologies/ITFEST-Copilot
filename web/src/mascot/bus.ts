// Things the mascot should say right now, from anywhere in the app (for example "V2 takes
// container C" after an automatic assignment). Kept tiny and outside the lazy mascot chunk, so
// callers do not load Three.js. The mascot shows the newest line for a few seconds.
import { useSyncExternalStore } from "react";
import type { Key } from "@/i18n";
export type MascotEmotion = string; // FARAD: the 3D mascot is removed; callers still post lines, nobody shows them

export interface MascotLine {
  key: Key;
  params?: Record<string, string | number>;
  emotion: MascotEmotion;
  at: number; // performance.now() when said, so the same line twice still shows
}

let last: MascotLine | null = null;
const listeners = new Set<() => void>();

export function say(key: Key, emotion: MascotEmotion = "explain", params?: Record<string, string | number>) {
  last = { key, params, emotion, at: performance.now() };
  listeners.forEach((fn) => fn());
}

export function useMascotLine(): MascotLine | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => last,
  );
}
