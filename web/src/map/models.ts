// MapModel builders: planner API view models → what the map slot draws. No planning here.
import type { SiteOut } from "@/lib/types";
import { runOf, type CompareView, type FleetView, type SingleView } from "@/lib/views";
import type { MapModel, MapNode, NodeState } from "./types";

const node = (s: SiteOut, state: NodeState, extra: Partial<MapNode> = {}): MapNode => ({
  id: s.id,
  name: s.name || s.id,
  material: s.material || "",
  fill: Number(s.fill_pct),
  load: Number(s.load_kg),
  trip: Number(s.round_trip_min),
  urgent: !!s.urgent,
  state,
  ...(typeof s.lat === "number" && typeof s.lng === "number" ? { lat: s.lat, lng: s.lng } : {}),
  ...extra,
});

export function singleMap(v: SingleView): MapModel {
  const order = (id: string) => v.runIds.indexOf(id) + 1;
  const planned = new Set(v.planned.map((s) => s.id));
  return {
    timeLimit: v.limits.min,
    nodes: [
      ...v.completed.map((s) => node(s, "done", { order: order(s.id), vehicle: "Truck" })),
      ...v.sitesIn.map((s) => (planned.has(s.id) ? node(s, "v1", { order: order(s.id), vehicle: "Truck" }) : node(s, "wait"))),
    ],
    routes: [{ vehicle: "Truck", tone: "v1", done: v.completedIds, planned: v.planned.map((s) => s.id) }],
    vehicles: [{ vehicle: "Truck", tone: "v1", capacity: v.limits.kg, timeLimit: v.limits.min, load: v.weight, time: v.time, excess: v.excess.length > 0 || v.blocked }],
  };
}

/** broken: vehicles whose limits the scenario's breakdown has cut (the page knows the scenario). */
export function fleetMap(v: FleetView, broken: string[] = []): MapModel {
  const nodes: MapNode[] = [];
  const seen = new Set<string>();
  v.joint.runs.forEach((r, i) => {
    const tone: NodeState = i === 0 ? "v1" : "v2";
    r.sites.forEach((id, k) => {
      const s = v.byId[id];
      if (!s || seen.has(id)) return;
      seen.add(id);
      nodes.push(node(s, r.completed.includes(id) ? "done" : tone, { order: k + 1, vehicle: r.vehicle }));
    });
  });
  for (const s of Object.values(v.byId)) if (!seen.has(s.id)) nodes.push(node(s, "wait"));
  return {
    timeLimit: Math.max(...v.vehicles.map((x) => Number(x.time_limit_min)), 0),
    nodes,
    routes: v.joint.runs.map((r, i) => ({ vehicle: r.vehicle, tone: i === 0 ? "v1" : "v2", done: r.completed, planned: r.planned })),
    vehicles: v.joint.runs.map((r, i) => ({
      vehicle: r.vehicle,
      tone: i === 0 ? "v1" : "v2",
      capacity: Number(r.capacity_kg),
      timeLimit: Number(r.time_limit_min),
      load: Number(r.load_kg),
      time: Number(r.time_min),
      excess: (r.excess?.length ?? 0) > 0,
      breakdown: broken.includes(r.vehicle),
    })),
  };
}

export function compareMap(v: CompareView): MapModel {
  const sel = v.plan.selected;
  return {
    timeLimit: v.limits.min,
    nodes: v.sitesIn.map((s) => (sel.includes(s.id) ? node(s, "v1", { order: sel.indexOf(s.id) + 1, vehicle: "Truck" }) : node(s, "wait"))),
    routes: [{ vehicle: "Truck", tone: "v1", done: [], planned: sel }],
    vehicles: [{ vehicle: "Truck", tone: "v1", capacity: v.limits.kg, timeLimit: v.limits.min, load: Number(v.plan.total_weight), time: Number(v.plan.total_time), excess: false }],
  };
}

export { runOf };
