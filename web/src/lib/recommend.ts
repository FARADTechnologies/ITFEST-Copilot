// Which vehicle suits a container? Advice for the dispatcher, never a plan change: planner
// vehicles are checked against what their current run leaves free (weight and time limits from
// the planner's answer), every vehicle against its energy (sample values) and the road distance
// from its home depot. Extra vehicles have no planner limits: a free (idle) one is offered as a
// simulation. Pure function: returns reason codes; the interface words them in 4 languages.
import type { SimRuns, SimVehicle } from "@/map/simRuns";

export type Reason =
  | { code: "serving"; done: boolean } // already in this vehicle's run
  | { code: "fits"; kgLeft: number; minLeft: number }
  | { code: "kgShort"; kg: number } // over the weight limit by kg
  | { code: "minShort"; min: number } // over the time limit by min
  | { code: "excess" } // its limits are already below what it used
  | { code: "energyOk"; after: number } // % left after also driving this stop
  | { code: "energyLow"; after: number }
  | { code: "freeExtra" } // idle extra vehicle (simulation)
  | { code: "busyExtra"; stops: number } // extra vehicle already on a hand-made route
  | { code: "noRoad" }; // no road route from its depot

export interface Recommendation {
  vehicle: string;
  colour: string;
  kind: SimVehicle["kind"];
  depotName: string;
  km: number | null; // road round trip from its home depot
  suitable: boolean;
  serving: boolean;
  reasons: Reason[];
  score: number; // higher is better (for sorting only)
}

export function recommend(siteId: string, sim: SimRuns): Recommendation[] {
  const node = sim.nodeById.get(siteId);
  if (!node) return [];
  const out: Recommendation[] = [];
  for (const v of sim.vehicles) {
    const reasons: Reason[] = [];
    const route = sim.routeFor(v.name, siteId);
    const km = route ? route.roundTripM / 1000 : null;
    const doneHere = v.run.done.some((s) => s.id === siteId);
    const planned = v.run.stops.some((s) => s.id === siteId);
    const serving = doneHere || planned;
    let suitable = true;
    if (serving) reasons.push({ code: "serving", done: doneHere });
    if (v.kind === "plan" && v.limits && !serving) {
      // what its run uses after dispatcher assignments (planner run ± assigned / removed stops)
      const sum = (ids: string[], f: (n: { load: number; trip: number }) => number) => ids.reduce((a, id) => a + (sim.nodeById.get(id) ? f(sim.nodeById.get(id)!) : 0), 0);
      const load = v.limits.load + sum(v.assigned, (n) => n.load) - sum(v.removed, (n) => n.load);
      const time = v.limits.time + sum(v.assigned, (n) => n.trip) - sum(v.removed, (n) => n.trip);
      const kgLeft = v.limits.capacity - load;
      const minLeft = v.limits.timeLimit - time;
      if (v.limits.excess) {
        reasons.push({ code: "excess" });
        suitable = false;
      } else if (node.load <= kgLeft + 1e-9 && node.trip <= minLeft + 1e-9) {
        reasons.push({ code: "fits", kgLeft, minLeft });
      } else {
        if (node.load > kgLeft + 1e-9) reasons.push({ code: "kgShort", kg: node.load - kgLeft });
        if (node.trip > minLeft + 1e-9) reasons.push({ code: "minShort", min: node.trip - minLeft });
        suitable = false;
      }
    }
    if (v.kind === "extra" && !serving) reasons.push(v.idle ? { code: "freeExtra" } : { code: "busyExtra", stops: v.run.stops.length });
    // energy: what is left after the run, minus this stop's round trip (when not already in it)
    const e = v.energy;
    const need = !serving && km !== null ? (km * e.type.per100) / 100 : 0;
    const after = Math.max(0, ((e.end / 100) * e.type.capacity - need) / e.type.capacity) * 100;
    if (km === null && !serving) reasons.push({ code: "noRoad" });
    if ((e.end / 100) * e.type.capacity - need >= 0) reasons.push({ code: "energyOk", after });
    else {
      reasons.push({ code: "energyLow", after });
      suitable = false;
    }
    const score = (serving ? 1000 : 0) + (suitable ? 100 : 0) + (v.kind === "extra" && v.idle ? 10 : 0) - (km ?? 50) + after / 100;
    out.push({ vehicle: v.name, colour: v.colour, kind: v.kind, depotName: v.depot?.name ?? "", km, suitable, serving, reasons, score });
  }
  return out.sort((a, b) => b.score - a.score || (a.vehicle < b.vehicle ? -1 : 1));
}

/** The vehicle to suggest: the best suitable one that is not already serving the site. */
export const bestFor = (recs: Recommendation[]) => recs.find((r) => r.suitable && !r.serving) ?? null;
