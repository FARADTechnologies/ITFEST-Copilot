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
import { t } from "@/i18n";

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

const plus = (ids: readonly string[]) => (ids.length ? ids.join("+") : "—");
const unitOf = (e: Excess) => t(e.limit === "weight" ? "u.kg" : "u.min");
const limOf = (e: Excess) => t(e.limit === "weight" ? "lim.weight" : "lim.time");
const WAIT = (): Caption => ({ title: t("pres.wait.t"), text: t("pres.wait.x") });
const signedN = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : "±0");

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
      title: t("pres.s1.t"),
      text: t("pres.s1.x", { kg: s.single.limits.capacity_kg, min: s.single.limits.time_limit_min }),
    }),
  },
  {
    targets: ["numbers"],
    caption: (s) => {
      const v = single(s);
      if (!v) return WAIT();
      return {
        title: t("pres.s2.t"),
        text: t("pres.s2.x", { u: v.urgent, ut: v.urgentTotal, w: fmt(v.weight), lkg: fmt(v.limits.kg), tm: fmt(v.time), lmin: fmt(v.limits.min) }),
      };
    },
  },
  {
    targets: ["map"],
    caption: () => ({ title: t("pres.s3.t"), text: t("pres.s3.x") }),
  },
  {
    targets: ["wait-C", "why-popover"],
    why: "C",
    caption: (s) => {
      const v = single(s);
      const d = v?.deferred.find((x) => x.id === "C");
      if (!v) return WAIT();
      if (!d) return { title: t("pres.s4.t"), text: t("pres.s4.in") };
      const over = d.exceeds_if_added.map((e) => `${limOf(e)} ${fmt(e.needed)} > ${fmt(e.allowed)} ${unitOf(e)}`).join(` ${t("and")} `);
      return { title: t("pres.s4.t"), text: t("pres.s4.x", { plan: plus(v.runIds), over }) };
    },
  },
  {
    run: () => setLimit("single", "time_limit_min", "30", true),
    targets: ["limits", "headline"],
    caption: (s) => {
      const v = single(s);
      if (!v) return WAIT();
      return {
        title: t("pres.s5.t"),
        text: t("pres.s5.x", { lmin: fmt(v.limits.min), plan: plus(v.runIds), u: v.urgent, w: fmt(v.weight), tm: fmt(v.time) }),
      };
    },
  },
  {
    run: () => collect("single", "A"),
    targets: ["progress", "headline"],
    caption: (s) => {
      const v = single(s);
      const a = v?.completed.find((x) => x.id === "A");
      if (!v) return WAIT();
      if (!a) return { title: t("pres.s6.t"), text: t("pres.s6.no") };
      return {
        title: t("pres.s6.t"),
        text: t("pres.s6.x", { kg: fmt(a.load_kg), min: fmt(a.round_trip_min), rkg: fmt(v.remAfterDone.kg), rmin: fmt(v.remAfterDone.min) }),
      };
    },
  },
  {
    run: () => setLimit("single", "capacity_kg", "25", true),
    targets: ["limits", "headline", "progress"],
    caption: (s) => {
      const v = single(s);
      if (!v) return WAIT();
      if (!v.blocked) return { title: t("pres.s7.t"), text: t("pres.s7.alt", { plan: plus(v.runIds), w: fmt(v.weight), lkg: fmt(v.limits.kg) }) };
      const ex = v.excess
        .map((e) => `${limOf(e)} ${fmt(e.needed)} > ${fmt(e.allowed)} ${unitOf(e)} (+${fmt(e.excess)} ${unitOf(e)})`)
        .join(` ${t("and")} `);
      return { title: t("pres.s7.t"), text: t("pres.s7.x", { ex: ex.charAt(0).toUpperCase() + ex.slice(1) }) };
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
      if (!v) return WAIT();
      return { title: t("pres.s8.t"), text: t("pres.s8.x", { runs: runsText(s), u: v.urgent, w: fmt(v.weight) }) };
    },
  },
  {
    run: () => applyBreakdown(),
    targets: ["vehicles", "headline", "progress"],
    caption: (s) => {
      const v = fleet(s);
      if (!v) return WAIT();
      return { title: t("pres.s9.t"), text: t("pres.s9.x", { runs: runsText(s), u: v.urgent, w: fmt(v.weight) }) };
    },
  },
  {
    run: () => loadFleet("own-urgent"),
    targets: ["#joint-vs-sequential"],
    expand: "joint-vs-sequential",
    caption: (s) => {
      const v = fleet(s);
      if (!v) return WAIT();
      const d = v.comparison.sequential_vs_joint;
      const text = t("pres.s10.x", { du: signedN(Number(d.urgent)), dw: signedN(Number(d.weight)) }) +
        (d.missed.length ? t("pres.s10.m", { ids: d.missed.join(", ") }) : "");
      return { title: t("pres.s10.t"), text };
    },
  },
  {
    run: () => {
      setTab("checks");
      void runChecks();
    },
    targets: ["checks-summary"],
    caption: (_s, c) => ({
      title: t("pres.s11.t"),
      text: c.running || !c.total ? t("pres.s11.run") : t("pres.s11.x", { p: c.passed, n: c.total }),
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
