// Road routes for the Street map: shortest drivable route on the OpenStreetMap road graph
// (assets/street/roads.json, built by docs/tools/build_road_graph.py), computed in the browser,
// offline. Information only: the planner and every minute shown still come from the site rows
// (round_trip_min); the road length is printed next to them, never used in a plan.
import roads from "@/assets/street/roads.json";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RoadRoute {
  /** depot -> site: the depot, its point on the road, the road, the site's point, the site */
  out: LatLng[];
  /** site -> depot, only when one-way streets make it differ from `out` reversed */
  back: LatLng[] | null;
  /** depot -> site -> depot in metres, including the short walks between a point and its road */
  roundTripM: number;
}

const MAX_SNAP_M = 250; // farther than this from any drivable road: no route (straight line)

const nodes = roads.nodes as [number, number][];
const edges = roads.edges as [number, number, number][];
const LAT0 = nodes.length ? nodes[0][0] : 0;
const KX = 111_320 * Math.cos((LAT0 * Math.PI) / 180); // metres per degree of longitude here
const KY = 110_574; // metres per degree of latitude

const xy = (lat: number, lng: number) => ({ x: lng * KX, y: lat * KY });
const P = nodes.map(([lat, lng]) => xy(lat, lng));
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

// adjacency: node -> [to, metres]; a one-way edge only from -> to
const adj: [number, number][][] = nodes.map(() => []);
for (const [a, b, one] of edges) {
  const w = dist(P[a], P[b]);
  adj[a].push([b, w]);
  if (!one) adj[b].push([a, w]);
}

interface Snap {
  edge: number;
  t: number; // 0..1 along the edge from its first node
  at: LatLng; // the point on the road
  offM: number; // metres from the point to the road
}

/** The nearest point on a drivable road, or null if none is close enough. */
function snap(p: LatLng): Snap | null {
  const q = xy(p.lat, p.lng);
  let best: Snap | null = null;
  edges.forEach(([a, b], i) => {
    const A = P[a];
    const B = P[b];
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((q.x - A.x) * dx + (q.y - A.y) * dy) / len2)) : 0;
    const s = { x: A.x + t * dx, y: A.y + t * dy };
    const d = dist(q, s);
    if (!best || d < best.offM) best = { edge: i, t, at: { lat: s.y / KY, lng: s.x / KX }, offM: d };
  });
  return best && (best as Snap).offM <= MAX_SNAP_M ? best : null;
}

/** Shortest road path between two snapped points: [metres, node path] or null. */
function shortest(from: Snap, to: Snap): { m: number; path: number[] } | null {
  const S = nodes.length; // virtual node for `from`
  const T = S + 1; // virtual node for `to`
  const extra = new Map<number, [number, number][]>([[S, []], [T, []]]);
  const link = (u: number, v: number, w: number) => {
    if (u >= S) extra.get(u)!.push([v, w]);
    else (extra.get(u) ?? extra.set(u, [...adj[u]]).get(u)!).push([v, w]);
  };
  const attach = (snapAt: Snap, virt: number) => {
    const [a, b, one] = edges[snapAt.edge];
    const len = dist(P[a], P[b]);
    const toA = snapAt.t * len;
    const toB = (1 - snapAt.t) * len;
    // the snapped point sits on edge a-b: it can be entered from a (and b if two-way) and left towards b (and a)
    link(a, virt, toA);
    link(virt, b, toB);
    if (!one) {
      link(b, virt, toB);
      link(virt, a, toA);
    }
  };
  attach(from, S);
  attach(to, T);
  if (from.edge === to.edge) {
    const [a, b, one] = edges[from.edge];
    const len = dist(P[a], P[b]);
    if (!one || to.t >= from.t) link(S, T, Math.abs(to.t - from.t) * len);
  }
  const out = (u: number) => extra.get(u) ?? adj[u];

  // Dijkstra with a binary heap
  const D = new Map<number, number>([[S, 0]]);
  const prev = new Map<number, number>();
  const heap: [number, number][] = [[0, S]];
  const push = (item: [number, number]) => {
    heap.push(item);
    for (let i = heap.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, u] = pop();
    if (d > (D.get(u) ?? Infinity)) continue;
    if (u === T) break;
    for (const [v, w] of out(u)) {
      const nd = d + w;
      if (nd < (D.get(v) ?? Infinity)) {
        D.set(v, nd);
        prev.set(v, u);
        push([nd, v]);
      }
    }
  }
  if (!D.has(T)) return null;
  const path: number[] = [];
  for (let u: number | undefined = prev.get(T); u !== undefined && u !== S; u = prev.get(u)) path.push(u);
  return { m: D.get(T)!, path: path.reverse() };
}

const cache = new Map<string, RoadRoute | null>();

/** Road round trip depot -> site -> depot, or null (no road near either point, or none connects them). */
export function roadRoute(depot: LatLng, site: LatLng): RoadRoute | null {
  const key = `${depot.lat},${depot.lng}|${site.lat},${site.lng}`;
  if (cache.has(key)) return cache.get(key)!;
  let result: RoadRoute | null = null;
  const sd = snap(depot);
  const ss = snap(site);
  if (sd && ss) {
    const go = shortest(sd, ss);
    const ret = shortest(ss, sd);
    if (go && ret) {
      const ll = (i: number) => ({ lat: nodes[i][0], lng: nodes[i][1] });
      const same = go.path.length === ret.path.length && go.path.every((n, i) => n === ret.path[ret.path.length - 1 - i]);
      result = {
        out: [depot, sd.at, ...go.path.map(ll), ss.at, site],
        back: same ? null : [site, ss.at, ...ret.path.map(ll), sd.at, depot],
        roundTripM: go.m + ret.m + 2 * (sd.offM + ss.offM),
      };
    }
  }
  cache.set(key, result);
  return result;
}

/** "1.2 km" or "850 m". */
export function formatDistance(m: number, km: string, metres: string): string {
  return m >= 1000 ? `${(Math.round(m / 100) / 10).toLocaleString()} ${km}` : `${Math.round(m / 10) * 10} ${metres}`;
}
