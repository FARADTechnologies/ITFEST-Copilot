// The map model of the page on screen, for views outside the page (the right dock). MapSlot
// publishes it; it is cleared when the page has no map (Case checks).
import { useEffect, useSyncExternalStore } from "react";
import type { MapModel } from "./types";

let current: { model: MapModel | null; fleet: boolean } = { model: null, fleet: false };
const listeners = new Set<() => void>();

export function usePublishModel(model: MapModel | null, fleet: boolean) {
  useEffect(() => {
    current = { model, fleet };
    listeners.forEach((fn) => fn());
    return () => {
      if (current.model === model) {
        current = { model: null, fleet: false };
        listeners.forEach((fn) => fn());
      }
    };
  }, [model, fleet]);
}

export function useLiveModel(): { model: MapModel | null; fleet: boolean } {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
  );
}
