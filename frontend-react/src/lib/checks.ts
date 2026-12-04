// Case checks: the case guide's control runs, sent to the planner API and compared with
// the guide's expected values. The guide's checks use the guide's own table (CASE_SITES),
// not data/*.json, so a judge editing the data files does not change what is checked.
// The two own examples come from data/fleet.json; the experiment from experiment/shifts.
// Nothing is planned here: every number in "actual" comes from an API response.
import { useSyncExternalStore } from "react";
import S1 from "../../../experiment/shifts/S1.json";
import S2 from "../../../experiment/shifts/S2.json";
import S3 from "../../../experiment/shifts/S3.json";
import S4 from "../../../experiment/shifts/S4.json";
import { api } from "./api";
import { CASE_SITES, fmt, joinIds, sameList, UNIT } from "./model";
import { FLEET_EXPECT, SINGLE_SCENARIOS, type Check } from "./scenarios";
import type {
  Defaults,
  Excess,
  FleetPlan,
  FleetResponse,
  Plan,
  PlanResponse,
  RawSite,
  ReplanResponse,
} from "./types";
import { fleetView, runOf, singleView, type FleetView, type SingleView } from "./views";

// ---------------------------------------------------------------- types

export type CheckGroup = "One vehicle" | "Two vehicles" | "Experiment";
export const CHECK_GROUPS: CheckGroup[] = ["One vehicle", "Two vehicles", "Experiment"];

/** not-run: never finished yet; error: the API could not be reached or refused the input. */
export type CheckStatus = "not-run" | "pass" | "fail" | "error";

/** Which scenario the "Load" button opens, and in which tab. */
export interface CheckLoad {
  tab: "single" | "fleet";
  scenario: string;
}

export interface CheckRow {
  id: string;
  group: CheckGroup;
  name: string;
  request: string; // what is sent to the API, in words
  expected: string;
  actual: string; // from the API response (or the error text)
  detail: string[]; // extra lines for the detailed view
  pass: boolean;
  status: CheckStatus;
  running: boolean; // a run is in progress for this row
  offline: boolean; // the planner was not reachable
  load: CheckLoad | null;
  command?: string; // shown instead of a Load button
}

export interface ChecksState {
  rows: CheckRow[];
  running: boolean;
  at: string | null; // ISO time the last run finished
}

export interface ChecksSummary {
  passed: number;
  total: number;
  running: boolean;
}

// ---------------------------------------------------------------- API helpers

class CheckFailure extends Error {
  offline: boolean;
  constructor(message: string, offline = false) {
    super(message);
    this.offline = offline;
  }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await api<T>(path, body);
  if (res.offline) throw new CheckFailure("The planner is not reachable.", true);
  if (!res.ok || res.data === null) {
    const e = res.errors[0];
    throw new CheckFailure(e ? `The API refused the input: ${e.message}` : `The planner returned HTTP ${res.status}.`);
  }
  return res.data;
}

const limits = (kg: number, min: number) => ({ capacity_kg: kg, time_limit_min: min });
const caseRow = (id: string): RawSite => {
  const s = CASE_SITES.find((x) => x.id === id);
  if (!s) throw new Error(`Site ${id} is not in the case guide table.`);
  return s;
};
const caseWithout = (id: string) => CASE_SITES.filter((s) => s.id !== id);

const plan = (kg: number, min: number) => call<PlanResponse>("/api/plan", { sites: CASE_SITES, limits: limits(kg, min) });

interface VehicleIn {
  id: string;
  capacity_kg: number;
  time_limit_min: number;
}
interface CompletedIn {
  vehicle: string;
  site: RawSite;
}
const fleet = (sites: RawSite[], vehicles: VehicleIn[], completed: CompletedIn[] = []) =>
  call<FleetResponse>("/api/fleet/plan", { sites, vehicles, completed });

const CASE_VEHICLES: VehicleIn[] = [
  { id: "V1", capacity_kg: 30, time_limit_min: 20 },
  { id: "V2", capacity_kg: 45, time_limit_min: 35 },
];

// ---------------------------------------------------------------- text helpers

const signed = (x: number) => (x < 0 ? `−${fmt(-x)}` : x > 0 ? `+${fmt(x)}` : "0");

function planLine(p: Plan): string {
  if (!p.selected.length) return `No sites, ${fmt(p.total_weight)} kg, ${fmt(p.total_time)} min`;
  return `${joinIds(p.selected)}: ${p.urgent_count} urgent, ${fmt(p.total_weight)} kg, ${fmt(p.total_time)} min`;
}

function excessText(e: Excess, plus = false): string {
  const unit = UNIT[e.limit];
  return `${e.limit} ${fmt(e.needed)} > ${fmt(e.allowed)} ${unit}${plus ? ` (+${fmt(e.excess)} ${unit})` : ""}`;
}

const excessList = (items: Excess[], plus = false) => items.map((e) => excessText(e, plus)).join(" and ");

function fleetRuns(p: FleetPlan): string {
  return p.runs.map((r) => `${r.vehicle} ${joinIds(r.sites)}`).join(", ");
}

function runLimits(p: FleetPlan): string {
  return p.runs
    .map((r) => `${r.vehicle} ${fmt(r.load_kg)} of ${fmt(r.capacity_kg)} kg, ${fmt(r.time_min)} of ${fmt(r.time_limit_min)} min`)
    .join("; ");
}

// ---------------------------------------------------------------- expectations

interface Expect<V> {
  text: string;
  pass: (v: V) => boolean;
}

function missing<V>(what: string): Expect<V> {
  return { text: `No expected values found for ${what} in scenarios.ts.`, pass: () => false };
}

/** The same expectation the One vehicle tab shows for these inputs (scenarios.ts). */
function singleExpect(scenario: string, kg: number, min: number, completed: string[] = []): Expect<SingleView> {
  const sc = SINGLE_SCENARIOS.find((s) => s.id === scenario);
  const c = sc?.checks.find((x) => x.when.kg === kg && x.when.min === min && sameList(x.when.completed, completed));
  return c ?? missing<SingleView>(`${scenario} at ${kg} kg, ${min} min`);
}

function fleetExpect(id: string): Expect<FleetView> {
  const c: Check<FleetView> | undefined = FLEET_EXPECT[id];
  return c ?? missing<FleetView>(id);
}

// ---------------------------------------------------------------- the checks

interface Outcome {
  actual: string;
  pass: boolean;
  detail?: string[];
}

interface Context {
  defaults: () => Promise<Defaults>;
}

interface Spec {
  id: string;
  group: CheckGroup;
  name: string;
  request: string;
  expected: string;
  load: CheckLoad | null;
  command?: string;
  run: (ctx: Context) => Promise<Outcome>;
}

const E_J1 = singleExpect("j1", 50, 35);
const E_J2 = singleExpect("j2", 50, 30);
const E_J3 = singleExpect("j3", 50, 9);
const E_J4A = singleExpect("j4", 50, 30, ["A"]);
const E_J4B = singleExpect("j4", 25, 30, ["A"]);
const E_CMP = singleExpect("cmp45", 45, 35);
const E_EQ = singleExpect("equal", 50, 35);

function ownExample(id: string, name: string): Spec {
  const ex = fleetExpect(id);
  return {
    id,
    group: "Two vehicles",
    name,
    request: `POST /api/fleet/plan with shift “${id}” from data/fleet.json`,
    expected: ex.text,
    load: { tab: "fleet", scenario: id },
    run: async (ctx) => {
      const defaults = await ctx.defaults();
      const shift = defaults.fleet?.shifts?.find((s) => s.id === id);
      if (!shift) throw new CheckFailure(`Shift “${id}” is missing from data/fleet.json.`);
      // "sites.json" means the case table; the example's expectation is written for it.
      const sites = Array.isArray(shift.sites) ? shift.sites : CASE_SITES;
      const data = await fleet(sites, shift.vehicles);
      const d = data.comparison.sequential_vs_joint;
      const which = [
        d.missed.length ? `misses ${d.missed.join(", ")}` : "misses no site",
        d.extra.length ? `serves ${d.extra.join(", ")} instead` : "",
      ].filter(Boolean);
      return {
        actual: `Sequential vs joint: ${signed(d.urgent)} urgent, ${signed(Number(d.weight))} kg; ${which.join(", ")}`,
        pass: ex.pass(fleetView(data)),
        detail: [
          `Joint: ${fleetRuns(data.joint)} (${data.joint.urgent_count} urgent, ${fmt(data.joint.total_weight)} kg).`,
          `Sequential: ${fleetRuns(data.sequential)} (${data.sequential.urgent_count} urgent, ${fmt(data.sequential.total_weight)} kg).`,
        ],
      };
    },
  };
}

// ---- experiment (checkpoint 03): 4 shifts x 3 runs, modes A, B, C

interface ExpShift {
  id: string;
  title: string;
  vehicles: VehicleIn[];
  sites: RawSite[];
}

const SHIFTS: ExpShift[] = [S1, S2, S3, S4];
const V2_TIME_CUT = 5;
const RUN_IDS = ["R1", "R2", "R3"] as const;
const MODES = [
  { mode: "C", key: "joint", label: "joint (C)" },
  { mode: "A", key: "id_order", label: "ID order (A)" },
  { mode: "B", key: "sequential", label: "sequential (B)" },
] as const;
const EXPECTED_OPTIMAL: Record<(typeof MODES)[number]["mode"], number> = { C: 12, A: 7, B: 5 };
const EXP_RUNS = SHIFTS.length * RUN_IDS.length;

const optimalText = (count: (mode: (typeof MODES)[number]["mode"]) => number) => {
  const parts = MODES.map((m) => `${m.label} ${count(m.mode)} of ${EXP_RUNS}`);
  return `Optimal runs: ${parts.join(", ")}.`;
};

/** R1 original; R2 V2 time −5; R3 = R2's limits after the first trip of the R1 joint plan. */
async function runShift(sh: ExpShift): Promise<{ id: string; trip: CompletedIn; runs: FleetResponse[] }> {
  const cut = sh.vehicles.map((v, i) => (i === 1 ? { ...v, time_limit_min: v.time_limit_min - V2_TIME_CUT } : v));
  const [r1, r2] = await Promise.all([fleet(sh.sites, sh.vehicles), fleet(sh.sites, cut)]);
  // First completed trip: the first site, in ID order, of V1's run in the R1 joint plan,
  // or of V2's run if V1's run is empty (experiment/run_experiment.py, _first_trip).
  let trip: CompletedIn | null = null;
  for (const v of sh.vehicles) {
    const planned = [...runOf(r1.joint, v.id).planned].sort();
    const site = planned.length ? sh.sites.find((s) => s.id === planned[0]) : undefined;
    if (site) {
      trip = { vehicle: v.id, site };
      break;
    }
  }
  if (!trip) throw new CheckFailure(`${sh.id}: the joint plan serves no site, so R3 has no completed trip.`);
  const done = trip.site.id;
  const r3 = await fleet(sh.sites.filter((s) => s.id !== done), cut, [trip]);
  return { id: sh.id, trip, runs: [r1, r2, r3] };
}

const totals = (p: FleetPlan) => [p.urgent_count, Number(p.total_weight), Number(p.total_time)] as const;
const sameTotals = (a: FleetPlan, b: FleetPlan) => {
  const x = totals(a);
  const y = totals(b);
  return x[0] === y[0] && x[1] === y[1] && x[2] === y[2];
};

async function experiment(): Promise<Outcome> {
  const shifts = await Promise.all(SHIFTS.map(runShift));
  const counts = { C: 0, A: 0, B: 0 };
  const lost: Record<string, string[]> = { C: [], A: [], B: [] };
  for (const sh of shifts) {
    sh.runs.forEach((data, i) => {
      for (const m of MODES) {
        if (sameTotals(data[m.key], data.joint)) counts[m.mode] += 1;
        else lost[m.mode].push(`${sh.id} ${RUN_IDS[i]}`);
      }
    });
  }
  const pass = MODES.every((m) => counts[m.mode] === EXPECTED_OPTIMAL[m.mode]);
  const detail = [
    ...MODES.filter((m) => lost[m.mode].length).map((m) => `Not optimal, ${m.label}: ${lost[m.mode].join(", ")}.`),
    `R3 trips: ${shifts.map((s) => `${s.id} ${s.trip.vehicle} collected ${s.trip.site.id}`).join(", ")}.`,
    "Optimal means the same urgent sites, weight and total trip time as the joint plan; tests/test_experiment.py checks the joint plan against an independent brute force (experiment/reference.py).",
  ];
  return { actual: optimalText((m) => counts[m]), pass, detail };
}

const SPECS: Spec[] = [
  {
    id: "j1",
    group: "One vehicle",
    name: "J1: 50 kg, 35 min",
    request: "POST /api/plan, case sites A to D, limits 50 kg and 35 min",
    expected: E_J1.text,
    load: { tab: "single", scenario: "j1" },
    run: async () => {
      const data = await plan(50, 35);
      const c = data.plan.deferred.find((d) => d.id === "C");
      return {
        actual: `${planLine(data.plan)}; ${c ? `adding C: ${excessList(c.exceeds_if_added)}` : "C is not deferred"}`,
        pass: E_J1.pass(singleView(data)),
        detail: c?.explanation.slice(0, 1) ?? [],
      };
    },
  },
  {
    id: "j2",
    group: "One vehicle",
    name: "J2: 50 kg, 30 min",
    request: "POST /api/plan, case sites A to D, limits 50 kg and 30 min",
    expected: E_J2.text,
    load: { tab: "single", scenario: "j2" },
    run: async () => {
      const data = await plan(50, 30);
      const c = data.plan.deferred.find((d) => d.id === "C");
      const why = c
        ? `C blocked by ${c.blocking_limits.join(" and ") || "no limit"}, check ${joinIds(c.blocking_check)}: ${excessList(c.blocking_excess)}`
        : "C is not deferred";
      return { actual: `${planLine(data.plan)}; ${why}`, pass: E_J2.pass(singleView(data)), detail: c?.explanation ?? [] };
    },
  },
  {
    id: "j3",
    group: "One vehicle",
    name: "J3: time limit 9 min",
    request: "POST /api/plan, case sites A to D, limits 50 kg and 9 min",
    expected: E_J3.text,
    load: { tab: "single", scenario: "j3" },
    run: async () => {
      const data = await plan(50, 9);
      const reason = data.plan.reason;
      return {
        actual: `${planLine(data.plan)}; ${reason ? `reason: “${reason.split(":")[0]}”` : "no reason given"}`,
        pass: E_J3.pass(singleView(data)),
        detail: reason ? [reason] : [],
      };
    },
  },
  {
    id: "j4-time",
    group: "One vehicle",
    name: "J4: A collected, time limit 30 min",
    request: "POST /api/replan, sites B, C, D, A collected (30 kg, 15 min), limits 50 kg and 30 min",
    expected: E_J4A.text,
    load: { tab: "single", scenario: "j4" },
    run: async () => {
      const data = await call<ReplanResponse>("/api/replan", {
        sites: caseWithout("A"),
        limits: limits(50, 30),
        serviced: [caseRow("A")],
      });
      const r = data.replan;
      const np = r.new_plan;
      return {
        actual:
          `After A, ${fmt(np.capacity_kg)} kg and ${fmt(np.time_limit_min)} min remain; ` +
          `run ${joinIds(r.full_run)}, ${fmt(r.total_weight)} kg, ${fmt(r.total_time)} min`,
        pass: E_J4A.pass(singleView(data)),
        detail: [`Already used by A: ${fmt(r.spent_weight)} kg, ${fmt(r.spent_time)} min. New stops: ${joinIds(np.selected)}.`],
      };
    },
  },
  {
    id: "j4-weight",
    group: "One vehicle",
    name: "J4: weight limit cut to 25 kg",
    request: "POST /api/replan, sites B, C, D, A collected (30 kg, 15 min), limits 25 kg and 30 min",
    expected: E_J4B.text,
    load: { tab: "single", scenario: "j4" },
    run: async () => {
      const data = await call<ReplanResponse>("/api/replan", {
        sites: caseWithout("A"),
        limits: limits(25, 30),
        serviced: [caseRow("A")],
      });
      const r = data.replan;
      const head = r.blocked ? `Blocked: ${excessList(r.excess, true) || "no excess reported"}` : "Not blocked";
      return {
        actual: `${head}; new sites: ${r.new_plan.selected.length ? joinIds(r.new_plan.selected) : "none"}`,
        pass: E_J4B.pass(singleView(data)),
        detail: r.reason ? [r.reason] : [],
      };
    },
  },
  {
    id: "cmp45",
    group: "One vehicle",
    name: "Baseline comparison: 45 kg, 35 min",
    request: "POST /api/plan, case sites A to D, limits 45 kg and 35 min",
    expected: E_CMP.text,
    load: { tab: "single", scenario: "cmp45" },
    run: async () => {
      const data = await plan(45, 35);
      const p = data.plan;
      const b = data.baseline;
      return {
        actual: `Planner ${joinIds(p.selected)} (${p.urgent_count} urgent); baseline ${joinIds(b.selected)} (${b.urgent_count} urgent)`,
        pass: E_CMP.pass(singleView(data)),
        detail: [data.comparison.summary],
      };
    },
  },
  {
    id: "equal",
    group: "One vehicle",
    name: "Equal shift: 50 kg, 35 min",
    request: "POST /api/plan, case sites A to D, limits 50 kg and 35 min",
    expected: E_EQ.text,
    load: { tab: "single", scenario: "equal" },
    run: async () => {
      const data = await plan(50, 35);
      const p = data.plan;
      const b = data.baseline;
      return {
        actual: `Planner ${joinIds(p.selected)}, baseline ${joinIds(b.selected)}; the API reports them ${data.comparison.equal ? "equal" : "different"}`,
        pass: E_EQ.pass(singleView(data)) && data.comparison.equal === true && sameList(b.selected, ["A", "B"]),
        detail: [data.comparison.summary],
      };
    },
  },
  {
    id: "fleet-case",
    group: "Two vehicles",
    name: "Test shift: V1 30 kg, 20 min; V2 45 kg, 35 min",
    request: "POST /api/fleet/plan, case sites A to D, V1 30 kg and 20 min, V2 45 kg and 35 min",
    expected: fleetExpect("case").text,
    load: { tab: "fleet", scenario: "case" },
    run: async () => {
      const data = await fleet(CASE_SITES, CASE_VEHICLES);
      const j = data.joint;
      const v1 = runOf(j, "V1");
      const v2 = runOf(j, "V2");
      return {
        actual: `V1: ${joinIds(v1.sites)}; V2: ${joinIds(v2.sites)}; ${j.urgent_count} urgent sites, ${fmt(j.total_weight)} kg`,
        pass: fleetExpect("case").pass(fleetView(data)),
        detail: [`${runLimits(j)}.`],
      };
    },
  },
  {
    id: "fleet-breakdown",
    group: "Two vehicles",
    name: "Breakdown: V1 collected A, V2 time 25 min",
    request: "POST /api/fleet/plan, sites B, C, D, V1 has collected A, V1 30 kg and 20 min, V2 45 kg and 25 min",
    expected: fleetExpect("case:breakdown").text,
    load: { tab: "fleet", scenario: "case:breakdown" },
    run: async () => {
      const vehicles = CASE_VEHICLES.map((v) => (v.id === "V2" ? { ...v, time_limit_min: 25 } : v));
      const data = await fleet(caseWithout("A"), vehicles, [{ vehicle: "V1", site: caseRow("A") }]);
      const j = data.joint;
      const v1 = runOf(j, "V1");
      const v2 = runOf(j, "V2");
      const v1Text = `V1 keeps ${joinIds(v1.completed)}${v1.planned.length ? ` and adds ${joinIds(v1.planned)}` : ""}`;
      return {
        actual:
          `${v1Text}; V2: ${joinIds(v2.planned)} (${fmt(v2.load_kg)} kg, ${fmt(v2.time_min)} min); ` +
          `total ${j.urgent_count} urgent, ${fmt(j.total_weight)} kg`,
        pass: fleetExpect("case:breakdown").pass(fleetView(data)),
        detail: [`${runLimits(j)}.`],
      };
    },
  },
  ownExample("own-urgent", "Own example: sequential planning loses an urgent site"),
  ownExample("own-weight", "Own example: sequential planning collects less weight"),
  {
    id: "experiment",
    group: "Experiment",
    name: "Comparative experiment: 4 shifts, 3 runs each",
    request: "POST /api/fleet/plan for shifts S1 to S4 (experiment/shifts): R1 original limits, R2 V2 time −5 min, R3 the R2 limits after the first trip of the R1 joint plan",
    expected: optimalText((m) => EXPECTED_OPTIMAL[m]),
    load: null,
    command: "python -m experiment.run_experiment",
    run: () => experiment(),
  },
];

// ---------------------------------------------------------------- store

const freshRow = (s: Spec): CheckRow => ({
  id: s.id,
  group: s.group,
  name: s.name,
  request: s.request,
  expected: s.expected,
  actual: "",
  detail: [],
  pass: false,
  status: "not-run",
  running: false,
  offline: false,
  load: s.load,
  command: s.command,
});

let state: ChecksState = { rows: SPECS.map(freshRow), running: false, at: null };
let summary: ChecksSummary = summarize(state, null);

function summarize(s: ChecksState, prev: ChecksSummary | null): ChecksSummary {
  const passed = s.rows.filter((r) => r.pass).length;
  const total = s.rows.length;
  if (prev && prev.passed === passed && prev.total === total && prev.running === s.running) return prev;
  return { passed, total, running: s.running };
}

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

function set(next: ChecksState) {
  state = next;
  summary = summarize(next, summary);
  listeners.forEach((fn) => fn());
}

function patchRow(id: string, patch: Partial<CheckRow>) {
  set({ ...state, rows: state.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
}

export const getChecks = () => state;

/** Rows, running flag and time of the last run (a stable reference between changes). */
export function useChecks(): ChecksState {
  return useSyncExternalStore(subscribe, () => state);
}

/** Passed / total for the nav badge; recomputed only when results change. */
export function useChecksSummary(): ChecksSummary {
  return useSyncExternalStore(subscribe, () => summary);
}

let inflight: Promise<void> | null = null;

/** Runs every check against the API. A second call while running returns the same run. */
export function runChecks(): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    set({ ...state, running: true, rows: state.rows.map((r) => ({ ...r, running: true })) });
    let defaults: Promise<Defaults> | null = null;
    const ctx: Context = { defaults: () => (defaults ??= call<Defaults>("/api/defaults")) };
    await Promise.all(
      SPECS.map(async (spec) => {
        let patch: Partial<CheckRow>;
        try {
          const out = await spec.run(ctx);
          patch = { actual: out.actual, pass: out.pass, status: out.pass ? "pass" : "fail", detail: out.detail ?? [], offline: false };
        } catch (err) {
          const offline = err instanceof CheckFailure && err.offline;
          const message = err instanceof Error ? err.message : String(err);
          patch = { actual: message, pass: false, status: "error", detail: [], offline };
        }
        patchRow(spec.id, { ...patch, running: false });
      }),
    );
    set({ ...state, running: false, at: new Date().toISOString() });
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}
