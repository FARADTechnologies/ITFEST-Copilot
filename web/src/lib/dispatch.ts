// Dispatcher assignments: the dispatcher picks a container and decides which vehicle takes it.
// The planner (backend) still makes its plan and the result panels show that plan unchanged;
// an assignment is a layer on top, per page, kept in the browser: the street map, the depot map,
// the trip progress and the dock follow it, and a vehicle pushed over a limit is flagged with
// how much. A container is served by one vehicle: assigning it moves it away from the others.
// Extra vehicles (V3, ...) keep their stops in lib/setup.ts (extras[].stops); planner vehicles
// (V1, V2, Truck) get theirs here.
import { useSyncExternalStore } from "react";
import { clearExtraStops, forgetExtraStop, restoreRoutesOn, routesOn, setExtraStops, stopsOn, useSetup, type ExtraVehicle } from "./setup";

export type DispatchTab = "single" | "fleet" | "compare";

/** site ID -> planner vehicle that takes it. */
type Overrides = Record<string, string>;

const KEY = "dispatch.v1";
let state: Record<DispatchTab, Overrides> = load();
const listeners = new Set<() => void>();

function load(): Record<DispatchTab, Overrides> {
  const empty = { single: {}, fleet: {}, compare: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!raw || typeof raw !== "object") return empty;
    const clean = (o: unknown): Overrides =>
      o && typeof o === "object" ? Object.fromEntries(Object.entries(o as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string")) : {};
    return { single: clean(raw.single), fleet: clean(raw.fleet), compare: clean(raw.compare) };
  } catch {
    return empty;
  }
}

function set(tab: DispatchTab, next: Overrides) {
  state = { ...state, [tab]: next };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode */
  }
  listeners.forEach((fn) => fn());
}

export function useOverrides(tab: DispatchTab | null): Overrides {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => (tab ? state[tab] : EMPTY),
  );
}
const EMPTY: Overrides = {};

const isExtra = (v: string) => /^V\d+$/.test(v) && Number(v.slice(1)) >= 3;

/**
 * Give a container to a vehicle (null: back to what the planner decided). extras: the current extra vehicles (from useSetup), so the site can be taken out
 * of their hand-made routes when it goes to another vehicle.
 */
export function assignSite(tab: DispatchTab, siteId: string, vehicle: string | null, extras: ExtraVehicle[]) {
  const next = { ...state[tab] };
  // a container is served by one vehicle: leave every extra route on this page first
  for (const x of extras) if (stopsOn(x, tab).includes(siteId) && x.id !== vehicle) setExtraStops(x.id, stopsOn(x, tab).filter((s) => s !== siteId), tab);
  if (vehicle === null) delete next[siteId];
  else if (isExtra(vehicle)) {
    // on an extra vehicle's route the planner vehicles let it go (map/simRuns.ts)
    delete next[siteId];
    const x = extras.find((e) => e.id === vehicle);
    if (x && !stopsOn(x, tab).includes(siteId)) setExtraStops(x.id, [...stopsOn(x, tab), siteId], tab);
  } else next[siteId] = vehicle;
  set(tab, next);
}

/** Back to the planner's plan on this page (extra vehicles keep their own routes). */
export const clearAssignments = (tab: DispatchTab) => set(tab, {});

/** A page's data were replaced (scenario, reset, breakdown): its assignments and the extra
 *  vehicles' routes on it no longer mean anything. */
export function clearPage(tab: DispatchTab) {
  if (Object.keys(state[tab]).length) set(tab, {});
  clearExtraStops(tab);
}

/** A site left the page (row deleted): forget its assignment and its place on extra routes,
 *  so a new row that gets the same ID starts unassigned. */
export function forgetSite(tab: DispatchTab, siteId: string) {
  forgetExtraStop(tab, siteId);
  if (!(siteId in state[tab])) return;
  const next = { ...state[tab] };
  delete next[siteId];
  set(tab, next);
}

/** A page's whole dispatcher layer (overrides + extra routes), for presenter mode's step back. */
export interface DispatchSnapshot {
  overrides: Overrides;
  routes: Record<string, string[]>;
}
export const dispatchSnapshot = (tab: DispatchTab): DispatchSnapshot => ({ overrides: { ...state[tab] }, routes: routesOn(tab) });
export function restoreDispatch(tab: DispatchTab, snap: DispatchSnapshot) {
  set(tab, { ...snap.overrides });
  restoreRoutesOn(tab, snap.routes);
}

/** Hook: assignment action bound to the current extras. */
export function useAssign(tab: DispatchTab | null) {
  const extras = useSetup((s) => s.extras);
  return (siteId: string, vehicle: string | null) => tab && assignSite(tab, siteId, vehicle, extras);
}

// ------------------------------------------------------------------ automatic assignment switch

const AUTO_KEY = "dispatch.auto";
let auto = (() => {
  try {
    return localStorage.getItem(AUTO_KEY) !== "0"; // on unless the dispatcher turned it off
  } catch {
    return true;
  }
})();
const autoListeners = new Set<() => void>();

export function setAutoAssign(on: boolean) {
  auto = on;
  try {
    localStorage.setItem(AUTO_KEY, on ? "1" : "0");
  } catch {
    /* private mode */
  }
  autoListeners.forEach((fn) => fn());
}

/** Whether selecting a waiting container gives it to the recommended vehicle at once. */
export function useAutoAssign(): boolean {
  return useSyncExternalStore(
    (fn) => {
      autoListeners.add(fn);
      return () => {
        autoListeners.delete(fn);
      };
    },
    () => auto,
  );
}

/** Current override of a site on a page (undefined: the planner decides or an extra route has it). */
export const overrideOf = (tab: DispatchTab, siteId: string): string | undefined => state[tab][siteId];
