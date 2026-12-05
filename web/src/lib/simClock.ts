// One simulation clock for every view (street map, depot map, trip progress, radar), so all
// show the same moment of the run. Speed: 1× is real time, 10× (default) makes a 35-minute run
// last 3.5 minutes. Pause and speed are remembered in the browser. Reduced motion: starts paused.
import { useEffect, useState, useSyncExternalStore } from "react";

export const SPEEDS = [1, 10, 30, 60] as const;
export type Speed = (typeof SPEEDS)[number];

const SPEED_KEY = "sim.speed";
const reduce = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function loadSpeed(): Speed {
  const n = Number(typeof localStorage !== "undefined" ? localStorage.getItem(SPEED_KEY) : null);
  return (SPEEDS as readonly number[]).includes(n) ? (n as Speed) : 10;
}

interface ClockState {
  speed: Speed;
  paused: boolean;
  anchorReal: number; // performance.now() when anchorSim was taken
  anchorSim: number; // simulation minutes at anchorReal
  runKey: string; // the plan the clock was last restarted for
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
let state: ClockState = { speed: loadSpeed(), paused: reduce, anchorReal: now(), anchorSim: 0, runKey: "" };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

/** Simulation minutes since the (re)start. */
export function simMinutes(): number {
  if (state.paused) return state.anchorSim;
  return state.anchorSim + ((now() - state.anchorReal) / 1000) * (state.speed / 60);
}

export function setSpeed(speed: Speed) {
  state = { ...state, anchorSim: simMinutes(), anchorReal: now(), speed };
  try {
    localStorage.setItem(SPEED_KEY, String(speed));
  } catch {
    /* private mode */
  }
  emit();
}

export function setPaused(paused: boolean) {
  if (paused === state.paused) return;
  state = { ...state, anchorSim: simMinutes(), anchorReal: now(), paused };
  emit();
}

export const togglePaused = () => setPaused(!state.paused);

/** Back to the start of the run (minute 0). */
export function restart() {
  state = { ...state, anchorSim: 0, anchorReal: now() };
  emit();
}

/** Restart once whenever the plan changes (key: e.g. the vehicles' stop lists). Several views
 *  may call this with the same key; only the first change restarts. */
export function useRunReset(key: string) {
  useEffect(() => {
    if (key && key !== state.runKey) {
      state = { ...state, runKey: key, anchorSim: 0, anchorReal: now() };
      emit();
    }
  }, [key]);
}

/** Speed and pause, for the controls. */
export function useClock(): { speed: Speed; paused: boolean } {
  const speed = useSyncExternalStore(subscribe, () => state.speed);
  const paused = useSyncExternalStore(subscribe, () => state.paused);
  return { speed, paused };
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Current simulation minutes, re-rendered about fps times a second while running (once when
 *  paused). For imperative animation (Leaflet markers) read simMinutes() in your own frame loop. */
export function useSimMinutes(fps = 8): number {
  const { paused, speed } = useClock();
  const [t, setT] = useState(simMinutes);
  useEffect(() => {
    setT(simMinutes());
    if (paused) return;
    let raf = 0;
    let last = 0;
    const tick = (ts: number) => {
      if (ts - last >= 1000 / fps) {
        last = ts;
        setT(simMinutes());
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, speed, fps]);
  // a restart while paused must show minute 0
  useEffect(() => subscribe(() => setT(simMinutes())), []);
  return t;
}
