// Presenter mode: a guided tour of the main scenario for the pitch and the backup video.
// Every step performs the real action through the normal store functions, so each result
// comes from the planner API exactly as if the presenter had clicked it; the captions read
// the live results. Nothing here plans or stores a result of its own.
import { useSyncExternalStore } from "react";
import { runChecks, type ChecksSummary } from "./checks";
import { fmt } from "./model";
import {
  applyBreakdown,
  collect,
  getState,
  inputsSnapshot,
  loadFleet,
  loadSingle,
  restoreInputs,
  setDetailed,
  setLimit,
  setQuiet,
  setTab,
  type AppState,
  type InputsSnapshot,
} from "./store";
import type { Excess } from "./types";

export interface Caption {
  title: string;
  text: string;
}

export interface Step {
  run?: () => void;
  /** data-tour names (or "#id" selectors) to spotlight; together they are scrolled into view. */
  targets: string[];
  /** Keep the "Why?" of this site open during the step. */
  why?: string;
  /** Keep this Details section (its id) open during the step. */
  expand?: string;
  caption: (s: AppState, checks: ChecksSummary) => Caption;
}

const plus = (ids: readonly string[]) => (ids.length ? ids.join("+") : "nothing");
const unit = (e: Excess) => (e.limit === "weight" ? "kg" : "min");
const WAIT = { title: "Calculating…", text: "The planner API is recalculating this step." };

function single(s: AppState) {
  const rt = s.rt.single;
  return rt.busy || !rt.last ? null : rt.last.view;
}

function fleet(s: AppState) {
  const rt = s.rt.fleet;
  return rt.busy || !rt.last ? null : rt.last.view;
}

function runsText(s: AppState): string {
  const v = fleet(s);
  return v ? v.joint.runs.map((r) => `${r.vehicle} ${plus(r.sites)}`).join(", ") : "";
}

export const STEPS: Step[] = [
  {
    run: () => {
      setTab("single");
      loadSingle("j1");
    },
    targets: ["headline"],
    caption: (s) => ({
      title: "Judges' run 1: where should the truck go?",
      text: `The case guide's four sites with ${s.single.limits.capacity_kg} kg and ${s.single.limits.time_limit_min} min. The answer comes first, as one sentence.`,
    }),
  },
  {
    targets: ["numbers"],
    caption: (s) => {
      const v = single(s);
      if (!v) return WAIT;
      return {
        title: "Does it fit?",
        text: `${v.urgent} of ${v.urgentTotal} urgent sites, ${fmt(v.weight)} of ${fmt(v.limits.kg)} kg, ${fmt(v.time)} of ${fmt(v.limits.min)} min. Each bar is split per site.`,
      };
    },
  },
  {
    targets: ["map"],
    caption: () => ({
      title: "The depot map",
      text: "Line length = round trip from the depot, circle size = load, red ring = urgent. Schematic, not geography.",
    }),
  },
  {
    targets: ["wait-C", "why-popover"],
    why: "C",
    caption: (s) => {
      const v = single(s);
      const d = v?.deferred.find((x) => x.id === "C");
      if (!v) return WAIT;
      if (!d) return { title: "Why does C wait?", text: "C is in the plan on these inputs." };
      const over = d.exceeds_if_added.map((e) => `${e.limit} ${fmt(e.needed)} > ${fmt(e.allowed)} ${unit(e)}`).join(" and ");
      return {
        title: "Why does C wait?",
        text: over ? `Adding C to ${plus(v.runIds)} would exceed ${over}. The planner names the limit, not just "full".` : "Open Why? to see the planner's explanation.",
      };
    },
  },
  {
    run: () => setLimit("single", "time_limit_min", "30", true),
    targets: ["limits", "headline"],
    caption: (s) => {
      const v = single(s);
      if (!v) return WAIT;
      return {
        title: "Change one limit live",
        text: `Time limit ${fmt(v.limits.min)} min. New plan ${plus(v.runIds)}: ${v.urgent} urgent, ${fmt(v.weight)} kg, ${fmt(v.time)} min.`,
      };
    },
  },
  {
    run: () => collect("single", "A"),
    targets: ["progress", "headline"],
    caption: (s) => {
      const v = single(s);
      const a = v?.completed.find((x) => x.id === "A");
      if (!v) return WAIT;
      if (!a) return { title: "Mark A collected", text: "A is not in the run on these inputs." };
      return {
        title: "The truck has collected A",
        text: `A's ${fmt(a.load_kg)} kg and ${fmt(a.round_trip_min)} min stay in the run; the rest is re-planned within ${fmt(v.remAfterDone.kg)} kg and ${fmt(v.remAfterDone.min)} min.`,
      };
    },
  },
  {
    run: () => setLimit("single", "capacity_kg", "25", true),
    targets: ["limits", "headline", "progress"],
    caption: (s) => {
      const v = single(s);
      if (!v) return WAIT;
      if (!v.blocked) return { title: "A lower weight limit", text: `Plan ${plus(v.runIds)}: ${fmt(v.weight)} kg of ${fmt(v.limits.kg)} kg.` };
      const ex = v.excess.map((e) => `${e.limit} ${fmt(e.needed)} > ${fmt(e.allowed)} ${unit(e)} (+${fmt(e.excess)} ${unit(e)})`).join(" and ");
      return { title: "A limit below what is already on board", text: `${ex.charAt(0).toUpperCase()}${ex.slice(1)}: the excess is shown and new trips are blocked.` };
    },
  },
  {
    run: () => {
      setTab("fleet");
      loadFleet("case");
    },
    targets: ["headline", "numbers"],
    caption: (s) => {
      const v = fleet(s);
      if (!v) return WAIT;
      return {
        title: "Two vehicles, one joint plan",
        text: `${runsText(s)}: ${v.urgent} urgent sites, ${fmt(v.weight)} kg. Each site goes to exactly one vehicle.`,
      };
    },
  },
  {
    run: () => applyBreakdown(),
    targets: ["vehicles", "headline", "progress"],
    caption: (s) => {
      const v = fleet(s);
      if (!v) return WAIT;
      const bd = s.defaults?.fleet.shifts.find((x) => x.id === "case")?.breakdown;
      return {
        title: "A breakdown during the shift",
        text: `${bd ? `${bd.description}. ` : ""}Re-planned: ${runsText(s)}; shift total ${v.urgent} urgent, ${fmt(v.weight)} kg.`,
      };
    },
  },
  {
    run: () => loadFleet("own-urgent"),
    targets: ["#joint-vs-sequential"],
    expand: "joint-vs-sequential",
    caption: (s) => {
      const v = fleet(s);
      if (!v) return WAIT;
      const d = v.comparison.sequential_vs_joint;
      const urgent = d.urgent ? `${Math.abs(d.urgent)} urgent site${Math.abs(d.urgent) === 1 ? "" : "s"} ${d.urgent < 0 ? "fewer" : "more"}` : "the same urgent sites";
      const weight = d.weight ? `${fmt(Math.abs(d.weight))} kg ${d.weight < 0 ? "less" : "more"}` : "the same weight";
      return {
        title: "Planning one vehicle after the other",
        text: `Our own example: V2 first, then V1 gives ${urgent} and ${weight}${d.missed.length ? `; it never collects ${d.missed.join(", ")}` : ""}.`,
      };
    },
  },
  {
    run: () => {
      setTab("checks");
      void runChecks();
    },
    targets: ["checks-summary"],
    caption: (_s, c) => ({
      title: "Case checks",
      text: c.running || !c.total
        ? "Sending every expected result of the case guide to the planner API…"
        : `${c.passed} of ${c.total} expected results of the case guide match, rechecked live through the API.`,
    }),
  },
];

// ---------------------------------------------------------------- state

interface PresenterState {
  active: boolean;
  index: number;
  why: string | null;
  expand: string | null;
}

let ps: PresenterState = { active: false, index: 0, why: null, expand: null };
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

function setP(patch: Partial<PresenterState>) {
  ps = { ...ps, ...patch };
  listeners.forEach((fn) => fn());
}

export const tourActive = () => ps.active;

export function usePresenter<T>(select: (p: PresenterState) => T): T {
  return useSyncExternalStore(subscribe, () => select(ps));
}

const before: InputsSnapshot[] = []; // inputs as they were before step i ran
let detailedBefore = false;

function show(i: number) {
  const st = STEPS[i];
  setP({ index: i, why: st.why ?? null, expand: st.expand ?? null });
}

function forward(i: number) {
  before[i] = inputsSnapshot();
  STEPS[i].run?.();
  show(i);
}

export function startTour() {
  if (ps.active) return;
  detailedBefore = getState().detailed;
  setQuiet(true);
  setDetailed(false); // the simple view is what the tour explains
  before.length = 0;
  (document.activeElement as HTMLElement | null)?.blur?.();
  setP({ active: true });
  forward(0);
}

export function nextStep() {
  if (!ps.active) return;
  if (ps.index >= STEPS.length - 1) return exitTour();
  forward(ps.index + 1);
}

export function prevStep() {
  if (!ps.active || ps.index === 0) return;
  const i = ps.index;
  restoreInputs(before[i], `Presenter mode: back to step ${i} of ${STEPS.length}`);
  show(i - 1);
}

export function exitTour() {
  if (!ps.active) return;
  setQuiet(false);
  setDetailed(detailedBefore);
  setP({ active: false, why: null, expand: null });
}

/** The presenter (or a click outside) closed a pinned "Why?". */
export const unpinWhy = () => setP({ why: null });
