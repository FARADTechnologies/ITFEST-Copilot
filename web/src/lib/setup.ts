// Street map set-up kept in the browser: depots (one is active) and a catalogue of vehicle types
// with an energy estimate per vehicle. None of it reaches the planner: plans still come from the
// site rows' round_trip_min and the vehicle limits. The depot only moves where the street map
// draws routes from; the energy numbers are sample values for information.
import { useMemo, useSyncExternalStore } from "react";
import type { Key } from "@/i18n";
import type { MapData } from "./types";
import { VEHICLE_MODELS } from "./vehicleModels";

export interface Depot {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

export type Energy = "diesel" | "electric" | "cng";

export interface VehicleType {
  id: string;
  name: string; // typed by the dispatcher; empty = the built-in name (nameKey)
  nameKey?: Key;
  energy: Energy;
  capacity: number; // L of diesel, kWh of battery or kg of CNG
  per100: number; // L, kWh or kg per 100 km
  payload?: number; // kg it can carry (vehicle models; information only)
  model?: boolean; // a built-in vehicle model (lib/vehicleModels.ts): editable, never deleted
}

export interface VehicleSetup {
  typeId: string;
  start: number; // % of capacity at the start of the shift
}

/** The planner's vehicles: "V1"/"V2" on Two vehicles, "Truck" on One vehicle and Compare. */
export type PlanVehicle = "V1" | "V2" | "Truck";
export const VEHICLES: PlanVehicle[] = ["V1", "V2", "Truck"];
/** Any vehicle on the map: a planner vehicle or an extra one ("V3", "V4", ...). */
export type VehicleName = string;

/** An extra vehicle the dispatcher adds in the browser. The planner takes exactly two vehicles
 *  and never sees these: an extra vehicle is idle at the depot, or drives the stops the
 *  dispatcher gives it by hand (a simulation, marked as such; the plan does not change). */
export interface ExtraVehicle {
  id: string; // "V3", "V4", ...
  typeId: string;
  start: number; // %
  stops: string[]; // site IDs on the open page, in the order it drives them (= stopsBy[page])
  /** Stops per page: each page (one vehicle, two vehicles, compare) has its own sites with the
   *  same IDs (A, B, ...), so a route made on one page never shows up on another. */
  stopsBy: Record<string, string[]>;
}

interface SetupState {
  depots: Depot[] | null; // null: only the depot of data/map.json
  activeId: string | null;
  types: VehicleType[];
  vehicles: Record<PlanVehicle, VehicleSetup>;
  extras: ExtraVehicle[];
  /** Home depot per vehicle (vehicle name -> depot id). Missing or deleted: the active depot.
   *  Only the street map uses it (routes, road km, energy, simulation); plans still use the
   *  rows' round_trip_min. */
  homes: Record<string, string>;
}

const KEY = "setup.v1";
const PAGES = ["single", "fleet", "compare"] as const;
let page: string = "single"; // the open page whose extra-vehicle routes are in extras[].stops
export const DATA_DEPOT_ID = "data";

// sample values (marked as such in the interface)
const DEFAULT_TYPES: VehicleType[] = [
  { id: "e-van", name: "", nameKey: "setup.type.eVan", energy: "electric", capacity: 60, per100: 25 },
  { id: "d-van", name: "", nameKey: "setup.type.dVan", energy: "diesel", capacity: 70, per100: 12 },
  { id: "d-truck", name: "", nameKey: "setup.type.dTruck", energy: "diesel", capacity: 150, per100: 35 },
  // the team's vehicle models, smallest to largest
  ...VEHICLE_MODELS.map((m): VehicleType => ({ id: m.id, name: m.name, energy: m.energy, capacity: m.capacity, per100: m.per100, payload: m.payload, model: true })),
];
const DEFAULT_VEHICLES: Record<PlanVehicle, VehicleSetup> = {
  V1: { typeId: "e-van", start: 80 },
  V2: { typeId: "d-truck", start: 30 },
  Truck: { typeId: "d-van", start: 60 },
};

const fresh = (): SetupState => ({ depots: null, activeId: null, types: DEFAULT_TYPES, vehicles: { ...DEFAULT_VEHICLES }, extras: [], homes: {} });

const num = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

function load(): SetupState {
  const base = fresh();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!raw || typeof raw !== "object") return base;
    const depots = Array.isArray(raw.depots)
      ? (raw.depots as Depot[]).filter((d) => d && typeof d.id === "string" && typeof d.name === "string" && num(d.lat, -90, 90) && num(d.lng, -180, 180))
      : null;
    const types = Array.isArray(raw.types)
      ? (raw.types as VehicleType[]).filter(
          (x) => x && typeof x.id === "string" && typeof x.name === "string" && (x.energy === "diesel" || x.energy === "electric" || x.energy === "cng") && num(x.capacity, 0.001, 1e6) && num(x.per100, 0, 1e5),
        )
      : [];
    // vehicle models added after the browser saved its list come in at their place in the catalogue
    for (const d of base.types) if (d.model && !types.some((x) => x.id === d.id)) types.push(d);
    const vehicles = { ...base.vehicles };
    for (const v of VEHICLES) {
      const s = raw.vehicles?.[v];
      if (s && typeof s.typeId === "string" && num(s.start, 0, 100)) vehicles[v] = { typeId: s.typeId, start: s.start };
    }
    const extras = Array.isArray(raw.extras)
      ? (raw.extras as ExtraVehicle[])
          .filter(
            (x) =>
              x &&
              typeof x.id === "string" &&
              /^V\d+$/.test(x.id) &&
              typeof x.typeId === "string" &&
              num(x.start, 0, 100),
          )
          .map((x) => {
            const ids = (a: unknown) =>
              Array.isArray(a)
                ? [
                    ...new Set(
                      a.filter((id): id is string => typeof id === "string"),
                    ),
                  ]
                : [];
            const by: Record<string, string[]> = {};
            if (x.stopsBy && typeof x.stopsBy === "object")
              for (const p of PAGES) by[p] = ids(x.stopsBy[p]);
            else for (const p of PAGES) by[p] = ids(x.stops); // saved before routes were per page
            return {
              id: x.id,
              typeId: x.typeId,
              start: x.start,
              stopsBy: by,
              stops: by[page],
            };
          })
      : [];
    return {
      depots: depots && depots.length ? depots : null,
      activeId: typeof raw.activeId === "string" ? raw.activeId : null,
      types: types.length ? types : base.types,
      vehicles,
      extras,
      homes:
        raw.homes && typeof raw.homes === "object"
          ? Object.fromEntries(Object.entries(raw.homes as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string"))
          : {},
    };
  } catch {
    return base;
  }
}

let state: SetupState = typeof localStorage === "undefined" ? fresh() : load();
/** The current set-up, for event handlers outside React. */
export const getSetup = () => state;
const listeners = new Set<() => void>();

function set(next: Partial<SetupState>) {
  state = { ...state, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode: keep it for this visit */
  }
  listeners.forEach((fn) => fn());
}

export function useSetup<T>(pick: (s: SetupState) => T): T {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => pick(state),
  );
}

// ------------------------------------------------------------------ depots

export function depotList(s: Pick<SetupState, "depots">, map: MapData | null | undefined): Depot[] {
  if (s.depots) return s.depots;
  const d = map?.depot;
  return d ? [{ id: DATA_DEPOT_ID, name: d.name || "", lat: d.lat, lng: d.lng }] : [];
}

export function activeDepot(list: Depot[], activeId: string | null): Depot | null {
  return list.find((d) => d.id === activeId) ?? list[0] ?? null;
}

/** The depots and the active one, with the data file's depot as the first entry. */
export function useDepots(map: MapData | null | undefined) {
  const depots = useSetup((s) => s.depots);
  const activeId = useSetup((s) => s.activeId);
  // stable objects between renders: the simulation and the map layers rebuild when these change
  const list = useMemo(() => depotList({ depots }, map), [depots, map]);
  const active = useMemo(() => activeDepot(list, activeId), [list, activeId]);
  return { list, active };
}

const nextId = (list: { id: string }[], prefix: string) => {
  let n = list.length + 1;
  while (list.some((d) => d.id === `${prefix}${n}`)) n++;
  return `${prefix}${n}`;
};

export function addDepot(map: MapData | null | undefined, at: { lat: number; lng: number }, name: (n: number) => string): Depot {
  const list = depotList(state, map);
  const id = nextId(list, "d");
  const depot = { id, name: name(list.length + 1), lat: +at.lat.toFixed(6), lng: +at.lng.toFixed(6) };
  set({ depots: [...list, depot], activeId: id });
  return depot;
}

export function moveDepot(map: MapData | null | undefined, id: string, at: { lat: number; lng: number }) {
  set({ depots: depotList(state, map).map((d) => (d.id === id ? { ...d, lat: +at.lat.toFixed(6), lng: +at.lng.toFixed(6) } : d)) });
}

export function renameDepot(map: MapData | null | undefined, id: string, name: string) {
  set({ depots: depotList(state, map).map((d) => (d.id === id ? { ...d, name } : d)) });
}

/** The last depot stays: the street map always needs one. */
export function deleteDepot(map: MapData | null | undefined, id: string) {
  const list = depotList(state, map);
  if (list.length <= 1) return;
  const rest = list.filter((d) => d.id !== id);
  set({ depots: rest, activeId: state.activeId === id ? rest[0].id : state.activeId });
}

export const setActiveDepot = (id: string) => set({ activeId: id });

/** Base a vehicle at a depot (null: follow the active depot). */
export function setHome(vehicle: string, depotId: string | null) {
  const homes = { ...state.homes };
  if (depotId) homes[vehicle] = depotId;
  else delete homes[vehicle];
  set({ homes });
}

/** The vehicle's home depot: its own if it still exists, otherwise the active one. */
export function homeOf(homes: Record<string, string>, vehicle: string, list: Depot[], active: Depot | null): Depot | null {
  return list.find((d) => d.id === homes[vehicle]) ?? active;
}
export const resetDepots = () => set({ depots: null, activeId: null });

// ------------------------------------------------------------------ vehicle types

export function addType(name: string): VehicleType {
  const type: VehicleType = { id: nextId(state.types, "t"), name, energy: "diesel", capacity: 80, per100: 15 };
  set({ types: [...state.types, type] });
  return type;
}

export function updateType(id: string, patch: Partial<Omit<VehicleType, "id">>) {
  set({ types: state.types.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
}

/** A type a vehicle uses cannot be deleted (choose another type for it first). */
export function deleteType(id: string) {
  if (typeInUse(state, id) || state.types.length <= 1 || state.types.find((x) => x.id === id)?.model) return;
  set({ types: state.types.filter((x) => x.id !== id) });
}

export const typeInUse = (s: Pick<SetupState, "vehicles" | "extras">, id: string) =>
  VEHICLES.some((v) => s.vehicles[v].typeId === id) || s.extras.some((x) => x.typeId === id);

const isPlan = (v: string): v is PlanVehicle => (VEHICLES as string[]).includes(v);

/** Type and start level of any vehicle (planner or extra). */
export function setVehicle(v: VehicleName, patch: Partial<VehicleSetup>) {
  if (isPlan(v)) set({ vehicles: { ...state.vehicles, [v]: { ...state.vehicles[v], ...patch } } });
  else set({ extras: state.extras.map((x) => (x.id === v ? { ...x, ...patch } : x)) });
}

export const resetTypes = () =>
  set({ types: DEFAULT_TYPES, vehicles: { ...DEFAULT_VEHICLES }, extras: state.extras.map((x) => ({ ...x, typeId: DEFAULT_TYPES.some((t) => t.id === x.typeId) ? x.typeId : DEFAULT_TYPES[0].id })) });

// ------------------------------------------------------------------ extra vehicles

export const MAX_EXTRAS = 8;

export function addExtra(): ExtraVehicle | null {
  if (state.extras.length >= MAX_EXTRAS) return null;
  let n = 3;
  while (state.extras.some((x) => x.id === `V${n}`)) n++;
  const x: ExtraVehicle = {
    id: `V${n}`,
    typeId: state.types.find((t) => t.id === "d-van")?.id ?? state.types[0].id,
    start: 70,
    stops: [],
    stopsBy: {},
  };
  set({ extras: [...state.extras, x] });
  return x;
}

export const deleteExtra = (id: string) => set({ extras: state.extras.filter((x) => x.id !== id) });

/** The route of an extra vehicle on a page (default: the open page). A toast's Undo can run
 *  after the page changed, so callers that know their page pass it. */
export function setExtraStops(id: string, stops: string[], p: string = page) {
  const next = [...new Set(stops)];
  set({ extras: state.extras.map((x) => (x.id === id ? { ...x, stops: p === page ? next : x.stops, stopsBy: { ...x.stopsBy, [p]: next } } : x)) });
}

/** An extra vehicle's route on a page. */
export const stopsOn = (x: ExtraVehicle, p: string): string[] => x.stopsBy[p] ?? [];

/** Take a site out of every extra route on a page (its row was deleted). */
export function forgetExtraStop(p: string, siteId: string) {
  for (const x of state.extras) if (stopsOn(x, p).includes(siteId)) setExtraStops(x.id, stopsOn(x, p).filter((s) => s !== siteId), p);
}

/** Every extra vehicle's route on a page (presenter mode puts them back when it steps back). */
export const routesOn = (p: string): Record<string, string[]> => Object.fromEntries(state.extras.map((x) => [x.id, [...stopsOn(x, p)]]));
export function restoreRoutesOn(p: string, routes: Record<string, string[]>) {
  for (const x of state.extras) setExtraStops(x.id, routes[x.id] ?? [], p);
}

/** Empty every extra vehicle's route on one page (its data were replaced). */
export function clearExtraStops(p: string) {
  if (!state.extras.some((x) => x.stopsBy[p]?.length)) return;
  set({
    extras: state.extras.map((x) => ({
      ...x,
      stopsBy: { ...x.stopsBy, [p]: [] },
      stops: p === page ? [] : x.stops,
    })),
  });
}

/** The page on screen (App calls it when the tab changes): extras[].stops follow it. */
export function setSetupPage(p: string | null) {
  if (!p || p === page) return;
  page = p;
  set({
    extras: state.extras.map((x) => ({ ...x, stops: x.stopsBy[p] ?? [] })),
  });
}

/** Add a stop at the end of the vehicle's route, or take it out if it is already there. */
export function toggleExtraStop(id: string, site: string) {
  const x = state.extras.find((e) => e.id === id);
  if (!x) return;
  setExtraStops(id, x.stops.includes(site) ? x.stops.filter((s) => s !== site) : [...x.stops, site]);
}

// ------------------------------------------------------------------ colours

const EXTRA_COLOURS = ["#d97706", "#7c3aed", "#0d9488", "#db2777", "#65a30d", "#0891b2", "#9333ea", "#ea580c"];
/** CSS colour of a vehicle: V1 (and the single truck) green, V2 blue, extras from a fixed palette. */
export function vehicleColour(v: VehicleName): string {
  if (v === "V2") return "var(--v2)";
  if (isPlan(v)) return "var(--v1)";
  const n = Number(v.slice(1));
  return EXTRA_COLOURS[(Number.isFinite(n) ? n - 3 : 0) % EXTRA_COLOURS.length];
}
/** Hue turn for the green truck sprite so an extra vehicle's truck takes its colour. */
export function vehicleHue(v: VehicleName): number {
  if (isPlan(v)) return 0;
  const n = Number(v.slice(1));
  return [-95, 120, 30, 175, -40, 60, 140, -70][(Number.isFinite(n) ? n - 3 : 0) % 8];
}

// ------------------------------------------------------------------ energy estimate

export interface EnergyEstimate {
  vehicle: VehicleName;
  type: VehicleType;
  start: number; // %
  startAmount: number; // L or kWh
  kmDone: number;
  kmPlan: number;
  usedDone: number; // L or kWh
  usedPlan: number;
  now: number; // % after the collected stops
  end: number; // % after the planned stops
  next: { id: string; km: number; need: number; reach: boolean } | null;
  missing: string[]; // stops without a road route (not counted)
}

/** Remaining energy = start − consumption × road km of the run (each stop a round trip from the
 *  active depot, as the plan drives them). kmOf returns a stop's round-trip km or null. */
export function estimate(
  vehicle: VehicleName,
  done: string[],
  planned: string[],
  kmOf: (id: string) => number | null,
  s: Pick<SetupState, "types" | "vehicles"> & Partial<Pick<SetupState, "extras">>,
): EnergyEstimate {
  const setup = isPlan(vehicle) ? s.vehicles[vehicle] : (s.extras?.find((x) => x.id === vehicle) ?? { typeId: s.types[0].id, start: 0 });
  const type = s.types.find((x) => x.id === setup.typeId) ?? s.types[0];
  const missing: string[] = [];
  const sum = (ids: string[]) =>
    ids.reduce((a, id) => {
      const k = kmOf(id);
      if (k === null) missing.push(id);
      return a + (k ?? 0);
    }, 0);
  const kmDone = sum(done);
  const kmPlan = sum(planned);
  const use = (km: number) => (km * type.per100) / 100;
  const startAmount = (type.capacity * setup.start) / 100;
  const nowAmount = startAmount - use(kmDone);
  const pct = (amount: number) => Math.max(0, (amount / type.capacity) * 100);
  const nextKm = planned.length ? kmOf(planned[0]) : null;
  return {
    vehicle,
    type,
    start: setup.start,
    startAmount,
    kmDone,
    kmPlan,
    usedDone: use(kmDone),
    usedPlan: use(kmPlan),
    now: pct(nowAmount),
    end: pct(nowAmount - use(kmPlan)),
    next: planned.length && nextKm !== null ? { id: planned[0], km: nextKm, need: use(nextKm), reach: nowAmount >= use(nextKm) } : null,
    missing,
  };
}

/** Full / half / low, the same bands as the battery capsules: > 60 %, 25–60 %, < 25 %. */
export const level = (pct: number): "full" | "half" | "low" => (pct > 60 ? "full" : pct >= 25 ? "half" : "low");
