// Run simulation for the maps, the trip progress and the dock: where each vehicle is at a given
// moment of its run. A stop's round trip (the row's round_trip_min) is split into driving out,
// collecting at the container and driving back: driving time comes from the road km at a town
// speed, the rest of the minutes is the stop itself. So a run lasts exactly as many minutes as
// the plan says, and every number still traces back to its row. Pure functions, no React.
import type { LatLng } from "@/map/roads";

export const DRIVE_KMH = 22; // town driving incl. junctions (sample value)
export const SHIFT_START = 8 * 60; // the shift starts at 08:00 (minutes after midnight)
export const REST_MIN = 6; // after every run is back, the depot waits this long before the replay

export interface SimStop {
  id: string;
  name: string;
  tripMin: number; // round trip from the depot (row), min
  loadKg: number;
  roundKm: number | null; // road round trip from the active depot, km (null: no road route)
}

export interface SimRun {
  vehicle: string;
  kind: "plan" | "manual"; // manual: an extra vehicle on a route the dispatcher gave it
  done: SimStop[]; // collected before the run starts (history)
  stops: SimStop[]; // the stops it drives now, in order
}

export type Phase = "out" | "service" | "back";

export interface SimLeg {
  stop: SimStop;
  index: number; // position of the stop in run.stops
  phase: Phase;
  start: number; // min from the run's start
  end: number;
}

export interface Timeline {
  vehicle: string;
  kind: SimRun["kind"];
  doneMin: number; // minutes already spent on the collected stops
  doneKg: number;
  legs: SimLeg[];
  total: number; // minutes of the stops still to drive
}

/** Driving share of a stop: road km at DRIVE_KMH, kept between 25 % and 70 % of the round trip;
 *  without a road route 40 %. */
export function driveMinutes(stop: SimStop): number {
  const trip = Math.max(stop.tripMin, 0);
  if (stop.roundKm === null || !Number.isFinite(stop.roundKm)) return trip * 0.4;
  return Math.min(trip * 0.7, Math.max(trip * 0.25, (stop.roundKm / DRIVE_KMH) * 60));
}

export function timeline(run: SimRun): Timeline {
  const legs: SimLeg[] = [];
  let t = 0;
  run.stops.forEach((stop, index) => {
    const drive = driveMinutes(stop);
    const service = Math.max(stop.tripMin - drive, 0);
    for (const [phase, len] of [
      ["out", drive / 2],
      ["service", service],
      ["back", drive / 2],
    ] as [Phase, number][]) {
      legs.push({ stop, index, phase, start: t, end: t + len });
      t += len;
    }
  });
  return {
    vehicle: run.vehicle,
    kind: run.kind,
    doneMin: run.done.reduce((a, s) => a + Math.max(s.tripMin, 0), 0),
    doneKg: run.done.reduce((a, s) => a + Math.max(s.loadKg, 0), 0),
    legs,
    total: t,
  };
}

/** Length of one replay cycle: the longest run, then a rest at the depot. */
export const cycleLength = (timelines: Timeline[]) => Math.max(0, ...timelines.map((x) => x.total)) + REST_MIN;

/** Minutes into the current cycle for a free-running simulation clock. */
export const cycleTime = (simMin: number, timelines: Timeline[]) => {
  const c = cycleLength(timelines);
  return c > 0 ? ((simMin % c) + c) % c : 0;
};

export type Status = "idle" | "out" | "service" | "back" | "finished";

export interface VehicleNow {
  vehicle: string;
  kind: SimRun["kind"];
  status: Status;
  leg: SimLeg | null;
  frac: number; // 0..1 within the leg
  stopId: string | null; // the stop it drives to, collects at or returns from
  stopIndex: number; // its index in run.stops (-1: none)
  elapsed: number; // min since the run's start (0..total)
  total: number;
  clock: number; // minutes after midnight (SHIFT_START + collected stops + elapsed)
  eta: number | null; // min until it reaches the stop (out), finishes collecting (service) or is back (back)
  onBoard: number; // kg on board: collected stops + stops finished in this run
  radial: number; // distance from the depot in one-way minutes (0 at the depot, tripMin / 2 at the stop)
  progress: number; // 0..1 of the whole run
}

/** The vehicle at minute t of its run (t is clamped to 0..total). */
export function vehicleAt(tl: Timeline, t: number): VehicleNow {
  const base = {
    vehicle: tl.vehicle,
    kind: tl.kind,
    total: tl.total,
  };
  if (!tl.legs.length) {
    return { ...base, status: "idle", leg: null, frac: 0, stopId: null, stopIndex: -1, elapsed: 0, clock: SHIFT_START + tl.doneMin, eta: null, onBoard: tl.doneKg, radial: 0, progress: 1 };
  }
  const e = Math.min(Math.max(t, 0), tl.total);
  const finishedKg = (upTo: number) => tl.legs.filter((l) => l.phase === "service" && l.end <= upTo).reduce((a, l) => a + l.stop.loadKg, 0);
  if (e >= tl.total) {
    return { ...base, status: "finished", leg: null, frac: 1, stopId: null, stopIndex: -1, elapsed: tl.total, clock: SHIFT_START + tl.doneMin + tl.total, eta: null, onBoard: tl.doneKg + finishedKg(tl.total), radial: 0, progress: 1 };
  }
  const leg = tl.legs.find((l) => e >= l.start && e < l.end) ?? tl.legs[tl.legs.length - 1];
  const len = leg.end - leg.start;
  const frac = len > 0 ? (e - leg.start) / len : 1;
  const half = Math.max(leg.stop.tripMin, 0) / 2;
  const radial = leg.phase === "out" ? half * frac : leg.phase === "service" ? half : half * (1 - frac);
  return {
    ...base,
    status: leg.phase,
    leg,
    frac,
    stopId: leg.stop.id,
    stopIndex: leg.index,
    elapsed: e,
    clock: SHIFT_START + tl.doneMin + e,
    eta: leg.end - e,
    onBoard: tl.doneKg + finishedKg(e),
    radial,
    progress: tl.total > 0 ? e / tl.total : 1,
  };
}

/** The shift clock at minute 0 of the replay: 08:00 plus the longest collected history (after a
 *  replan or a breakdown the replay starts at that moment). Show clocks as replanStart + t, the
 *  same for every vehicle (VehicleNow.clock is per vehicle and only for its own row). */
export const replanStart = (timelines: Timeline[]) => SHIFT_START + Math.max(0, ...timelines.map((x) => x.doneMin));

/** "08:05" from minutes after midnight. */
export function clockText(min: number): string {
  const m = Math.floor(min) % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Simulated road speed on a driving leg, km/h (null when not driving or no road km). */
export function legSpeed(now: VehicleNow): number | null {
  if (!now.leg || now.leg.phase === "service" || now.leg.stop.roundKm === null) return null;
  const drive = driveMinutes(now.leg.stop);
  return drive > 0 ? (now.leg.stop.roundKm / drive) * 60 : null;
}

/** Point part-way along a polyline (by length, longitude scaled for latitude). */
export function along(pts: LatLng[], frac: number): LatLng {
  if (pts.length < 2) return pts[0];
  const k = Math.cos((pts[0].lat * Math.PI) / 180);
  const seg = pts.slice(1).map((p, i) => Math.hypot(p.lat - pts[i].lat, (p.lng - pts[i].lng) * k));
  let left = seg.reduce((a, b) => a + b, 0) * Math.min(Math.max(frac, 0), 1);
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] && seg[i] > 0) {
      const f = left / seg[i];
      return { lat: pts[i].lat + f * (pts[i + 1].lat - pts[i].lat), lng: pts[i].lng + f * (pts[i + 1].lng - pts[i].lng) };
    }
    left -= seg[i];
  }
  return pts[pts.length - 1];
}

/** Where the vehicle is on the street map. pathOf gives a stop's way out and back (road or
 *  straight, as the map draws it). */
export function positionAt(now: VehicleNow, depot: LatLng, pathOf: (stopId: string) => { out: LatLng[]; back: LatLng[] } | null): { at: LatLng; heading: LatLng | null } {
  if (!now.leg) return { at: depot, heading: null };
  const p = pathOf(now.leg.stop.id);
  if (!p) return { at: depot, heading: null };
  if (now.leg.phase === "service") return { at: p.out[p.out.length - 1], heading: null };
  const path = now.leg.phase === "out" ? p.out : p.back;
  return { at: along(path, now.frac), heading: along(path, Math.min(1, now.frac + 0.03)) };
}

/**
 * Spread markers that would sit on top of each other: points closer than minDist (pixels) are
 * fanned out around their common centre, so every vehicle stays visible and clickable.
 * Input and output are screen points in the same order.
 */
export function spread(points: { x: number; y: number }[], minDist: number): { x: number; y: number }[] {
  const out = points.map((p) => ({ ...p }));
  const groups: number[][] = [];
  const seen = new Set<number>();
  for (let i = 0; i < points.length; i++) {
    if (seen.has(i)) continue;
    const g = [i];
    seen.add(i);
    for (let k = 0; k < g.length; k++) {
      for (let j = 0; j < points.length; j++) {
        if (!seen.has(j) && Math.hypot(points[g[k]].x - points[j].x, points[g[k]].y - points[j].y) < minDist) {
          seen.add(j);
          g.push(j);
        }
      }
    }
    groups.push(g);
  }
  for (const g of groups) {
    if (g.length < 2) continue;
    const cx = g.reduce((a, i) => a + points[i].x, 0) / g.length;
    const cy = g.reduce((a, i) => a + points[i].y, 0) / g.length;
    // a circle just big enough that neighbours are minDist apart
    const r = Math.max(minDist * 0.6, minDist / (2 * Math.sin(Math.PI / g.length)));
    g.forEach((i, k) => {
      const a = -Math.PI / 2 + (2 * Math.PI * k) / g.length;
      out[i] = { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    });
  }
  return out;
}

/** Parking places next to the depot for idle or finished vehicles: a neat row (two rows when
 *  there are many), in screen pixels relative to the depot. max: slots drawn; the rest is a
 *  "+N" count. */
export function parkingSlots(n: number, gap = 30, max = 6): { x: number; y: number }[] {
  const shown = Math.min(n, max);
  const perRow = shown > 3 ? Math.ceil(shown / 2) : shown;
  return Array.from({ length: shown }, (_, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const inRow = row === 0 ? Math.min(perRow, shown) : shown - perRow;
    return { x: (col - (inRow - 1) / 2) * gap, y: 44 + row * (gap - 4) };
  });
}
