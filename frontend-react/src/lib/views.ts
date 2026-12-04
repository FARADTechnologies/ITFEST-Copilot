// View models: API responses reduced to what the screens show. No planning happens here.
import type {
  Deferred,
  Excess,
  FleetPlan,
  FleetResponse,
  Plan,
  PlanResponse,
  ReplanResponse,
  SiteOut,
  VehicleOut,
} from "./types";

export interface SingleView {
  mode: "plan" | "replan";
  limits: { kg: number; min: number };
  sitesIn: SiteOut[]; // sites still to plan (as the API returned them)
  completed: SiteOut[]; // collected, locked in the run
  completedIds: string[];
  planned: SiteOut[]; // new stops chosen by the planner
  runIds: string[]; // completed + planned
  urgent: number;
  urgentTotal: number;
  weight: number;
  time: number;
  remAfterDone: { kg: number; min: number };
  deferred: Deferred[];
  reason: string | null;
  blocked: boolean;
  excess: Excess[];
  baseline: Plan | null;
  comparison: PlanResponse["comparison"] | null;
  byId: Record<string, SiteOut>;
}

export function singleView(data: PlanResponse | ReplanResponse): SingleView {
  const sitesIn = data.input.sites;
  if ("replan" in data) {
    const r = data.replan;
    const np = r.new_plan;
    const completed = r.serviced_sites;
    const all = [...completed, ...sitesIn];
    return {
      mode: "replan",
      limits: { kg: Number(r.capacity_kg), min: Number(r.time_limit_min) },
      sitesIn,
      completed,
      completedIds: completed.map((s) => s.id),
      planned: np.selected_sites,
      runIds: r.full_run,
      urgent: r.urgent_count,
      urgentTotal: all.filter((s) => s.urgent).length,
      weight: Number(r.total_weight),
      time: Number(r.total_time),
      remAfterDone: { kg: Number(np.capacity_kg), min: Number(np.time_limit_min) },
      deferred: np.deferred,
      reason: r.reason || np.reason,
      blocked: r.blocked,
      excess: r.excess || [],
      baseline: null,
      comparison: null,
      byId: Object.fromEntries(all.map((s) => [s.id, s])),
    };
  }
  const p = data.plan;
  return {
    mode: "plan",
    limits: { kg: Number(p.capacity_kg), min: Number(p.time_limit_min) },
    sitesIn,
    completed: [],
    completedIds: [],
    planned: p.selected_sites,
    runIds: p.selected,
    urgent: p.urgent_count,
    urgentTotal: sitesIn.filter((s) => s.urgent).length,
    weight: Number(p.total_weight),
    time: Number(p.total_time),
    remAfterDone: { kg: Number(p.capacity_kg), min: Number(p.time_limit_min) },
    deferred: p.deferred,
    reason: p.reason,
    blocked: false,
    excess: [],
    baseline: data.baseline,
    comparison: data.comparison,
    byId: Object.fromEntries(sitesIn.map((s) => [s.id, s])),
  };
}

export interface FleetView {
  sitesIn: SiteOut[];
  completed: (SiteOut & { vehicle: string })[];
  byId: Record<string, SiteOut>;
  vehicles: VehicleOut[];
  joint: FleetPlan;
  sequential: FleetPlan;
  idOrder: FleetPlan;
  comparison: FleetResponse["comparison"];
  urgent: number;
  urgentTotal: number;
  weight: number;
  time: number;
}

export function fleetView(data: FleetResponse): FleetView {
  const sitesIn = data.input.sites;
  const completed = data.input.completed.map((c) => ({ ...c.site, vehicle: c.vehicle }));
  const byId: Record<string, SiteOut> = {};
  for (const s of [...sitesIn, ...completed]) byId[s.id] = s;
  const j = data.joint;
  return {
    sitesIn,
    completed,
    byId,
    vehicles: data.input.vehicles,
    joint: j,
    sequential: data.sequential,
    idOrder: data.id_order,
    comparison: data.comparison,
    urgent: j.urgent_count,
    urgentTotal: Object.values(byId).filter((s) => s.urgent).length,
    weight: Number(j.total_weight),
    time: Number(j.total_time),
  };
}

export interface CompareView {
  sitesIn: SiteOut[];
  limits: { kg: number; min: number };
  plan: Plan;
  baseline: Plan;
  comparison: PlanResponse["comparison"];
  byId: Record<string, SiteOut>;
}

export function compareView(data: PlanResponse): CompareView {
  return {
    sitesIn: data.input.sites,
    limits: { kg: Number(data.input.limits.capacity_kg), min: Number(data.input.limits.time_limit_min) },
    plan: data.plan,
    baseline: data.baseline,
    comparison: data.comparison,
    byId: Object.fromEntries(data.input.sites.map((s) => [s.id, s])),
  };
}

export const runOf = (plan: FleetPlan, vehicle: string) =>
  plan.runs.find((r) => r.vehicle === vehicle) ?? {
    vehicle,
    capacity_kg: 0,
    time_limit_min: 0,
    completed: [],
    planned: [],
    sites: [],
    load_kg: 0,
    time_min: 0,
    urgent_count: 0,
    remaining_capacity: 0,
    remaining_time: 0,
    excess: [],
    blocked: false,
  };

/** Short reason for a waiting site, from the API's structured fields (no recalculation). */
export function shortReason(d: Deferred, byId: Record<string, SiteOut>): string {
  const s = byId[d.id];
  const needs = s ? ` (needs ${s.load_kg} kg, ${s.round_trip_min} min)` : "";
  if (d.alone_exceeds.length) {
    const parts = d.alone_exceeds.map((e) => `${e.needed} > ${e.allowed} ${e.limit === "weight" ? "kg" : "min"}`).join(", ");
    return `${d.urgent ? "urgent, but " : ""}does not fit even on its own (${parts})`;
  }
  const lims = (d.blocking_limits.length ? d.blocking_limits : d.exceeds_if_added.map((e) => e.limit)) as string[];
  const full = lims.includes("weight") && lims.includes("time")
    ? "not enough room or time left"
    : lims.includes("weight")
      ? "not enough room left"
      : "not enough time left";
  return d.urgent ? `urgent, but ${full}${needs}` : `not urgent, ${full}${needs}`;
}
