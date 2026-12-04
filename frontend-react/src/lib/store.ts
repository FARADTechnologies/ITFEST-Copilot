// Dashboard state: inputs per tab (persisted), last valid result per tab, operation log.
// A tiny external store read with useSyncExternalStore, so actions always see fresh state.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { api } from "./api";
import {
  findRow,
  joinIds,
  limitsPayload,
  nextSiteId,
  siteRow,
  sitePayload,
  vehiclePayload,
} from "./model";
import {
  applyBreakdownTo,
  compareScenario,
  fleetScenarios,
  fleetStateFor,
  singleScenario,
  singleStateFor,
  type CompareState,
  type FleetState,
  type SingleState,
} from "./scenarios";
import type {
  CalcTab,
  Defaults,
  FieldErr,
  FleetResponse,
  LimitsText,
  PlanResponse,
  ReplanResponse,
  SiteRow,
  TabId,
  VehicleText,
} from "./types";
import {
  compareView,
  fleetView,
  singleView,
  type CompareView,
  type FleetView,
  type SingleView,
} from "./views";

const STORE_KEY = "farad.collection-planner.v2";
const LOG_LIMIT = 400;

export interface Summary {
  plan: string;
  urgent: number;
  weight: number;
  time: number;
}

export type LogKind = "input" | "calc" | "serviced" | "scenario" | "invalid" | "reset";

export interface LogEntry {
  at: string;
  tab: CalcTab;
  kind: LogKind;
  title: string;
  details: string[];
  note?: string;
  before: Summary | null;
  after: Summary | null;
}

export interface Last<V> {
  at: string;
  data: unknown;
  view: V;
}

export interface Runtime<V> {
  last: Last<V> | null;
  errors: FieldErr[];
  offline: boolean;
  busy: boolean;
}

interface Snapshot {
  limits?: Record<string, string>;
  vehicles?: VehicleText[];
  sites: Omit<SiteRow, "idx" | "vehicle">[];
  completed: Omit<SiteRow, "idx" | "vehicle">[];
}

export interface AppState {
  tab: TabId;
  detailed: boolean;
  defaults: Defaults | null;
  single: SingleState;
  fleet: FleetState;
  compare: CompareState;
  log: LogEntry[];
  rt: { single: Runtime<SingleView>; fleet: Runtime<FleetView>; compare: Runtime<CompareView> };
  hover: string | null;
}

const emptyRt = () => ({ last: null, errors: [], offline: false, busy: false });

let state: AppState = {
  tab: "single",
  detailed: false,
  defaults: null,
  single: { scenario: "start", sites: [], limits: { capacity_kg: "50", time_limit_min: "35" }, completed: [] },
  fleet: { scenario: "case", sites: [], vehicles: [], completed: [] },
  compare: { scenario: "cmp45", sites: [], limits: { capacity_kg: "45", time_limit_min: "35" } },
  log: [],
  rt: { single: emptyRt(), fleet: emptyRt(), compare: emptyRt() },
  hover: null,
};

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const getState = () => state;

function set(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  const p = typeof patch === "function" ? patch(state) : patch;
  state = { ...state, ...p };
  listeners.forEach((fn) => fn());
  save();
}

export function useStore<T>(select: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state));
}

function setRt<T extends CalcTab>(tab: T, patch: Partial<AppState["rt"][T]>) {
  set((s) => ({ rt: { ...s.rt, [tab]: { ...s.rt[tab], ...patch } } }));
}

// ---------------------------------------------------------------- persistence

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const keep = {
      v: 2,
      tab: state.tab,
      detailed: state.detailed,
      single: state.single,
      fleet: state.fleet,
      compare: state.compare,
      log: state.log.slice(0, LOG_LIMIT),
    };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(keep));
    } catch {
      /* storage full or disabled */
    }
  }, 200);
}

function restore(): Set<CalcTab> {
  const restored = new Set<CalcTab>();
  let saved: Record<string, unknown> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
  } catch {
    saved = null;
  }
  if (!saved || saved.v !== 2) return restored;
  const patch: Partial<AppState> = {};
  for (const t of ["single", "fleet", "compare"] as const) {
    const x = saved[t] as { sites?: unknown; vehicles?: unknown } | undefined;
    if (!x || !Array.isArray(x.sites)) continue;
    if (t === "fleet" && !(Array.isArray(x.vehicles) && x.vehicles.length === 2)) continue;
    (patch as Record<string, unknown>)[t] = x;
    restored.add(t);
  }
  patch.log = Array.isArray(saved.log) ? (saved.log as LogEntry[]) : [];
  patch.detailed = saved.detailed === true;
  const tab = saved.tab as TabId;
  patch.tab = ["single", "fleet", "compare", "checks"].includes(tab) ? tab : "single";
  state = { ...state, ...patch };
  return restored;
}

// ---------------------------------------------------------------- log helpers

const SITE_FIELDS: Record<string, [string, string]> = {
  id: ["ID", ""], name: ["name", ""], material: ["material", ""],
  fill_pct: ["fill", " %"], load_kg: ["load", " kg"], round_trip_min: ["round trip", " min"],
};
const LIMIT_FIELDS: Record<string, [string, string]> = {
  capacity_kg: ["Weight limit", " kg"],
  time_limit_min: ["Time limit", " min"],
};

const showVal = (v: string, unit: string) => (v === "" ? "(empty)" : `${v}${unit}`);

function rowsSnapshot(rows: SiteRow[]) {
  return rows.map((r) => ({
    k: r.k, id: r.id.trim(), name: r.name.trim(), material: r.material.trim(),
    fill_pct: r.fill_pct.trim(), load_kg: r.load_kg.trim(), round_trip_min: r.round_trip_min.trim(),
  }));
}

function diffSites(before: Snapshot["sites"], after: Snapshot["sites"], moved: Set<string>): string[] {
  const out: string[] = [];
  const old = new Map(before.map((r) => [r.k, r]));
  const now = new Map(after.map((r) => [r.k, r]));
  for (const r of after) {
    const o = old.get(r.k);
    if (!o) {
      if (!moved.has(r.k)) out.push(`Added site ${r.id || "(no ID)"}`);
      continue;
    }
    for (const [f, [label, unit]] of Object.entries(SITE_FIELDS)) {
      const a = (o as Record<string, string>)[f];
      const b = (r as Record<string, string>)[f];
      if (a === b) continue;
      if (f === "id") out.push(`Site ID ${showVal(a, "")} → ${showVal(b, "")}`);
      else if (f === "name" || f === "material") out.push(`Site ${r.id} ${label} “${a}” → “${b}”`);
      else out.push(`Site ${r.id} ${label} ${showVal(a, unit)} → ${showVal(b, unit)}`);
    }
  }
  for (const o of before) if (!now.has(o.k) && !moved.has(o.k)) out.push(`Removed site ${o.id || "(no ID)"}`);
  return out;
}

function diffFields(before: Record<string, string>, after: Record<string, string>, labels: Record<string, [string, string]>) {
  const out: string[] = [];
  for (const [f, [label, unit]] of Object.entries(labels)) {
    if (before[f] !== after[f]) out.push(`${label} ${showVal(before[f], unit)} → ${showVal(after[f], unit)}`);
  }
  return out;
}

function snapshot(tab: CalcTab): Snapshot {
  if (tab === "fleet") {
    const st = state.fleet;
    return {
      vehicles: st.vehicles.map((v) => ({ id: v.id.trim(), capacity_kg: v.capacity_kg.trim(), time_limit_min: v.time_limit_min.trim() })),
      sites: rowsSnapshot(st.sites),
      completed: rowsSnapshot(st.completed),
    };
  }
  const st = tab === "single" ? state.single : state.compare;
  return {
    limits: { capacity_kg: String(st.limits.capacity_kg).trim(), time_limit_min: String(st.limits.time_limit_min).trim() },
    sites: rowsSnapshot(st.sites),
    completed: tab === "single" ? rowsSnapshot(state.single.completed) : [],
  };
}

function diff(tab: CalcTab, a: Snapshot, b: Snapshot): string[] {
  const moved = new Set([...a.completed, ...b.completed].map((r) => r.k));
  if (tab === "fleet") {
    const out: string[] = [];
    (b.vehicles || []).forEach((v, i) => {
      const o = a.vehicles?.[i];
      if (!o) return;
      out.push(...diffFields(o as unknown as Record<string, string>, v as unknown as Record<string, string>, {
        capacity_kg: [`${v.id} weight limit`, " kg"],
        time_limit_min: [`${v.id} time limit`, " min"],
      }));
    });
    return [...out, ...diffSites(a.sites, b.sites, moved)];
  }
  return [...diffFields(a.limits!, b.limits!, LIMIT_FIELDS), ...diffSites(a.sites, b.sites, moved)];
}

function summaryOf(tab: CalcTab, view: SingleView | FleetView | CompareView): Summary {
  if (tab === "single") {
    const v = view as SingleView;
    return { plan: joinIds(v.runIds), urgent: v.urgent, weight: v.weight, time: v.time };
  }
  if (tab === "fleet") {
    const v = view as FleetView;
    return { plan: v.joint.runs.map((r) => `${r.vehicle} ${joinIds(r.sites)}`).join(", "), urgent: v.urgent, weight: v.weight, time: v.time };
  }
  const v = view as CompareView;
  return {
    plan: `${joinIds(v.plan.selected)} (baseline ${joinIds(v.baseline.selected)})`,
    urgent: v.plan.urgent_count,
    weight: Number(v.plan.total_weight),
    time: Number(v.plan.total_time),
  };
}

function addLog(entry: Omit<LogEntry, "at">) {
  set((s) => ({ log: [{ at: new Date().toISOString(), ...entry }, ...s.log].slice(0, LOG_LIMIT) }));
}

export function clearLog() {
  set({ log: [] });
}

// ---------------------------------------------------------------- recalculation

export interface Cause {
  kind: LogKind;
  title?: string;
  silent?: boolean;
  toast?: string; // message for a toast that replaces the default "Plan updated" one
  undo?: () => void;
}

const snaps: Partial<Record<CalcTab, { snap: Snapshot; summary: Summary | null }>> = {};
let quiet = false; // presenter mode: the caption explains each change, so no toasts

/** Presenter mode turns toasts off while the guided tour runs. */
export function setQuiet(q: boolean) {
  quiet = q;
  if (q) toast.dismiss();
}
const tokens: Record<CalcTab, number> = { single: 0, fleet: 0, compare: 0 };
const timers: Partial<Record<CalcTab, ReturnType<typeof setTimeout>>> = {};
const errSig: Partial<Record<CalcTab, string>> = {};

function request(tab: CalcTab): { path: string; body: unknown } {
  if (tab === "single") {
    const st = state.single;
    const body: Record<string, unknown> = { sites: st.sites.map(sitePayload), limits: limitsPayload(st.limits) };
    if (!st.completed.length) return { path: "/api/plan", body };
    // Collected sites travel as snapshots: their load and time stay fixed in the run.
    body.serviced = st.completed.map(sitePayload);
    return { path: "/api/replan", body };
  }
  if (tab === "fleet") {
    const st = state.fleet;
    return {
      path: "/api/fleet/plan",
      body: {
        sites: st.sites.map(sitePayload),
        vehicles: st.vehicles.map(vehiclePayload),
        completed: st.completed.map((c) => ({ vehicle: c.vehicle, site: sitePayload(c) })),
      },
    };
  }
  const st = state.compare;
  return { path: "/api/plan", body: { sites: st.sites.map(sitePayload), limits: limitsPayload(st.limits) } };
}

function toView(tab: CalcTab, data: unknown) {
  if (tab === "single") return singleView(data as PlanResponse | ReplanResponse);
  if (tab === "fleet") return fleetView(data as FleetResponse);
  return compareView(data as PlanResponse);
}

export function scheduleRecalc(tab: CalcTab, delay = 350) {
  clearTimeout(timers[tab]);
  timers[tab] = setTimeout(() => void recalc(tab), delay);
}

export async function recalc(tab: CalcTab, cause: Cause | null = null) {
  clearTimeout(timers[tab]);
  const token = ++tokens[tab];
  const { path, body } = request(tab);
  setRt(tab, { busy: true });
  const res = await api<unknown>(path, body);
  if (token !== tokens[tab]) return; // a newer calculation has started
  if (res.offline) {
    setRt(tab, { offline: true, busy: false });
    return;
  }
  const prev = snaps[tab];
  const snap = snapshot(tab);
  const changes = prev ? diff(tab, prev.snap, snap) : [];
  if (!res.ok) {
    setRt(tab, { errors: res.errors, offline: false, busy: false });
    const sig = res.errors.map((e) => `${e.field}|${e.message}`).join(";");
    if (sig === errSig[tab] && !cause) return;
    errSig[tab] = sig;
    if (cause?.silent) return;
    const title = cause?.title ?? (changes.length === 1 ? changes[0] : `${changes.length || "Input"} input change${changes.length === 1 ? "" : "s"}`);
    addLog({
      tab, kind: "invalid", title,
      details: changes.length > 1 ? changes : [],
      note: `Not valid: ${res.errors[0].message}${res.errors.length > 1 ? ` (and ${res.errors.length - 1} more)` : ""} Kept the last valid result.`,
      before: prev?.summary ?? null, after: null,
    });
    return;
  }
  const view = toView(tab, res.data);
  const after = summaryOf(tab, view);
  const before = prev?.summary ?? null;
  snaps[tab] = { snap, summary: after };
  errSig[tab] = "";
  set((s) => ({
    rt: { ...s.rt, [tab]: { last: { at: new Date().toISOString(), data: res.data, view }, errors: [], offline: false, busy: false } },
  }));
  if (cause?.silent || (!cause && !changes.length)) return;

  let title: string;
  let details = changes;
  if (cause?.title) {
    title = cause.title;
    details = cause.kind === "calc" ? changes : [];
  } else if (cause?.kind === "calc") title = changes.length ? "Recalculated after input changes" : "Recalculated (no input change)";
  else if (changes.length === 1) {
    title = changes[0];
    details = [];
  } else title = `${changes.length} input changes`;
  addLog({ tab, kind: cause ? cause.kind : "input", title, details, before, after });

  if (quiet) return;
  if (cause?.toast) {
    toast.success(cause.toast, cause.undo ? { action: { label: "Undo", onClick: cause.undo } } : undefined);
  } else if (before && before.plan !== after.plan) {
    toast(`Plan updated: ${before.plan} → ${after.plan}`, {
      description: `${after.urgent} urgent, ${after.weight} kg, ${after.time} min`,
    });
  }
}

// ---------------------------------------------------------------- input actions

type RowsTab = CalcTab;

function tabState(tab: RowsTab) {
  return state[tab];
}

function patchTab<T extends CalcTab>(tab: T, patch: Partial<AppState[T]>) {
  set((s) => ({ [tab]: { ...s[tab], ...patch } }) as Partial<AppState>);
}

export function editSite(tab: RowsTab, k: string, field: keyof SiteRow, value: string) {
  const st = tabState(tab);
  patchTab(tab, { sites: st.sites.map((r) => (r.k === k ? { ...r, [field]: value } : r)) } as never);
  scheduleRecalc(tab);
}

export function setLimit(tab: "single" | "compare", key: keyof LimitsText, value: string, now = false) {
  const st = state[tab];
  patchTab(tab, { limits: { ...st.limits, [key]: value } } as never);
  if (now) void recalc(tab);
  else scheduleRecalc(tab);
}

export function setVehicle(i: number, key: keyof VehicleText, value: string) {
  const st = state.fleet;
  patchTab("fleet", { vehicles: st.vehicles.map((v, j) => (j === i ? { ...v, [key]: value } : v)) });
  scheduleRecalc("fleet");
}

export function addSite(tab: RowsTab): string {
  const st = tabState(tab);
  const all = [...st.sites, ...("completed" in st ? st.completed : [])];
  const row = siteRow({ id: nextSiteId(all) });
  patchTab(tab, { sites: [...st.sites, row] } as never);
  void recalc(tab);
  return row.k;
}

export function removeSite(tab: RowsTab, k: string) {
  const st = tabState(tab);
  patchTab(tab, { sites: st.sites.filter((r) => r.k !== k) } as never);
  void recalc(tab);
}

export function collect(tab: "single" | "fleet", id: string, vehicle: string | null = null) {
  const st = state[tab];
  const i = findRow(st.sites, id);
  if (i < 0) return;
  const row = { ...st.sites[i], idx: i, ...(vehicle ? { vehicle } : {}) };
  patchTab(tab, { sites: st.sites.filter((_, j) => j !== i), completed: [...st.completed, row] } as never);
  const where = vehicle ? `${vehicle}’s run` : "the run";
  void recalc(tab, {
    kind: "serviced",
    title: `Marked ${row.id.trim()} collected${vehicle ? ` by ${vehicle}` : ""}: ${row.load_kg} kg and ${row.round_trip_min} min kept in ${where}`,
    toast: `${row.id.trim()} collected${vehicle ? ` by ${vehicle}` : ""}: ${row.load_kg} kg and ${row.round_trip_min} min stay in ${where}`,
    undo: () => undoCollect(tab, row.k),
  });
}

export function undoCollect(tab: "single" | "fleet", k: string) {
  const st = state[tab];
  const row = st.completed.find((c) => c.k === k);
  if (!row) return;
  const sites = [...st.sites];
  const { idx, vehicle: _vehicle, ...clean } = row;
  void _vehicle;
  sites.splice(Math.min(idx ?? sites.length, sites.length), 0, clean);
  patchTab(tab, { sites, completed: st.completed.filter((c) => c.k !== k) } as never);
  void recalc(tab, { kind: "serviced", title: `Undid the collected mark on ${row.id.trim()}: back in the sites table`, toast: `${row.id.trim()} is back in the plan` });
}

// ---------------------------------------------------------------- scenarios

export function loadSingle(id: string, cause: Cause | null = null) {
  const next = singleStateFor(id, state.defaults);
  set({ single: next });
  void recalc("single", cause ?? { kind: "scenario", title: `Loaded scenario ${singleScenario(id).label}`, toast: `Loaded ${singleScenario(id).label}` });
}

export function loadFleet(id: string, cause: Cause | null = null) {
  const list = fleetScenarios(state.defaults);
  const sc = list.find((s) => s.id === id) ?? list[0];
  if (!sc) return;
  set({ fleet: fleetStateFor(sc, state.defaults) });
  void recalc("fleet", cause ?? { kind: "scenario", title: `Loaded scenario ${sc.label}`, toast: `Loaded ${sc.short}` });
}

export function loadCompare(id: string, cause: Cause | null = null) {
  const sc = compareScenario(id);
  let next: CompareState;
  if (sc.id === "from-single") {
    next = { scenario: sc.id, sites: state.single.sites.map((r) => siteRow(r as never)), limits: { ...state.single.limits } };
  } else {
    next = {
      scenario: sc.id,
      sites: (state.defaults?.sites ?? []).map(siteRow),
      limits: { capacity_kg: String(sc.limits![0]), time_limit_min: String(sc.limits![1]) },
    };
  }
  set({ compare: next });
  void recalc("compare", cause ?? { kind: "scenario", title: `Loaded scenario ${sc.label}`, toast: `Loaded ${sc.label}` });
}

export function applyBreakdown() {
  const st = state.fleet;
  const list = fleetScenarios(state.defaults);
  const sc = list.find((s) => s.id === st.scenario);
  const bd = sc?.shift.breakdown;
  if (!bd) return;
  const next = applyBreakdownTo(st, bd);
  const changes = next.vehicles
    .map((v, i) =>
      v.time_limit_min !== st.vehicles[i].time_limit_min
        ? `${v.id} time limit ${st.vehicles[i].time_limit_min} → ${v.time_limit_min} min`
        : v.capacity_kg !== st.vehicles[i].capacity_kg
          ? `${v.id} weight limit ${st.vehicles[i].capacity_kg} → ${v.capacity_kg} kg`
          : null,
    )
    .filter(Boolean);
  const done = (bd.completed || []).map((c) => `${c.vehicle} has collected ${typeof c.site === "string" ? c.site : c.site.id}`);
  set({ fleet: next });
  void recalc("fleet", { kind: "scenario", title: `Applied the breakdown: ${[...done, ...changes].join("; ")}`, toast: `Breakdown applied: ${[...done, ...changes].join("; ")}` });
}

export function runSingleStep(i: number) {
  const sc = singleScenario(state.single.scenario);
  const step = sc.steps?.[i];
  if (!step) return;
  const a = step.action;
  if (a.type === "collect") collect("single", a.id);
  else if (a.type === "limit") setLimit("single", a.key, a.value, true);
}

export async function resetAll() {
  const res = await api<Defaults>("/api/defaults");
  if (res.ok && res.data) set({ defaults: res.data });
  const cause = (title: string): Cause => ({ kind: "reset", title });
  loadSingle("start", cause("Reset to starting data"));
  loadFleet("case", cause("Reset to starting data"));
  loadCompare("cmp45", cause("Reset to starting data"));
  toast.success("Reset to starting data", { description: "Sites from data/sites.json, limits from data/limits.json." });
}

export const setTab = (tab: TabId) => set({ tab });

/** The inputs of every tab and the open tab, so presenter mode can step back. */
export interface InputsSnapshot {
  tab: TabId;
  single: SingleState;
  fleet: FleetState;
  compare: CompareState;
}

export function inputsSnapshot(): InputsSnapshot {
  return { tab: state.tab, single: state.single, fleet: state.fleet, compare: state.compare };
}

/** Put the inputs back and recalculate them through the API; one log line for the open tab. */
export function restoreInputs(snap: InputsSnapshot, title: string) {
  set({ tab: snap.tab, single: snap.single, fleet: snap.fleet, compare: snap.compare });
  for (const t of ["single", "fleet", "compare"] as const) {
    void recalc(t, t === snap.tab ? { kind: "scenario", title } : { kind: "scenario", silent: true });
  }
}
export const setDetailed = (detailed: boolean) => set({ detailed });
export const setHover = (hover: string | null) => {
  if (state.hover !== hover) set({ hover });
};

// ---------------------------------------------------------------- boot

let booted = false;
export async function boot() {
  if (booted) return;
  booted = true;
  const res = await api<Defaults>("/api/defaults");
  if (res.ok && res.data) state = { ...state, defaults: res.data };
  const restored = restore();
  listeners.forEach((fn) => fn());
  const silent: Cause = { kind: "scenario", silent: true };
  if (restored.has("single")) void recalc("single", silent);
  else loadSingle("start", silent);
  if (restored.has("fleet")) void recalc("fleet", silent);
  else loadFleet("case", silent);
  if (restored.has("compare")) void recalc("compare", silent);
  else loadCompare("cmp45", silent);
  if (res.offline) {
    for (const t of ["single", "fleet", "compare"] as const) setRt(t, { offline: true });
  }
}
