// Street map renderer: the same MapModel as the schematic, on a real map you can pan and zoom
// (Leaflet + our own vector base map from OpenStreetMap data, built by
// docs/tools/build_basemap.py, so no internet and no tile server are needed). Sites, the depots and the trucks are
// the dashboard's 2.5D sprites on light plates. Positions come from the optional lat/lng of each
// site row; depots come from "Depots & vehicles" (lib/setup.ts, first: data/map.json). Every vehicle's trajectories are
// drawn in its own colour from its home depot ("Roads": the shortest drivable route, map/roads.ts;
// otherwise straight lines); where vehicles share a road their lines run side by side. The minutes on every label are the row's
// round_trip_min, so each number still traces back to its source row. The road length is information only: plans never use it.
// A side card over the map shows a picked place (search or click), the add-container form, or a container's details.
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, Info, LoaderCircle, Pause, Play, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import binUrl from "@/assets/sprites/bin.webp";
import binUrgentUrl from "@/assets/sprites/bin-urgent.webp";
import depotUrl from "@/assets/sprites/depot.webp";
import basemap from "@/assets/street/basemap.json";
import { useT } from "@/i18n";
import { fmt } from "@/lib/model";
import { addDepot, moveDepot, setActiveDepot, useDepots, vehicleColour } from "@/lib/setup";
import { along, cycleTime, parkingSlots, positionAt, spread, vehicleAt } from "@/lib/sim";
import { simMinutes, togglePaused, useClock, useRunReset, useSimMinutes } from "@/lib/simClock";
import { moveSite, rowsTabOf, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { AddContainerForm } from "./AddContainerForm";
import { AddressSearch } from "./AddressSearch";
import { truckSprite } from "./EnergyStrip";
import { setHoverVehicle, toggleFocusVehicle, useFocusVehicle } from "./focusVehicle";
import { PlaceCard } from "./PlaceCard";
import type { LatLng } from "./roads";
import { SetupPanel, usePortalTarget, vehicleLabel, type SetupTab } from "./SetupPanel";
import { knownCoords, useSimRuns, type SimRuns, type SimVehicle } from "./simRuns";
import { DispatchBar } from "./AssignPanel";
import { SiteCard } from "./SiteAdvice";
import type { MapNode, MapRendererProps } from "./types";

const ROADS_KEY = "street.roads";
const PARK_GAP = 30; // px between parked trucks at a depot
const PARK_MAX = 6; // parked trucks drawn per depot; the rest is one "+N" badge
const PARK_DROP = 22; // px: the parking rows start below the depot's name label
const LANE_GAP = 4.5; // px between the lines of vehicles that share a road
const ARROW_GAP = 120; // px between direction arrows on a way out
const ARROW_MAX = 8; // arrows per way
const DOTS_MAX = 6; // vehicle dots drawn on a depot; the rest is "+N"
const PICK_ZOOM = 17.5;

// ------------------------------------------------------------------ base map

type Rings = [number, number][][];
const LAYERS = basemap.layers as unknown as Record<string, Rings>;
const BASE_BOUNDS = L.latLngBounds(basemap.bounds as unknown as [L.LatLngTuple, L.LatLngTuple]);

/** Our own base map (docs/tools/build_basemap.py): a few SVG paths, one per kind of feature,
 *  styled in index.css (.bm-*), so it follows the theme and stays sharp at every zoom. */
function drawBaseMap(map: L.Map) {
  const renderer = L.svg({ padding: 0.6 });
  const area = (k: string) => LAYERS[k]?.length && L.polygon(LAYERS[k].map((ring) => [ring]), { className: `bm bm-${k}`, interactive: false, renderer, fillOpacity: 1, opacity: 1, weight: 1 }).addTo(map);
  const line = (k: string, cls = `bm bm-${k}`) => LAYERS[k]?.length && L.polyline(LAYERS[k], { className: cls, interactive: false, renderer, smoothFactor: 0.4, opacity: 1 }).addTo(map);
  ["green", "sport", "parking", "water", "plaza"].forEach(area);
  line("path");
  line("rail");
  ["service", "mid", "major"].forEach((k) => line(k, `bm bm-case bm-case-${k}`)); // casings first
  ["service", "mid", "major"].forEach((k) => line(k));
  area("building");
  map.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors');
}

// ------------------------------------------------------------------ helpers

const inBase = (ll: LatLng) => BASE_BOUNDS.contains([ll.lat, ll.lng]);
const toLL = (p: LatLng): L.LatLngTuple => [p.lat, p.lng];
const round6 = (ll: { lat: number; lng: number }): LatLng => ({ lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6) });

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Colour of an extra vehicle (V3, ...) that serves a site: its pin takes the vehicle's colour. */
const extraColour = (n: MapNode) => (n.state !== "done" && n.state !== "wait" && n.vehicle && /^V([3-9]|\d{2,})$/.test(n.vehicle) ? vehicleColour(n.vehicle) : null);
const rank = (n: MapNode) => (n.state === "wait" ? 0 : n.state === "done" ? 1 : 2);
const reduceMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

interface Placed extends MapNode {
  ll: LatLng;
}

/** Way out and back from a vehicle's home depot to a stop: the road route when Roads is on and
 *  one exists, else the straight line (the same lines the map draws). */
type PathOf = (stopId: string) => { out: LatLng[]; back: LatLng[] } | null;
function pathsFor(sim: SimRuns, v: SimVehicle, roads: boolean): PathOf {
  const home = v.depot ?? sim.depot;
  const h = home ? { lat: home.lat, lng: home.lng } : null;
  const cache = new Map<string, { out: LatLng[]; back: LatLng[] } | null>();
  return (id) => {
    if (cache.has(id)) return cache.get(id)!;
    const ll = sim.coords.get(id);
    let p: { out: LatLng[]; back: LatLng[] } | null = null;
    if (ll && h) {
      const r = roads ? sim.routeFor(v.name, id) : null;
      p = r ? { out: r.out, back: r.back ?? [...r.out].reverse() } : { out: [h, ll], back: [ll, h] };
    }
    cache.set(id, p);
    return p;
  };
}

/** Push moving points out of the parking places (they are fixed), so a truck leaving the depot
 *  never sits on a parked one. */
function keepClear(pts: { x: number; y: number }[], fixed: { x: number; y: number }[], min: number) {
  for (const p of pts) {
    for (const f of fixed) {
      const dx = p.x - f.x;
      const dy = p.y - f.y;
      const d = Math.hypot(dx, dy);
      if (d >= min) continue;
      if (d < 0.5) {
        p.y = f.y - min;
      } else {
        p.x = f.x + (dx / d) * min;
        p.y = f.y + (dy / d) * min;
      }
    }
  }
}

function truckHtml(v: SimVehicle): string {
  const sp = truckSprite(v);
  const src = sp.src;
  const filter = sp.style?.filter ? ` style="filter:${esc(String(sp.style.filter))}"` : "";
  const label = v.name === "Truck" ? "" : `<span style="background:${esc(v.colour)}">${esc(v.name)}</span>`;
  return `<div class="truck truck-${v.tone} tj-hit${v.breakdown ? " st-breakdown" : ""}" data-vehicle="${esc(v.name)}" style="--st-c:${esc(v.colour)}"><i class="st-load"></i><img src="${src}" alt="" draggable="false"${filter}/>${label}</div>`;
}

// ------------------------------------------------------------------ trajectories

/** One drawn line: a vehicle's way out or back to a stop (run), a collected stop (done, faint
 *  grey) or a site no vehicle drives (wait, thin dotted from the active depot). */
interface Way {
  vehicle: string | null;
  vi: number; // index in sim.vehicles (-1: none); sets the lane order
  colour: string;
  id: string; // site ID
  dir: "out" | "back";
  kind: "run" | "done" | "wait";
  pts: LatLng[];
  road: boolean;
}

function buildWays(sim: SimRuns, placed: Placed[], roads: boolean): Way[] {
  const ids = new Set(placed.map((n) => n.id));
  const ways: Way[] = [];
  const covered = new Set<string>();
  sim.vehicles.forEach((v, vi) => {
    const pathOf = pathsFor(sim, v, roads);
    const road = (id: string) => roads && !!sim.routeFor(v.name, id);
    for (const s of v.run.done) {
      covered.add(s.id);
      const p = ids.has(s.id) ? pathOf(s.id) : null;
      if (p) ways.push({ vehicle: v.name, vi, colour: v.colour, id: s.id, dir: "out", kind: "done", pts: p.out, road: road(s.id) });
    }
    for (const s of v.run.stops) {
      covered.add(s.id);
      const p = ids.has(s.id) ? pathOf(s.id) : null;
      if (!p) continue;
      ways.push({ vehicle: v.name, vi, colour: v.colour, id: s.id, dir: "out", kind: "run", pts: p.out, road: road(s.id) });
      ways.push({ vehicle: v.name, vi, colour: v.colour, id: s.id, dir: "back", kind: "run", pts: p.back, road: road(s.id) });
    }
  });
  const d = sim.depot;
  if (d) {
    for (const n of placed) {
      if (covered.has(n.id)) continue;
      const r = roads ? sim.routes.get(n.id) : null;
      ways.push({ vehicle: null, vi: -1, colour: "", id: n.id, dir: "out", kind: n.state === "done" ? "done" : "wait", pts: r ? r.out : [{ lat: d.lat, lng: d.lng }, n.ll], road: !!r });
    }
  }
  return ways;
}

/** Lanes: for every segment of every run line, how far (px) to shift it sideways so that the
 *  lines of different vehicles (and a vehicle's way out and back) on the same road sit side by
 *  side: (rank − (n − 1) / 2) × LANE_GAP, along the normal of the segment's canonical direction. */
interface Lane {
  offs: number[]; // per segment, px
  fwd: boolean[]; // per segment: drawn in its canonical direction
}
const pk = (p: LatLng) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

function buildLanes(ways: Way[]): Map<Way, Lane> {
  const users = new Map<string, Set<string>>();
  const segs = new Map<Way, { key: string; fwd: boolean; user: string }[]>();
  for (const w of ways) {
    if (w.kind !== "run") continue;
    const user = `${w.vi}:${w.dir}`;
    const list: { key: string; fwd: boolean; user: string }[] = [];
    for (let i = 0; i < w.pts.length - 1; i++) {
      const a = pk(w.pts[i]);
      const b = pk(w.pts[i + 1]);
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      list.push({ key, fwd: a < b, user });
      if (a === b) continue;
      let u = users.get(key);
      if (!u) users.set(key, (u = new Set()));
      u.add(user);
    }
    segs.set(w, list);
  }
  const order = (u: string) => {
    const [vi, dir] = u.split(":");
    return Number(vi) * 2 + (dir === "back" ? 1 : 0);
  };
  const sorted = new Map<string, string[]>();
  for (const [key, u] of users) sorted.set(key, [...u].sort((a, b) => order(a) - order(b)));
  const out = new Map<Way, Lane>();
  for (const [w, list] of segs) {
    out.set(w, {
      offs: list.map((s) => {
        const lane = sorted.get(s.key);
        if (!lane || lane.length < 2) return 0;
        return (lane.indexOf(s.user) - (lane.length - 1) / 2) * LANE_GAP;
      }),
      fwd: list.map((s) => s.fwd),
    });
  }
  return out;
}

/** Shift a projected polyline by its per-segment offsets (screen pixels). */
function offsetPx(px: L.Point[], lane: Lane): L.Point[] {
  const out: L.Point[] = [];
  const push = (x: number, y: number) => {
    const last = out[out.length - 1];
    if (!last || Math.abs(last.x - x) > 0.05 || Math.abs(last.y - y) > 0.05) out.push(L.point(x, y));
  };
  for (let i = 0; i < px.length - 1; i++) {
    const a = px[i];
    const b = px[i + 1];
    const off = lane.offs[i] ?? 0;
    const dx = lane.fwd[i] ? b.x - a.x : a.x - b.x;
    const dy = lane.fwd[i] ? b.y - a.y : a.y - b.y;
    const len = Math.hypot(dx, dy);
    if (!off || len < 1e-6) {
      push(a.x, a.y);
      push(b.x, b.y);
      continue;
    }
    const nx = (-dy / len) * off;
    const ny = (dx / len) * off;
    push(a.x + nx, a.y + ny);
    push(b.x + nx, b.y + ny);
  }
  return out.length ? out : px;
}

// ------------------------------------------------------------------ side card

type Card =
  | { kind: "place"; at: LatLng; label?: string }
  | { kind: "add"; at: LatLng; label?: string }
  | { kind: "pending"; id: string }
  | { kind: "site"; id: string };

// ------------------------------------------------------------------ component

export function StreetMap({ model, hover, onHover }: MapRendererProps) {
  const t = useT();
  const defaults = useStore((s) => s.defaults);
  const detailed = useStore((s) => s.detailed);
  const tab = useStore((s) => s.tab);
  const { list: depots, active } = useDepots(defaults?.map);
  const depotName = active?.name || t("map.depot");
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupTab, setSetupTab] = useState<SetupTab>("depots");
  const [adding, setAdding] = useState(false);
  const [roads, setRoadsState] = useState(false); // FARAD: straight depot-to-site lines only (no road routing)
  const [card, setCard] = useState<Card | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [slow, setSlow] = useState(false);
  const [ver, setVer] = useState(0); // bumped when lines or pins are rebuilt (classes are re-applied)
  const fullscreen = !!usePortalTarget();
  // trucks follow the shared simulation clock (lib/simClock.ts): pause and speed are shared with
  // the depot map, the trip progress and the dock; reduced motion starts it paused
  const { paused } = useClock();
  const sim = useSimRuns(model);
  useRunReset(sim.runKey);
  const { lit } = useFocusVehicle();
  const setRoads = (on: boolean) => {
    localStorage.setItem(ROADS_KEY, on ? "1" : "0");
    setRoadsState(on);
  };

  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const wayLayerRef = useRef<L.LayerGroup | null>(null);
  const arrowLayerRef = useRef<L.LayerGroup | null>(null);
  const truckLayerRef = useRef<L.LayerGroup | null>(null);
  const depotLayerRef = useRef<L.LayerGroup | null>(null);
  const pinsRef = useRef(new Map<string, L.Marker>());
  const pickRef = useRef<L.Marker | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const searchRowRef = useRef<HTMLDivElement>(null);
  // the map's click handlers are bound once; they read the latest action from here:
  // mapClick (add-depot mode, immediate) wins over pickClick (pick a place, after a double-click check)
  const mapClick = useRef<((ll: L.LatLng) => void) | null>(null);
  const pickClick = useRef<((ll: L.LatLng) => void) | null>(null);
  const fitKey = useRef("");
  const userEdit = useRef(0); // when the dispatcher last moved or added a site here (no refit then)
  const hoverCb = useRef(onHover);
  hoverCb.current = onHover;
  const litRef = useRef(lit);
  litRef.current = lit;
  const cardNow = useRef(card);
  cardNow.current = card;
  const tabRef = useRef(tab);
  tabRef.current = tab;

  const dLat = active?.lat;
  const dLng = active?.lng;
  const depot = useMemo<LatLng | null>(() => (typeof dLat === "number" && typeof dLng === "number" ? { lat: dLat, lng: dLng } : null), [dLat, dLng]);

  const { placed, missing, outside } = useMemo(() => {
    const known = knownCoords(defaults);
    const placed: Placed[] = [];
    const missing: string[] = [];
    const outside: string[] = [];
    for (const n of [...sim.nodes].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    )) {
      const ll =
        typeof n.lat === "number" && typeof n.lng === "number"
          ? { lat: n.lat, lng: n.lng }
          : known.get(`${n.id}|${n.name}`);
      if (!ll) missing.push(n.id);
      else if (!inBase(ll)) outside.push(n.id);
      else placed.push({ ...n, ll });
    }
    return { placed, missing, outside };
  }, [sim.nodes, defaults]);

  const ways = useMemo(() => buildWays(sim, placed, roads), [sim, placed, roads]);
  const lanes = useMemo(() => buildLanes(ways), [ways]);

  // which vehicles drive (or drove) each site; the first one is the "serving" vehicle whose
  // home depot gives the site's road km and label position
  const servedBy = useMemo(() => {
    const out = new Map<string, SimVehicle[]>();
    const add = (id: string, v: SimVehicle) => {
      const list = out.get(id) ?? [];
      if (!list.includes(v)) list.push(v);
      out.set(id, list);
    };
    for (const v of sim.vehicles) v.run.stops.forEach((s) => add(s.id, v));
    for (const v of sim.vehicles) v.run.done.forEach((s) => add(s.id, v));
    return out;
  }, [sim]);

  const routeOf = (id: string) => {
    const v = servedBy.get(id)?.[0];
    return v ? sim.routeFor(v.name, id) : (sim.routes.get(id) ?? null);
  };
  const km = (_id: string): string | null => null; // FARAD: no road distances are shown
  const labelPath = (n: Placed): LatLng[] => {
    const w = ways.find((x) => x.id === n.id && x.dir === "out" && x.kind === "run") ?? ways.find((x) => x.id === n.id);
    return w?.pts ?? [n.ll];
  };

  const fitRef = useRef<(animate?: boolean) => void>(() => {});
  fitRef.current = (a) => fit(a);
  function fit(animate = true) {
    const map = mapRef.current;
    if (!map || !depot) return;
    const pts: L.LatLngTuple[] = [toLL(depot), ...placed.map((n) => toLL(n.ll))];
    sim.active.forEach((v) => v.depot && pts.push([v.depot.lat, v.depot.lng]));
    if (roads) ways.forEach((w) => w.road && w.pts.forEach((p) => pts.push(toLL(p))));
    map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 17.5, animate });
  }

  // highlight one vehicle (legend chip, truck or route): its lines, truck and sites; the rest dims
  const applyLit = () => {
    const el = elRef.current;
    if (!el) return;
    const v = litRef.current;
    el.classList.toggle("tj-focus", !!v);
    el.querySelectorAll("[data-vehicle]").forEach((n) => n.classList.toggle("tj-on", !!v && n.getAttribute("data-vehicle") === v));
    el.querySelectorAll("[data-vehicles]").forEach((n) => n.classList.toggle("tj-on", !!v && (n.getAttribute("data-vehicles") ?? "").split(" ").includes(v)));
  };
  // a container pin can be dragged only while the side card shows it
  const applyDrag = () => {
    const c = cardNow.current;
    const sel = c?.kind === "site" ? c.id : null;
    const canEdit = !!rowsTabOf(tabRef.current);
    for (const [id, m] of pinsRef.current) {
      const on = canEdit; // any container can be dragged to a new place (its row's lat/lng)
      if (on) m.dragging?.enable();
      else m.dragging?.disable();
      m.getElement()?.querySelector(".pin")?.classList.toggle("tj-sel", id === sel);
    }
  };

  // ---- create the map once
  useEffect(() => {
    if (!elRef.current || mapRef.current) return;
    const map = L.map(elRef.current, {
      minZoom: 14,
      maxZoom: 19,
      zoomSnap: 0.5,
      maxBounds: BASE_BOUNDS.pad(0.05),
      maxBoundsViscosity: 0.8,
      attributionControl: true,
      zoomControl: false,
    });
    // zoom buttons top right: the side card opens top left
    L.control.zoom({ position: "topright" }).addTo(map);
    map.attributionControl.setPrefix(false);
    drawBaseMap(map);
    // road widths follow the zoom (SVG strokes are in screen pixels)
    const scale = () => elRef.current?.style.setProperty("--rw", String(2 ** (map.getZoom() - 17)));
    map.on("zoomend", scale);
    layerRef.current = L.layerGroup().addTo(map);
    wayLayerRef.current = L.layerGroup().addTo(map);
    arrowLayerRef.current = L.layerGroup().addTo(map);
    truckLayerRef.current = L.layerGroup().addTo(map);
    depotLayerRef.current = L.layerGroup().addTo(map);
    let clickTimer = 0;
    map.on("click", (e: L.LeafletMouseEvent) => {
      if (mapClick.current) return mapClick.current(e.latlng);
      // wait a moment: a double click zooms and must not pick a place
      clearTimeout(clickTimer);
      clickTimer = window.setTimeout(() => pickClick.current?.(e.latlng), 230);
    });
    map.on("dblclick", () => clearTimeout(clickTimer));
    map.setView(BASE_BOUNDS.getCenter(), 16);
    scale();
    mapRef.current = map;
    // the slot can change size (full screen, window): keep the map filling it
    // Full screen on/off: frame the places again once the size has settled (Leaflet's own
    // window-resize handler pans the view a frame later, which would undo an immediate refit).
    let size = "";
    let settle = 0;
    const ro = new ResizeObserver(([e]) => {
      map.invalidateSize({ animate: false });
      const now = `${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`;
      if (size && now !== size) {
        clearTimeout(settle);
        settle = window.setTimeout(() => {
          map.invalidateSize({ animate: false });
          // animated like the Fit button: a jump here is undone by Leaflet's max-bounds pan
          fitRef.current(true);
        }, 180);
      }
      size = now;
    });
    ro.observe(elRef.current);
    return () => {
      clearTimeout(settle);
      clearTimeout(clickTimer);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      pickRef.current = null;
      pinsRef.current.clear();
      fitKey.current = "";
    };
  }, []);

  // ---- trajectories: every vehicle's ways in its colour, side by side on shared roads, with
  // direction arrows on the ways out. Offsets are in screen pixels, so they are redone on zoom.
  useEffect(() => {
    const map = mapRef.current;
    const layer = wayLayerRef.current;
    const arrows = arrowLayerRef.current;
    if (!map || !layer || !arrows) return;
    layer.clearLayers();
    arrows.clearLayers();
    const order = { done: 0, wait: 1, run: 2 } as const;
    const sorted = [...ways].sort((a, b) => order[a.kind] - order[b.kind] || (a.dir === b.dir ? 0 : a.dir === "back" ? -1 : 1));
    const runs: { w: Way; line: L.Polyline; lane: Lane }[] = [];
    for (const w of sorted) {
      const cls =
        w.kind === "wait"
          ? "route route-wait tj-wait"
          : w.kind === "done"
            ? "route route-done tj-done"
            : `route tj-way tj-${w.dir}${w.road ? " is-road" : ""}`;
      const line = L.polyline(w.pts.map(toLL), { className: cls, interactive: w.kind === "run", bubblingMouseEvents: false, smoothFactor: 0.5 }).addTo(layer);
      const el = line.getElement() as SVGElement | undefined;
      el?.setAttribute("data-id", w.id);
      if (w.vehicle) {
        el?.setAttribute("data-vehicle", w.vehicle);
        el?.setAttribute("data-dir", w.dir);
        el?.style.setProperty("--tj-c", w.colour);
      }
      if (w.kind === "run" && w.vehicle) {
        const name = w.vehicle;
        line.on("mouseover", () => setHoverVehicle(name));
        line.on("mouseout", () => setHoverVehicle(null));
        line.on("click", () => toggleFocusVehicle(name));
        const lane = lanes.get(w);
        if (lane) runs.push({ w, line, lane });
      }
    }
    const reflow = () => {
      arrows.clearLayers();
      const seen = new Set<string>();
      for (const { w, line, lane } of runs) {
        const px = offsetPx(
          w.pts.map((p) => map.latLngToLayerPoint(toLL(p))),
          lane,
        );
        line.setLatLngs(px.map((p) => map.layerPointToLatLng(p)));
        if (w.dir !== "out") continue;
        // arrows every ARROW_GAP px (the same place on two ways of one vehicle: drawn once)
        let next = ARROW_GAP / 2;
        let walked = 0;
        let count = 0;
        for (let i = 0; i < px.length - 1 && count < ARROW_MAX; i++) {
          const a = px[i];
          const b = px[i + 1];
          const len = a.distanceTo(b);
          while (len > 0 && walked + len >= next && count < ARROW_MAX) {
            const f = (next - walked) / len;
            const x = a.x + (b.x - a.x) * f;
            const y = a.y + (b.y - a.y) * f;
            next += ARROW_GAP;
            const key = `${w.vehicle}|${Math.round(x / 8)}|${Math.round(y / 8)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            count++;
            const angle = Math.atan2(b.y - a.y, b.x - a.x);
            L.marker(map.layerPointToLatLng([x, y]), {
              interactive: false,
              keyboard: false,
              icon: L.divIcon({
                className: "",
                iconSize: [0, 0],
                html: `<i class="tj-arrow" data-vehicle="${esc(w.vehicle ?? "")}" data-id="${esc(w.id)}" style="--tj-c:${esc(w.colour)};--tj-r:${angle.toFixed(3)}rad"></i>`,
              }),
            }).addTo(arrows);
          }
          walked += len;
        }
      }
      applyLit();
    };
    reflow();
    map.on("zoomend viewreset", reflow);
    setVer((n) => n + 1);
    return () => {
      map.off("zoomend viewreset", reflow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ways, lanes]);

  // ---- sites and labels
  useEffect(() => {
    const layer = layerRef.current;
    if (!mapRef.current || !layer) return;
    layer.clearLayers();
    pinsRef.current.clear();
    if (!depot) return;
    const order = [...placed].sort((a, b) => rank(a) - rank(b));
    const servers = (id: string) => (servedBy.get(id) ?? []).map((v) => v.name).join(" ");
    for (const n of order) {
      const dist = km(n.id);
      const show = n.state === "v1" || n.state === "v2" || detailed;
      const label = `${esc(t("map.ring", { n: fmt(n.trip) }))}${dist ? ` <span class="km">· ${esc(dist)}</span>` : ""}`;
      L.marker(toLL(along(labelPath(n), 0.62)), {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({ className: "", iconSize: [0, 0], html: `<div class="map-label${show ? "" : " is-quiet"}" data-id="${esc(n.id)}" data-vehicles="${esc(servers(n.id))}">${label}</div>` }),
      }).addTo(layer);
    }
    for (const n of order) {
      const badge = n.order !== undefined && n.state !== "wait" ? `<span class="pin-badge">${n.state === "done" ? "✓" : n.order}</span>` : "";
      const dist = km(n.id);
      const title = `${n.id} ${n.name}: ${fmt(n.load)} kg, ${fmt(n.fill)} %, ${fmt(n.trip)} min${n.urgent ? `, ${t("map.urgent")}` : ""}${dist ? ` · ${dist}` : ""}`;
      const m = L.marker(toLL(n.ll), {
        title,
        riseOnHover: true,
        draggable: false,
        autoPan: true,
        zIndexOffset: rank(n) * 100,
        icon: L.divIcon({
          className: "",
          iconSize: [0, 0],
          html: `<div class="pin pin-${n.state}${n.urgent ? " is-urgent" : ""}"${extraColour(n) ? ` style="--pin:${extraColour(n)}"` : ""} data-id="${esc(n.id)}" data-vehicles="${esc(servers(n.id))}"><span class="plate"><img src="${n.urgent ? binUrgentUrl : binUrl}" alt="" draggable="false"/><span class="pin-id">${esc(n.id)}</span></span>${badge}<span class="pin-name">${esc(n.name || n.id)}</span></div>`,
        }),
      }).addTo(layer);
      m.on("mouseover", () => hoverCb.current(n.id));
      m.on("mouseout", () => hoverCb.current(null));
      m.on("click", () => setCard({ kind: "site", id: n.id }));
      m.on("dragend", () => {
        const ll = m.getLatLng();
        const rt = rowsTabOf(tabRef.current);
        if (!rt || !inBase(ll)) {
          m.setLatLng(toLL(n.ll));
          return;
        }
        userEdit.current = performance.now();
        moveSite(rt, n.id, ll.lat, ll.lng);
      });
      pinsRef.current.set(n.id, m);
    }
    applyDrag();
    // fit the view when the set of places or the active depot changes (not on every edit, a
    // depot drag or a site the dispatcher just moved or added here, so panning is kept)
    const key = `${active?.id}|${placed.map((n) => `${n.id}@${n.ll.lat},${n.ll.lng}`).join(";")}`;
    if (key !== fitKey.current) {
      const own = fitKey.current !== "" && performance.now() - userEdit.current < 8000;
      fitKey.current = key;
      if (!own) fit(false);
    }
    setVer((x) => x + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed, ways, servedBy, detailed, depot, t]);

  // ---- depots: the active one in colour, the others grey; drag to move, click a grey one to use
  // it. Coloured dots: the vehicles based there.
  useEffect(() => {
    const layer = depotLayerRef.current;
    if (!mapRef.current || !layer) return;
    layer.clearLayers();
    for (const d of depots) {
      const on = d.id === active?.id;
      const name = d.name || t("map.depot");
      const based = sim.vehicles.filter((v) => v.depot?.id === d.id);
      const names = based.map((v) => vehicleLabel(v.name, t));
      const dots = based.length
        ? `<span class="tj-dots" aria-hidden="true">${based
            .slice(0, DOTS_MAX)
            .map((v) => `<i style="background:${esc(v.colour)}"></i>`)
            .join("")}${based.length > DOTS_MAX ? `<b>+${based.length - DOTS_MAX}</b>` : ""}</span>`
        : "";
      const m = L.marker([d.lat, d.lng], {
        title: `${name}${on ? ` · ${t("setup.depot.active")}` : ""}${names.length ? ` · ${t("tj.base", { list: names.join(", ") })}` : ""} · ${t("setup.depot.hint")}`,
        draggable: !adding,
        autoPan: true,
        keyboard: true,
        zIndexOffset: on ? 600 : 400,
        icon: L.divIcon({
          className: "",
          iconSize: [0, 0],
          html: `<div class="pin pin-depot${on ? "" : " is-off"}" data-depot="${esc(d.id)}" data-based="${esc(based.map((v) => v.name).join(" "))}">${dots}<span class="plate"><img src="${depotUrl}" alt="" draggable="false"/></span><span class="pin-name">${esc(name)}</span></div>`,
        }),
      }).addTo(layer);
      m.on("dragend", () => {
        const ll = m.getLatLng();
        if (inBase({ lat: ll.lat, lng: ll.lng })) moveDepot(defaults?.map, d.id, ll);
        else m.setLatLng([d.lat, d.lng]);
      });
      if (!on) m.on("click", () => setActiveDepot(d.id));
    }
  }, [depots, active, adding, defaults, sim.vehicles, t]);

  // ---- clicks on the map: add-depot mode places a depot (Esc cancels); otherwise a click picks
  // a place (pick marker + place card; while the add-container form is open it moves its point)
  useEffect(() => {
    elRef.current?.classList.toggle("is-adding", adding);
    pickClick.current = (ll) => {
      if (!inBase({ lat: ll.lat, lng: ll.lng })) return;
      const at = round6(ll);
      setCard((c) => (c?.kind === "add" ? { ...c, at } : { kind: "place", at }));
    };
    if (!adding) {
      mapClick.current = null;
      return;
    }
    mapClick.current = (ll) => {
      if (!inBase({ lat: ll.lat, lng: ll.lng })) return;
      addDepot(defaults?.map, ll, (n) => t("setup.depot.newName", { n }));
      setAdding(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAdding(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [adding, defaults, t]);

  // ---- the pick marker: a draggable pin at the place the card is about
  const pickAt = card && (card.kind === "place" || card.kind === "add") ? card.at : null;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!pickAt) {
      pickRef.current?.remove();
      pickRef.current = null;
      return;
    }
    let m = pickRef.current;
    if (!m) {
      m = L.marker(toLL(pickAt), {
        draggable: true,
        autoPan: true,
        keyboard: false,
        title: t("tj.pick"),
        zIndexOffset: 1500,
        icon: L.divIcon({ className: "", iconSize: [0, 0], html: `<div class="tj-pick" data-pick><span></span></div>` }),
      }).addTo(map);
      const marker = m;
      marker.on("dragend", () => {
        const ll = marker.getLatLng();
        const c = cardNow.current;
        if (!c || (c.kind !== "place" && c.kind !== "add")) return;
        if (!inBase({ lat: ll.lat, lng: ll.lng })) {
          marker.setLatLng(toLL(c.at));
          return;
        }
        setCard({ ...c, at: round6(ll) });
      });
      pickRef.current = m;
    } else if (!m.getLatLng().equals(toLL(pickAt))) {
      m.setLatLng(toLL(pickAt));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickAt?.lat, pickAt?.lng]);

  // ---- side card: the new container opens once the planner's answer has it; a container that
  // left the page closes; Escape closes (unless a popover inside took it); focus moves into it
  useEffect(() => {
    if (card?.kind === "pending" && sim.nodeById.has(card.id)) setCard({ kind: "site", id: card.id });
    else if (card?.kind === "site" && !sim.nodeById.has(card.id)) setCard(null);
  }, [card, sim.nodeById]);
  useEffect(() => {
    setSlow(false);
    if (card?.kind !== "pending") return;
    const id = window.setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(id);
  }, [card]);
  const closeCard = () => {
    const had = !!cardRef.current?.contains(document.activeElement);
    setCard(null);
    if (had) elRef.current?.focus({ preventScroll: true });
  };
  const closeRef = useRef(closeCard);
  closeRef.current = closeCard;
  const open = !!card;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !e.isComposing && !mapClick.current) closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const cardKey = card ? `${card.kind}:${"id" in card ? card.id : ""}` : "";
  useEffect(() => {
    const el = cardRef.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  }, [cardKey]);
  useEffect(applyDrag, [card, tab, ver]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- search: fly to the place, drop the pick marker there and open its card
  const pick = (p: { lat: number; lng: number; label: string }) => {
    const at = round6(p);
    mapRef.current?.flyTo(toLL(at), PICK_ZOOM, { animate: !reduceMotion(), duration: 0.6 });
    setCard((c) => (c?.kind === "add" ? { ...c, at, label: p.label } : { kind: "place", at, label: p.label }));
    setSearchOpen(false);
  };
  useEffect(() => {
    if (searchOpen) searchRowRef.current?.querySelector("input")?.focus();
  }, [searchOpen]);

  // ---- hover: highlight without rebuilding (rebuilding under the pointer would loop mouseover/out)
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    el.querySelectorAll("[data-id]").forEach((n) => n.classList.toggle("is-lit", n.getAttribute("data-id") === hover));
    el.classList.toggle("has-hover", hover !== null);
  }, [hover, ver]);

  // ---- vehicle highlight
  useEffect(applyLit, [lit, ver]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- trucks: one marker per vehicle, placed every frame from the shared simulation clock.
  // Driving trucks are spread in screen pixels so they never overlap; a truck collecting stands
  // up and to the right of its bin (the site's name stays readable); idle and finished ones park
  // in a neat row under their home depot (more than PARK_MAX: one "+N" badge).
  useEffect(() => {
    const map = mapRef.current;
    const layer = truckLayerRef.current;
    if (!map || !layer || !sim.depot) return;
    layer.clearLayers();
    const vehicles = sim.vehicles;
    const paths = vehicles.map((v) => pathsFor(sim, v, roads));
    const markers = vehicles.map((v) => {
      const home = v.depot ?? sim.depot!;
      const m = L.marker([home.lat, home.lng], {
        interactive: true,
        keyboard: false,
        title: t("tj.truck", { v: vehicleLabel(v.name, t) }),
        // under the container pins and depots: a truck at a site must not take the pin's click
        zIndexOffset: -5000,
        icon: L.divIcon({ className: "", iconSize: [0, 0], html: truckHtml(v) }),
      }).addTo(layer);
      m.on("mouseover", () => setHoverVehicle(v.name));
      m.on("mouseout", () => setHoverVehicle(null));
      m.on("click", () => toggleFocusVehicle(v.name));
      return m;
    });
    const badges = new Map<string, L.Marker>();
    const badge = (key: string) => {
      let m = badges.get(key);
      if (!m) {
        m = L.marker(toLL(depot ?? sim.depot!), { interactive: false, keyboard: false, zIndexOffset: 1100, icon: L.divIcon({ className: "", iconSize: [0, 0], html: `<div class="st-more"></div>` }) }).addTo(layer);
        badges.set(key, m);
      }
      return m;
    };
    const elOf = (m: L.Marker) => m.getElement()?.firstElementChild as HTMLElement | null;
    const west = vehicles.map(() => false);

    const place = (tm: number) => {
      const size = map.getSize();
      const tw = size.x <= 560 ? 38 : 52; // truck sprite width (index.css --truck, container query)
      const minDist = Math.max(34, tw * 0.9);
      const driving: { i: number; x: number; y: number }[] = [];
      const loading: { i: number; x: number; y: number }[] = [];
      const atSite = new Map<string, number>(); // trucks collecting at a site so far
      const parked = new Map<string, { at: LatLng; idx: number[] }>();
      vehicles.forEach((v, i) => {
        const home = v.depot ?? sim.depot!;
        const homeLL = { lat: home.lat, lng: home.lng };
        const now = v.idle ? null : vehicleAt(v.timeline, tm);
        if (!now || now.status === "idle" || now.status === "finished") {
          const g = parked.get(home.id) ?? { at: homeLL, idx: [] };
          g.idx.push(i);
          parked.set(home.id, g);
          return;
        }
        const { at, heading } = positionAt(now, homeLL, paths[i]);
        if (now.status === "service" && now.stopId) {
          // collecting: beside its bin, up and to the right, a row when several collect there
          const site = sim.coords.get(now.stopId) ?? at;
          const pt = map.latLngToContainerPoint(toLL(site));
          const k = atSite.get(now.stopId) ?? 0;
          atSite.set(now.stopId, k + 1);
          loading.push({ i, x: pt.x + tw * 1.15 + k * tw * 0.92, y: pt.y - tw * 0.32 });
          return;
        }
        const pt = map.latLngToContainerPoint(toLL(at));
        if (heading) west[i] = heading.lng < at.lng - 1e-7;
        driving.push({ i, x: pt.x, y: pt.y });
      });

      // parking rows under each depot
      const fixed: { x: number; y: number }[] = [];
      const usedBadges = new Set<string>();
      for (const [key, g] of parked) {
        const c = map.latLngToContainerPoint(toLL(g.at));
        const slots = parkingSlots(g.idx.length, PARK_GAP, PARK_MAX).map((s) => ({ x: c.x + s.x, y: c.y + s.y + PARK_DROP }));
        g.idx.forEach((i, k) => {
          const el = elOf(markers[i]);
          const slot = slots[k];
          el?.classList.toggle("st-hidden", !slot);
          el?.classList.add("st-parked");
          el?.classList.remove("st-loading", "is-west");
          if (slot) {
            fixed.push(slot);
            markers[i].setLatLng(map.containerPointToLatLng([slot.x, slot.y]));
          }
        });
        const over = g.idx.length - slots.length;
        if (over > 0) {
          usedBadges.add(key);
          const right = Math.max(...slots.filter((s) => s.y === slots[0].y).map((s) => s.x));
          const m = badge(key);
          m.setLatLng(map.containerPointToLatLng([right + PARK_GAP, slots[0].y - tw * 0.25]));
          const el = elOf(m);
          if (el) {
            el.textContent = `+${over}`;
            el.title = t("st.more", { n: String(over) });
          }
        }
      }
      for (const [key, m] of badges) {
        if (!usedBadges.has(key)) {
          m.remove();
          badges.delete(key);
        }
      }

      // collecting trucks: fanned out only if trucks of two nearby sites would touch
      const lp = spread(loading, minDist);
      loading.forEach((mv, k) => {
        const el = elOf(markers[mv.i]);
        el?.classList.remove("st-parked", "st-hidden", "is-west");
        el?.classList.add("st-loading");
        markers[mv.i].setLatLng(map.containerPointToLatLng([lp[k].x, lp[k].y]));
      });
      // driving trucks: fan out the ones that would overlap, keep them off the parked and
      // collecting ones
      const pts = spread(driving, minDist);
      keepClear(pts, [...fixed, ...lp], minDist * 0.85);
      driving.forEach((mv, k) => {
        const el = elOf(markers[mv.i]);
        el?.classList.remove("st-parked", "st-hidden", "st-loading");
        el?.classList.toggle("is-west", west[mv.i]);
        markers[mv.i].setLatLng(map.containerPointToLatLng([pts[k].x, pts[k].y]));
      });
    };

    // one frame loop; it only works when the clock moved (paused: frozen) or the view changed
    let dirty = true;
    let lastT = Number.NaN;
    const markDirty = () => {
      dirty = true;
    };
    map.on("zoomend moveend resize viewreset", markDirty);
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = simMinutes();
      if (now === lastT && !dirty) return;
      lastT = now;
      dirty = false;
      place(cycleTime(now, sim.timelines));
    };
    tick();
    applyLit();
    return () => {
      cancelAnimationFrame(raf);
      map.off("zoomend moveend resize viewreset", markDirty);
      setHoverVehicle(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, roads, t]);

  if (!active) {
    return <p className="rounded-lg border border-dashed p-4 text-[13px] text-muted">{t("map.street.noData")}</p>;
  }

  const notShown = [...missing.map((id) => t("map.street.noLatLng", { id })), ...outside.map((id) => t("map.street.outside", { id }))];
  const noRoute = roads ? placed.filter((n) => !routeOf(n.id)).map((n) => t("map.street.noRoute", { id: n.id })) : [];
  const distList: string[] = []; // FARAD: no road distances

  let body: ReactNode = null;
  if (card?.kind === "place") {
    body = <PlaceCard at={card.at} label={card.label} onClose={closeCard} onAddContainer={() => setCard({ kind: "add", at: card.at, label: card.label })} />;
  } else if (card?.kind === "add") {
    body = (
      <AddContainerForm
        at={card.at}
        label={card.label}
        onDone={(id) => {
          userEdit.current = performance.now();
          setCard({ kind: "pending", id });
        }}
        onCancel={() => setCard({ kind: "place", at: card.at, label: card.label })}
      />
    );
  } else if (card?.kind === "pending") {
    body = (
      <p role="status" className={cn("flex items-start gap-2 pr-7 text-[12.5px]", slow ? "text-warn" : "text-ink-2")} data-tj-pending={card.id}>
        {!slow && <LoaderCircle className="mt-0.5 size-3.5 shrink-0 animate-spin text-muted motion-reduce:animate-none" aria-hidden />}
        {t(slow ? "tj.pendingSlow" : "tj.pending", { id: card.id })}
      </p>
    );
  } else if (card?.kind === "site") {
    body = (
      <>
        <SiteCard siteId={card.id} sim={sim} onClose={closeCard} />
        {rowsTabOf(tab) && <p className="mt-2 border-t pt-2 text-[11px] text-muted" data-tj-drag-hint>{t("tj.dragHint", { id: card.id })}</p>}
      </>
    );
  }

  // FARAD: no address search, place cards, map-added containers or site advice (they use road distances)
  if (card && card.kind !== "pending") body = null;
  const search = (cls?: string) => (false ? <AddressSearch onPick={pick} className={cls} /> : null);

  return (
    <figure className="flex h-full min-h-0 flex-col @container">
      <div className="mb-2 flex items-center gap-1.5">
        <div className="hidden">
          <SetupPanel
            map={defaults?.map}
            open={setupOpen}
            onOpenChange={setSetupOpen}
            tab={setupTab}
            onTab={setSetupTab}
            onAddDepot={() => {
              setSetupOpen(false);
              setCard(null);
              setAdding(true);
            }}
          />
        </div>
        {!fullscreen && (
          <div className="hidden min-w-0 flex-1 @[520px]:block" data-tj-search="inline">
            {search("max-w-[300px]")}
          </div>
        )}
        <div className={cn("flex-1", !fullscreen && "@[520px]:hidden")} />
        {!fullscreen && (
          <button
            onClick={() => setSearchOpen((o) => !o)}
            className={cn("map-tool @[520px]:hidden", searchOpen && "text-ink")}
            aria-label={t(searchOpen ? "tj.searchClose" : "tj.search")}
            aria-expanded={searchOpen}
            title={t(searchOpen ? "tj.searchClose" : "tj.search")}
            data-tj-search-toggle
          >
            {searchOpen ? <X className="size-3.5" /> : <Search className="size-3.5" />}
          </button>
        )}
        <button onClick={() => fit()} className="map-tool shrink-0" aria-label={t("map.street.recenter")} title={t("map.street.recenter")}>
          <Crosshair className="size-3.5" />
        </button>
        <button onClick={togglePaused} className="map-tool shrink-0" aria-label={paused ? t("map.play") : t("map.pause")} title={paused ? t("map.play") : t("map.pause")}>
          {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
        </button>
        <div role="radiogroup" aria-label={t("map.street.roads")} className="hidden">
          {[false].map((on) => (
            <button
              key={String(on)}
              role="radio"
              aria-checked={roads === on}
              onClick={() => setRoads(on)}
              className={cn("h-6 rounded-[5px] px-2 transition-colors", roads === on ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}
            >
              {t(on ? "map.street.roads" : "map.street.straight")}
            </button>
          ))}
        </div>
      </div>
      {(fullscreen || searchOpen) && (
        <div ref={searchRowRef} className={cn("mb-2", !fullscreen && "@[520px]:hidden")} data-tj-search="row">
          {search("w-full")}
        </div>
      )}
      <div className="street-frame relative">
        <div className="relative">
          <div
            ref={elRef}
            role="region"
            aria-label={`${t("map.tab.street")} (${depotName}): ${placed.map((n) => `${n.id} ${fmt(n.trip)} min${km(n.id) ? `, ${km(n.id)}` : ""}`).join("; ")}`}
            className="street-leaflet relative z-0 aspect-[4/3] w-full overflow-hidden rounded-lg border"
          />
          {adding && (
            <div
              className="absolute inset-x-0 top-2 z-[2] flex justify-center px-12"
              data-add-hint
            >
              <div
                role="status"
                className="flex items-center gap-2 rounded-full bg-ink py-1 pr-1 pl-3 text-[12px] font-medium text-bg shadow-float"
              >
                {t("setup.depot.addHint")}
                <button
                  onClick={() => setAdding(false)}
                  className="inline-flex h-6 items-center gap-1 rounded-full bg-bg/15 px-2 text-[11.5px] hover:bg-bg/25"
                >
                  <X className="size-3" /> {t("setup.depot.cancel")}
                </button>
              </div>
            </div>
          )}
          <NowLegs sim={sim} root={elRef} ver={ver} />
        </div>
        {card && (
          <section
            ref={cardRef}
            tabIndex={-1}
            role="region"
            aria-label={t("tj.card")}
            data-side-card={card.kind}
            className="tj-card scroll-thin absolute top-2 left-2 z-[3] max-h-[calc(100%-16px)] w-[calc(100%-16px)] max-w-[320px] overflow-y-auto rounded-lg bg-surface p-3 text-[12.5px] shadow-float outline-none"
          >
            {/* the place card, the form and the container card bring their own close button */}
            {card.kind === "pending" && (
              <button onClick={closeCard} className="tj-card-x" aria-label={t("tj.close")} title={t("tj.close")} data-side-card-close>
                <X className="size-3.5" />
              </button>
            )}
            {body}
          </section>
        )}
      </div>
      {/* compact: actions and warnings stay visible, the explanations fold into "About this map" */}
      <figcaption className="mt-1.5 space-y-1 text-[11.5px] text-muted">
        <DispatchBar sim={sim} />
        {notShown.length + noRoute.length > 0 && <p className="font-medium text-warn">{t("map.street.missing", { list: [...notShown, ...noRoute].join(", ") })}</p>}
        <details className="map-notes" data-map-notes>
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-sm font-medium text-muted outline-none select-none hover:text-ink focus-visible:ring-2 focus-visible:ring-[var(--ring)] [&::-webkit-details-marker]:hidden">
            <Info className="size-3.5" aria-hidden />
            {t("map.notes")}
          </summary>
          <div className="mt-1 space-y-1">
            {roads && distList.length > 0 && <p className="text-ink-2">{t("map.street.dist", { list: distList.join(" · ") })}</p>}
            <p>{t(roads ? "map.street.noteRoads" : "map.street.note")}</p>
            {sim.vehicles.length > 0 && <p data-tj-note>{t("tj.ways")}</p>}
            {rowsTabOf(tab) && <p data-tj-pick-hint>{t("tj.pickHint")}</p>}
            {sim.vehicles.length > 0 && (
              <p data-st-sim>
                {sim.idle.length > 0 && ` ${t("veh.idleCount", { n: String(sim.idle.length) })}.`}
              </p>
            )}
          </div>
        </details>
      </figcaption>
    </figure>
  );
}

/** The current leg of every moving vehicle drawn thicker: follows the shared clock at a low
 *  rate, so the street map itself does not re-render with the clock. */
function NowLegs({ sim, root, ver }: { sim: SimRuns; root: RefObject<HTMLDivElement | null>; ver: number }) {
  const now = useSimMinutes(2);
  const tm = cycleTime(now, sim.timelines);
  const key = sim.vehicles
    .map((v) => {
      if (v.idle) return "";
      const at = vehicleAt(v.timeline, tm);
      return (at.status === "out" || at.status === "back") && at.stopId ? `${v.name}\u0000${at.stopId}\u0000${at.status}` : "";
    })
    .filter(Boolean)
    .join("\u0001");
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    el.querySelectorAll(".tj-way.is-now").forEach((n) => n.classList.remove("is-now"));
    if (!key) return;
    for (const part of key.split("\u0001")) {
      const [v, id, dir] = part.split("\u0000");
      el.querySelectorAll(`.tj-way[data-vehicle="${CSS.escape(v)}"][data-id="${CSS.escape(id)}"][data-dir="${dir}"]`).forEach((n) => n.classList.add("is-now"));
    }
  }, [key, ver, root]);
  return null;
}
