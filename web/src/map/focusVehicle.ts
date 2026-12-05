// Which vehicle the street map highlights: one chosen in the legend (click; click again to
// clear) and one under the pointer (legend chip, truck or route). The pointer wins while it is
// there. Shared by the legend in MapSlot's footer and the street map; nothing else reads it.
import { useSyncExternalStore } from "react";

let focus: string | null = null;
let hover: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function setFocusVehicle(v: string | null) {
  if (v === focus) return;
  focus = v;
  emit();
}

/** Click on a chip, truck or route: highlight it, or clear when it is already highlighted
 *  (clearing also drops the pointer highlight, so the map shows all vehicles at once). */
export function toggleFocusVehicle(v: string) {
  if (focus === v) {
    focus = null;
    hover = null;
    emit();
  } else setFocusVehicle(v);
}

export function setHoverVehicle(v: string | null) {
  if (v === hover) return;
  hover = v;
  emit();
}

export const getFocusVehicle = () => focus;

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** focus: the chosen vehicle; lit: the one to highlight now (pointer first, then the chosen one). */
export function useFocusVehicle(): { focus: string | null; lit: string | null } {
  const f = useSyncExternalStore(subscribe, () => focus);
  const h = useSyncExternalStore(subscribe, () => hover);
  return { focus: f, lit: h ?? f };
}
