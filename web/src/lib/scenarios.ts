// Scenario presets and the case guide's expected results. Expectations apply only while
// the inputs equal the scenario's (same sites, limits and collected sites).
import {
  CASE_SITES,
  findRow,
  sameList,
  siteRow,
  sitePayload,
  sitesMatchCase,
  toValue,
} from "./model";
import type { Defaults, FleetShift, LimitsText, RawSite, SiteRow, VehicleText } from "./types";
import type { CompareView, FleetView, SingleView } from "./views";
import { runOf } from "./views";

export interface SingleState {
  scenario: string;
  sites: SiteRow[];
  limits: LimitsText;
  completed: SiteRow[];
}
export interface FleetState {
  scenario: string;
  sites: SiteRow[];
  vehicles: VehicleText[];
  completed: SiteRow[];
}
export interface CompareState {
  scenario: string;
  sites: SiteRow[];
  limits: LimitsText;
}

export type StepAction =
  | { type: "collect"; id: string }
  | { type: "limit"; key: keyof LimitsText; value: string }
  | { type: "breakdown" };

export interface Step<S> {
  label: string;
  action: StepAction;
  done: (st: S) => boolean;
}

export interface Check<V> {
  source?: "Case guide expects" | "Built to show";
  text: string;
  pass: (v: V) => boolean;
}

interface SingleCheck extends Check<SingleView> {
  when: { kg: number; min: number; completed: string[] };
}

export interface SingleScenario {
  id: string;
  group: string;
  label: string;
  short: string;
  note: string;
  limits: [number, number] | null;
  steps?: Step<SingleState>[];
  checks: SingleCheck[];
}

const deferredOf = (v: SingleView, id: string) => v.deferred.find((d) => d.id === id);
const limitsOf = (items: { limit: string }[] | undefined) => (items || []).map((x) => x.limit).sort();

const J1_CHECK: SingleCheck = {
  when: { kg: 50, min: 35, completed: [] },
  text: "A+B: 2 urgent, 50 kg, 35 min; adding C exceeds both limits.",
  pass: (v) =>
    sameList(v.runIds, ["A", "B"]) && v.urgent === 2 && v.weight === 50 && v.time === 35 &&
    sameList(limitsOf(deferredOf(v, "C")?.exceeds_if_added), ["time", "weight"]),
};

export const SINGLE_SCENARIOS: SingleScenario[] = [
  {
    id: "start", group: "Starting data", label: "Starting data", short: "Start",
    note: "Sites from data/sites.json and limits from data/limits.json.",
    limits: null, checks: [J1_CHECK],
  },
  {
    id: "j1", group: "Judges’ control runs", label: "J1: 50 kg, 35 min", short: "J1",
    note: "Control run 1 from the case guide.", limits: [50, 35], checks: [J1_CHECK],
  },
  {
    id: "j2", group: "Judges’ control runs", label: "J2: 50 kg, 30 min", short: "J2",
    note: "Control run 2 from the case guide.", limits: [50, 30],
    checks: [{
      when: { kg: 50, min: 30, completed: [] },
      text: "A+D: 1 urgent, 40 kg, 25 min; A+C exceeds the weight limit.",
      pass: (v) =>
        sameList(v.runIds, ["A", "D"]) && v.urgent === 1 && v.weight === 40 && v.time === 25 &&
        sameList(deferredOf(v, "C")?.blocking_limits || [], ["weight"]) &&
        sameList(deferredOf(v, "C")?.blocking_check || [], ["A", "C"]),
    }],
  },
  {
    id: "j3", group: "Judges’ control runs", label: "J3: time limit 9 min", short: "J3",
    note: "Control run 3: no site fits in 9 minutes.", limits: [50, 9],
    checks: [{
      when: { kg: 50, min: 9, completed: [] },
      text: "No feasible trip: totals 0, the previous plan is cleared.",
      pass: (v) => v.runIds.length === 0 && v.weight === 0 && v.time === 0 && !!v.reason,
    }],
  },
  {
    id: "j4", group: "Judges’ control runs", label: "J4: replanning after A is collected", short: "J4",
    note: "Control run 4. Apply the steps in order, or make the same changes by hand.", limits: [50, 35],
    steps: [
      { label: "Mark A collected", action: { type: "collect", id: "A" }, done: (st) => findRow(st.completed, "A") >= 0 },
      { label: "Set the time limit to 30 min", action: { type: "limit", key: "time_limit_min", value: "30" }, done: (st) => toValue(st.limits.time_limit_min) === 30 },
      { label: "Set the weight limit to 25 kg", action: { type: "limit", key: "capacity_kg", value: "25" }, done: (st) => toValue(st.limits.capacity_kg) === 25 },
    ],
    checks: [
      {
        when: { kg: 50, min: 35, completed: [] },
        text: "Before replanning: A+B, 2 urgent, 50 kg, 35 min.",
        pass: (v) => sameList(v.runIds, ["A", "B"]) && v.weight === 50 && v.time === 35,
      },
      {
        when: { kg: 50, min: 35, completed: ["A"] },
        text: "A collected: its 30 kg and 15 min stay in the run; 20 kg and 20 min remain; run A+B, 50 kg, 35 min.",
        pass: (v) =>
          v.mode === "replan" && sameList(v.completedIds, ["A"]) && v.remAfterDone.kg === 20 &&
          v.remAfterDone.min === 20 && sameList(v.runIds, ["A", "B"]) && v.weight === 50 && v.time === 35,
      },
      {
        when: { kg: 50, min: 30, completed: ["A"] },
        text: "After A, 20 kg and 15 min remain; D fits; run A+D = 40 kg, 25 min.",
        pass: (v) =>
          v.mode === "replan" && v.remAfterDone.kg === 20 && v.remAfterDone.min === 15 &&
          sameList(v.runIds, ["A", "D"]) && v.weight === 40 && v.time === 25,
      },
      {
        when: { kg: 25, min: 30, completed: ["A"] },
        text: "The 30 kg already loaded exceeds the 25 kg capacity by 5 kg; no new sites.",
        pass: (v) => v.blocked && v.planned.length === 0 && v.excess.some((e) => e.limit === "weight" && Number(e.excess) === 5),
      },
    ],
  },
  {
    id: "cmp45", group: "Baseline comparison", label: "45 kg, 35 min: planner beats baseline", short: "45/35",
    note: "The baseline takes sites in ID order while both limits allow.", limits: [45, 35],
    checks: [{
      when: { kg: 45, min: 35, completed: [] },
      text: "Planner B+C (2 urgent); baseline A+D (1 urgent).",
      pass: (v) =>
        sameList(v.runIds, ["B", "C"]) && v.urgent === 2 && !!v.baseline &&
        sameList(v.baseline.selected, ["A", "D"]) && v.baseline.urgent_count === 1,
    }],
  },
  {
    id: "equal", group: "Baseline comparison", label: "50 kg, 35 min: equal to baseline", short: "Equal",
    note: "A shift where the simple baseline already finds the best run.", limits: [50, 35],
    checks: [{
      when: { kg: 50, min: 35, completed: [] },
      text: "Planner and baseline both take A+B (2 urgent, 50 kg, 35 min).",
      pass: (v) => sameList(v.runIds, ["A", "B"]) && !!v.comparison && v.comparison.equal === true,
    }],
  },
];

export function singleScenario(id: string) {
  return SINGLE_SCENARIOS.find((s) => s.id === id) ?? SINGLE_SCENARIOS[0];
}

export function singleStateFor(id: string, defaults: Defaults | null): SingleState {
  const sc = singleScenario(id);
  const lim = sc.limits ?? (defaults ? [defaults.limits.capacity_kg, defaults.limits.time_limit_min] : [50, 35]);
  return {
    scenario: sc.id,
    sites: (defaults?.sites ?? CASE_SITES).map(siteRow),
    limits: { capacity_kg: String(lim[0]), time_limit_min: String(lim[1]) },
    completed: [],
  };
}

export interface CheckResult<V> {
  check: Check<V> | null;
  why: string;
}

export function singleCheck(st: SingleState): CheckResult<SingleView> {
  const sc = singleScenario(st.scenario);
  if (!sitesMatchCase([...st.sites, ...st.completed]))
    return { check: null, why: "Sites differ from the case guide table, so no expected values apply." };
  const kg = toValue(st.limits.capacity_kg);
  const min = toValue(st.limits.time_limit_min);
  const done = st.completed.map((c) => c.id.trim()).sort();
  const check = sc.checks.find((c) => c.when.kg === kg && c.when.min === min && sameList(c.when.completed, done)) ?? null;
  return { check, why: check ? "" : "Inputs were changed after loading this scenario, so no expected values apply." };
}

// ---- two vehicles

export interface FleetScenario {
  id: string;
  group: string;
  label: string;
  short: string;
  note: string;
  shift: FleetShift;
  breakdown: boolean;
  steps?: Step<FleetState>[];
  checks: (Check<FleetView> & { sig: string })[];
}

export const FLEET_EXPECT: Record<string, Check<FleetView>> = {
  case: {
    source: "Case guide expects",
    text: "V1: A; V2: B+C; 3 urgent sites, 75 kg.",
    pass: (v) =>
      sameList(runOf(v.joint, "V1").sites, ["A"]) && sameList(runOf(v.joint, "V2").sites, ["B", "C"]) &&
      v.urgent === 3 && v.weight === 75,
  },
  "case:breakdown": {
    source: "Case guide expects",
    text: "V1 keeps A in its history; V2’s remainder is C+D (35 kg, 25 min); shift total 2 urgent sites, 65 kg.",
    pass: (v) => {
      const v1 = runOf(v.joint, "V1");
      const v2 = runOf(v.joint, "V2");
      return sameList(v1.completed, ["A"]) && sameList(v2.planned, ["C", "D"]) && Number(v2.load_kg) === 35 &&
        Number(v2.time_min) === 25 && v.urgent === 2 && v.weight === 65;
    },
  },
  "own-urgent": {
    source: "Built to show",
    text: "Sequential planning (V2 first) serves one urgent site fewer: it misses G.",
    pass: (v) => v.comparison.sequential_vs_joint.urgent === -1 && v.comparison.sequential_vs_joint.missed.includes("G"),
  },
  "own-weight": {
    source: "Built to show",
    text: "Sequential planning (V2 first) collects 10 kg less: it misses A.",
    pass: (v) => Number(v.comparison.sequential_vs_joint.weight) === -10 && v.comparison.sequential_vs_joint.missed.includes("A"),
  },
};

function shiftSites(shift: FleetShift, defaults: Defaults | null): RawSite[] {
  if (Array.isArray(shift.sites)) return shift.sites;
  return defaults?.sites ?? CASE_SITES;
}

export function applyBreakdownTo(st: FleetState, breakdown: NonNullable<FleetShift["breakdown"]>): FleetState {
  const next: FleetState = {
    ...st,
    sites: [...st.sites],
    completed: [...st.completed],
    vehicles: st.vehicles.map((v) => ({ ...v })),
  };
  for (const c of breakdown.completed || []) {
    const id = typeof c.site === "string" ? c.site : c.site.id;
    const i = findRow(next.sites, id);
    if (i < 0) continue;
    const [row] = next.sites.splice(i, 1);
    next.completed.push({ ...row, idx: i, vehicle: c.vehicle });
  }
  for (const ch of breakdown.limit_changes || []) {
    const v = next.vehicles.find((x) => x.id === ch.vehicle);
    if (!v) continue;
    if (ch.capacity_kg !== undefined && ch.capacity_kg !== null) v.capacity_kg = String(ch.capacity_kg);
    if (ch.time_limit_min !== undefined && ch.time_limit_min !== null) v.time_limit_min = String(ch.time_limit_min);
  }
  return next;
}

export function fleetStateFor(sc: FleetScenario, defaults: Defaults | null): FleetState {
  const sh = sc.shift;
  const st: FleetState = {
    scenario: sc.id,
    sites: shiftSites(sh, defaults).map(siteRow),
    vehicles: sh.vehicles.map((v) => ({ id: String(v.id), capacity_kg: String(v.capacity_kg), time_limit_min: String(v.time_limit_min) })),
    completed: [],
  };
  return sc.breakdown && sh.breakdown ? applyBreakdownTo(st, sh.breakdown) : st;
}

/** Inputs that decide the result, ignoring row order and typing details. */
export function fleetSig(st: FleetState): string {
  const all = [...st.sites, ...st.completed].map(sitePayload).map((p) => [p.id, p.fill_pct, p.load_kg, p.round_trip_min] as const);
  all.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return JSON.stringify({
    all,
    vehicles: st.vehicles.map((v) => [v.id.trim(), toValue(v.capacity_kg), toValue(v.time_limit_min)]),
    done: st.completed.map((c) => `${c.vehicle}:${c.id.trim()}`).sort(),
  });
}

const SHORT: Record<string, string> = {
  case: "Test shift",
  "case:breakdown": "Breakdown",
  "own-urgent": "Own: urgent",
  "own-weight": "Own: weight",
};

export function fleetScenarios(defaults: Defaults | null): FleetScenario[] {
  const shifts = defaults?.fleet?.shifts ?? [];
  const list: FleetScenario[] = [];
  for (const sh of shifts) {
    const group = sh.id === "case" ? "Case guide" : "Own examples";
    list.push({ id: sh.id, group, label: sh.title, short: SHORT[sh.id] ?? sh.id, note: sh.description, shift: sh, breakdown: false, checks: [] });
    if (sh.breakdown) {
      const id = `${sh.id}:breakdown`;
      list.push({
        id, group,
        label: `${sh.title.replace(/\s*\([^)]*\)\s*$/, "")}: after the breakdown`,
        short: SHORT[id] ?? id,
        note: `Breakdown: ${sh.breakdown.description}.`,
        shift: sh, breakdown: true, checks: [],
      });
    }
  }
  for (const sc of list) {
    const ids = sc.breakdown ? [sc.id] : [sc.id, `${sc.id}:breakdown`];
    sc.checks = ids
      .filter((id) => FLEET_EXPECT[id] && list.some((x) => x.id === id))
      .map((id) => ({ sig: fleetSig(fleetStateFor(list.find((x) => x.id === id)!, defaults)), ...FLEET_EXPECT[id] }));
    if (!sc.breakdown && sc.shift.breakdown) {
      const after = fleetSig(fleetStateFor({ ...sc, breakdown: true }, defaults));
      sc.steps = [{
        label: `Apply the breakdown: ${sc.shift.breakdown.description}`,
        action: { type: "breakdown" },
        done: (st) => fleetSig(st) === after,
      }];
    }
  }
  return list;
}

export function fleetCheck(st: FleetState, list: FleetScenario[]): CheckResult<FleetView> {
  const sc = list.find((s) => s.id === st.scenario);
  if (!sc) return { check: null, why: "" };
  const sig = fleetSig(st);
  const check = sc.checks.find((c) => c.sig === sig) ?? null;
  return { check, why: check ? "" : "Inputs were changed after loading this scenario, so no expected values apply." };
}

// ---- compare

interface CompareCheck extends Check<CompareView> {
  when: { kg: number; min: number };
}
export interface CompareScenario {
  id: string;
  group: string;
  label: string;
  note: string;
  limits: [number, number] | null;
  checks: CompareCheck[];
}

export const COMPARE_SCENARIOS: CompareScenario[] = [
  {
    id: "cmp45", group: "Case guide", label: "45 kg, 35 min: planner beats baseline",
    note: "The case guide’s comparison: the baseline fills up on A and misses two urgent sites.",
    limits: [45, 35],
    checks: [{
      when: { kg: 45, min: 35 },
      text: "Baseline A+D (1 urgent); planner B+C (2 urgent).",
      pass: (v) =>
        sameList(v.baseline.selected, ["A", "D"]) && v.baseline.urgent_count === 1 &&
        sameList(v.plan.selected, ["B", "C"]) && v.plan.urgent_count === 2,
    }],
  },
  {
    id: "equal", group: "Case guide", label: "50 kg, 35 min: both methods equal",
    note: "A shift where the simple rule already finds the best run.", limits: [50, 35],
    checks: [{
      when: { kg: 50, min: 35 },
      text: "Both take A+B: 2 urgent, 50 kg, 35 min.",
      pass: (v) => v.comparison.equal === true && sameList(v.plan.selected, ["A", "B"]),
    }],
  },
  {
    id: "from-single", group: "Your inputs", label: "Sites and limits from the One vehicle tab",
    note: "A copy of the One vehicle inputs, without collected sites. Edits here do not change that tab.",
    limits: null, checks: [],
  },
];

export function compareScenario(id: string) {
  return COMPARE_SCENARIOS.find((s) => s.id === id) ?? COMPARE_SCENARIOS[0];
}

export function compareCheck(st: CompareState): CheckResult<CompareView> {
  const sc = compareScenario(st.scenario);
  if (!sc.checks.length) return { check: null, why: "" };
  if (!sitesMatchCase(st.sites)) return { check: null, why: "Sites differ from the case guide table, so no expected values apply." };
  const kg = toValue(st.limits.capacity_kg);
  const min = toValue(st.limits.time_limit_min);
  const check = sc.checks.find((c) => c.when.kg === kg && c.when.min === min) ?? null;
  return { check, why: check ? "" : "Limits were changed after loading this scenario, so no expected values apply." };
}
