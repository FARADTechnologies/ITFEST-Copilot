// From a page's MapModel to everything the simulation views need: where each site is, the road
// route from the active depot, the runs (planner vehicles + extra vehicles on a hand-made
// route), which vehicles are idle, and each vehicle's energy estimate. Shared by the street map,
// the trip progress and the dock modules, so they all agree.
import { useMemo } from "react";
import { estimate, homeOf, useDepots, useSetup, vehicleColour, vehicleHue, VEHICLES, type Depot, type EnergyEstimate } from "@/lib/setup";
import { cycleLength, timeline, type SimRun, type SimStop, type Timeline } from "@/lib/sim";
import { useOverrides } from "@/lib/dispatch";
import { rowsTabOf, useStore } from "@/lib/store";
import type { Defaults } from "@/lib/types";
import { roadRoute, type LatLng, type RoadRoute } from "./roads";
import type { MapModel, MapNode, MapVehicle } from "./types";

/** Rows restored from an older browser session may lack coordinates: take them from the data
 *  files when the same ID and name are there, never from a different site. */
export function knownCoords(defaults: Defaults | null): Map<string, LatLng> {
  const out = new Map<string, LatLng>();
  const add = (s: { id: string; name?: string; lat?: number | null; lng?: number | null }) => {
    if (typeof s.lat === "number" && typeof s.lng === "number") out.set(`${s.id}|${s.name || s.id}`, { lat: s.lat, lng: s.lng });
  };
  defaults?.sites.forEach(add);
  defaults?.fleet.shifts.forEach((sh) => Array.isArray(sh.sites) && sh.sites.forEach(add));
  return out;
}

export interface SimVehicle {
  name: string; // "V1", "V2", "Truck", "V3", ...
  kind: "plan" | "extra";
  colour: string; // CSS colour
  hue: number; // hue turn for the green truck sprite (extras)
  tone: "v1" | "v2"; // which sprite to start from
  idle: boolean; // no stops to drive on this page
  manual: boolean; // an extra vehicle on a hand-made route
  breakdown: boolean;
  limits: MapVehicle | null; // planner vehicles only
  energy: EnergyEstimate;
  timeline: Timeline;
  run: SimRun;
  depot: Depot | null; // its home depot (lib/setup homes; default the active depot)
  /** Dispatcher assignments (lib/dispatch.ts) against the planner's run: stops it was given /
   *  stops taken away, and how far its run now goes over its limits (planner vehicles only). */
  assigned: string[];
  removed: string[];
  over: { kg: number; min: number } | null;
}

export interface SimRuns {
  depot: Depot | null; // the active depot
  depots: Depot[];
  coords: Map<string, LatLng>; // site ID -> position (only sites with coordinates)
  routes: Map<string, RoadRoute | null>; // site ID -> road route from the active depot
  /** Road route of a site from a vehicle's home depot (null: no route / no coordinates). */
  routeFor: (vehicle: string, siteId: string) => RoadRoute | null;
  vehicles: SimVehicle[]; // planner vehicles first, then extras
  active: SimVehicle[]; // vehicles with stops to drive
  idle: SimVehicle[];
  timelines: Timeline[]; // of the active vehicles
  cycle: number; // replay cycle length, min
  runKey: string; // changes when any run changes (for useRunReset)
  nodeById: Map<string, MapNode>;
  /** The page's sites as the dispatcher left them: state, vehicle and stop number follow the
   *  assignments (the planner's answer is model.nodes). Pins, chips and spokes use these. */
  nodes: MapNode[];
  /** site ID -> vehicle that serves it after dispatcher assignments (collected: who collected it). */
  servedBy: Map<string, string>;
  /** true when the dispatcher changed the planner's assignment on this page */
  dispatched: boolean;
}

export function useSimRuns(model: MapModel | null): SimRuns {
  const defaults = useStore((s) => s.defaults);
  const { list: depotList, active: depot } = useDepots(defaults?.map);
  const homes = useSetup((s) => s.homes);
  const overrides = useOverrides(rowsTabOf(useStore((s) => s.tab)));
  const depotsKey = depotList.map((d) => `${d.id}@${d.lat},${d.lng}`).join(";");
  const types = useSetup((s) => s.types);
  const plan = useSetup((s) => s.vehicles);
  const extras = useSetup((s) => s.extras);
  const nodes = model?.nodes;

  const coords = useMemo(() => {
    const known = knownCoords(defaults);
    const out = new Map<string, LatLng>();
    for (const n of nodes ?? []) {
      const ll = typeof n.lat === "number" && typeof n.lng === "number" ? { lat: n.lat, lng: n.lng } : known.get(`${n.id}|${n.name}`);
      if (ll) out.set(n.id, ll);
    }
    return out;
  }, [nodes, defaults]);

  // road routes from every depot to every placed site (a few depots × a few sites: cheap)
  const byDepot = useMemo(() => {
    const out = new Map<string, Map<string, RoadRoute | null>>();
    for (const d of depotList) {
      const m = new Map<string, RoadRoute | null>();
      for (const [id, ll] of coords) m.set(id, roadRoute({ lat: d.lat, lng: d.lng }, ll));
      out.set(d.id, m);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coords, depotsKey]);
  const routes = useMemo(() => byDepot.get(depot?.id ?? "") ?? new Map<string, RoadRoute | null>(), [byDepot, depot?.id]);

  return useMemo(() => {
    const nodeById = new Map((model?.nodes ?? []).map((n) => [n.id, n]));
    const home = (vehicle: string) => homeOf(homes, vehicle, depotList, depot);
    const routeFor = (vehicle: string, siteId: string) => byDepot.get(home(vehicle)?.id ?? "")?.get(siteId) ?? null;
    const forVehicle = (vehicle: string) => {
      const kmOf = (id: string) => {
        const r = routeFor(vehicle, id);
        return r ? r.roundTripM / 1000 : null;
      };
      const stops = (ids: string[]) =>
        ids
          .map((id): SimStop | null => {
            const n = nodeById.get(id);
            return n ? { id, name: n.name, tripMin: n.trip, loadKg: n.load, roundKm: kmOf(id) } : null;
          })
          .filter((x): x is SimStop => !!x);
      return { kmOf, stops };
    };
    const setupState = { types, vehicles: plan, extras };
    const vehicles: SimVehicle[] = [];
    // dispatcher assignments: a container on an extra vehicle's route leaves the planner vehicles;
    // an override moves it to that planner vehicle; collected containers never move
    const onPage = (id: string) => nodeById.has(id);
    const doneIds = new Set((model?.routes ?? []).flatMap((r) => r.done));
    const extraHas = new Set(extras.flatMap((x) => x.stops.filter((id) => onPage(id) && !doneIds.has(id))));
    const planVehicles = new Set((model?.routes ?? []).map((r) => r.vehicle));
    const ov = Object.fromEntries(Object.entries(overrides).filter(([id, v]) => onPage(id) && !doneIds.has(id) && !extraHas.has(id) && planVehicles.has(v)));
    for (const r of model?.routes ?? []) {
      const { kmOf, stops } = forVehicle(r.vehicle);
      const kept = r.planned.filter((id) => !extraHas.has(id) && (ov[id] === undefined || ov[id] === r.vehicle));
      const assigned = Object.keys(ov)
        .filter((id) => ov[id] === r.vehicle && !r.planned.includes(id))
        .sort();
      const removed = r.planned.filter((id) => !kept.includes(id));
      const planned = [...kept, ...assigned];
      const run: SimRun = { vehicle: r.vehicle, kind: "plan", done: stops(r.done), stops: stops(planned) };
      const limits = model?.vehicles?.find((v) => v.vehicle === r.vehicle) ?? null;
      vehicles.push({
        name: r.vehicle,
        kind: "plan",
        colour: vehicleColour(r.vehicle),
        hue: 0,
        tone: r.tone,
        idle: run.stops.length === 0,
        manual: false,
        breakdown: !!limits?.breakdown,
        limits,
        energy: estimate((VEHICLES as string[]).includes(r.vehicle) ? r.vehicle : "Truck", r.done, planned, kmOf, setupState),
        timeline: timeline(run),
        run,
        depot: home(r.vehicle),
        assigned,
        removed,
        over: (() => {
          if (!limits || (!assigned.length && !removed.length)) return null;
          const sum = (ids: string[], f: (n: MapNode) => number) => ids.reduce((a, id) => a + (nodeById.get(id) ? f(nodeById.get(id)!) : 0), 0);
          const kg = limits.load + sum(assigned, (n) => n.load) - sum(removed, (n) => n.load) - limits.capacity;
          const min = limits.time + sum(assigned, (n) => n.trip) - sum(removed, (n) => n.trip) - limits.timeLimit;
          return kg > 1e-9 || min > 1e-9 ? { kg: Math.max(0, kg), min: Math.max(0, min) } : null;
        })(),
      });
    }
    for (const x of extras) {
      const { kmOf, stops } = forVehicle(x.id);
      const run: SimRun = {
        vehicle: x.id,
        kind: "manual",
        done: [],
        stops: stops(x.stops.filter((id) => !doneIds.has(id))),
      };
      vehicles.push({
        name: x.id,
        kind: "extra",
        colour: vehicleColour(x.id),
        hue: vehicleHue(x.id),
        tone: "v1",
        idle: run.stops.length === 0,
        manual: run.stops.length > 0,
        breakdown: false,
        limits: null,
        energy: estimate(x.id, [], run.stops.map((s) => s.id), kmOf, setupState),
        timeline: timeline(run),
        run,
        depot: home(x.id),
        assigned: run.stops.map((s) => s.id),
        removed: [],
        over: null,
      });
    }
    const active = vehicles.filter((v) => !v.idle);
    const timelines = active.map((v) => v.timeline);
    const runKey = `${depotsKey}|` + vehicles.map((v) => `${v.name}@${v.depot?.id ?? ""}:${v.run.done.map((s) => s.id).join(",")}/${v.run.stops.map((s) => `${s.id}${s.tripMin}`).join(",")}`).join(";");
    const servedBy = new Map<string, string>();
    for (const v of vehicles)
      for (const s of [...v.run.done, ...v.run.stops])
        if (!servedBy.has(s.id)) servedBy.set(s.id, v.name);
    const dispatched =
      Object.keys(ov).length > 0 ||
      vehicles.some((v) => v.kind === "plan" && v.removed.length > 0);
    const byName = new Map(vehicles.map((v) => [v.name, v]));
    const shown = (model?.nodes ?? []).map((n): MapNode => {
      if (n.state === "done") return n;
      const v = byName.get(servedBy.get(n.id) ?? "");
      if (!v)
        return n.state === "wait"
          ? n
          : { ...n, state: "wait", order: undefined, vehicle: undefined };
      const i = v.run.stops.findIndex((s) => s.id === n.id);
      const order = i >= 0 ? v.run.done.length + i + 1 : n.order;
      const state = v.tone === "v2" ? "v2" : "v1";
      return n.state === state && n.vehicle === v.name && n.order === order
        ? n
        : { ...n, state, vehicle: v.name, order };
    });
    const shownById = new Map(shown.map((n) => [n.id, n]));
    return {
      depot,
      depots: depotList,
      coords,
      routes,
      routeFor,
      vehicles,
      active,
      idle: vehicles.filter((v) => v.idle),
      timelines,
      cycle: cycleLength(timelines),
      runKey,
      nodeById: shownById,
      nodes: shown,
      servedBy,
      dispatched,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, routes, byDepot, coords, types, plan, extras, homes, depotsKey, depot, overrides]);
}
