// "Campus map": the same plan drawn over the campus. The case gives only round-trip times, so
// every site position here is ASSUMED (evenly spread around the depot, farther for longer round
// trips). Lines are straight from the depot and labelled with the row's round_trip_min — no road
// routing, no distances. Online it shows OpenStreetMap tiles; offline, or if a tile fails, it
// falls back by itself to a plain campus sketch (a grid) with the same lines and labels.
import { useEffect, useMemo, useState } from "react";
import { DepotMap, type MapSite, type NodeState } from "@/components/DepotMap";
import { fmt } from "@/lib/model";
import { setHover, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const SIZE = 420;
const C = SIZE / 2;
const Z = 17; // tile zoom; ~0.75 m per pixel at Astana's latitude
const DEPOT = { lat: 51.08909, lng: 71.42158 }; // assumed depot: Astana IT University campus (EXPO)
const STROKE: Record<NodeState, string> = { run: "var(--run)", v2: "var(--v2)", done: "var(--done)", wait: "var(--muted-foreground)" };

function world(lat: number, lng: number) {
  const n = 256 * 2 ** Z;
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
}

const TILE_TIMEOUT_MS = 6000; // tiles that neither load nor fail (a stalled network) also mean "offline"

function useTiles() {
  const [failed, setFailed] = useState(typeof navigator !== "undefined" && !navigator.onLine);
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    const off = () => setFailed(true);
    addEventListener("offline", off);
    return () => removeEventListener("offline", off);
  }, []);
  useEffect(() => {
    if (failed || loaded > 0) return;
    const t = setTimeout(() => setFailed(true), TILE_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [failed, loaded]);
  const tiles = useMemo(() => {
    const d = world(DEPOT.lat, DEPOT.lng);
    const x0 = d.x - C;
    const y0 = d.y - C;
    const out: { key: string; src: string; left: number; top: number }[] = [];
    for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + SIZE) / 256); tx++)
      for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + SIZE) / 256); ty++)
        out.push({ key: `${tx}-${ty}`, src: `https://tile.openstreetmap.org/${Z}/${tx}/${ty}.png`, left: tx * 256 - x0, top: ty * 256 - y0 });
    return out;
  }, []);
  return { tiles, failed, fail: () => setFailed(true), loadedOne: () => setLoaded((n) => n + 1) };
}

export function CampusMap({ sites }: { sites: MapSite[] }) {
  const hover = useStore((s) => s.hover);
  const { tiles, failed, fail, loadedOne } = useTiles();
  const sorted = useMemo(() => [...sites].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)), [sites]);
  const maxTrip = Math.max(10, ...sorted.map((s) => s.round_trip_min));
  const pos = useMemo(() => {
    const out: Record<string, { x: number; y: number }> = {};
    sorted.forEach((s, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, sorted.length);
      const r = 55 + (120 * s.round_trip_min) / maxTrip;
      out[s.id] = { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
    });
    return out;
  }, [sorted, maxTrip]);

  return (
    <div>
      <div className="relative mx-auto aspect-square w-full max-w-[420px] overflow-hidden rounded-lg border bg-[#f6f7f5]">
        <div className="absolute inset-0">
          {!failed ? (
            <div className="absolute inset-0" aria-hidden>
              {tiles.map((t) => (
                <img
                  key={t.key}
                  src={t.src}
                  alt=""
                  width={256}
                  height={256}
                  onError={fail}
                  onLoad={loadedOne}
                  className="absolute max-w-none opacity-80 grayscale-[35%]"
                  style={{ left: `${(t.left / SIZE) * 100}%`, top: `${(t.top / SIZE) * 100}%`, width: `${(256 / SIZE) * 100}%` }}
                />
              ))}
            </div>
          ) : null}
        </div>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 size-full" role="img" aria-label="Campus map with illustrative site positions">
          {failed && (
            <>
              <defs>
                <pattern id="campus-grid" width="30" height="30" patternUnits="userSpaceOnUse">
                  <path d="M 30 0 L 0 0 0 30" fill="none" stroke="var(--border)" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width={SIZE} height={SIZE} fill="url(#campus-grid)" />
              <rect x={60} y={70} width={110} height={60} rx={6} fill="var(--muted)" opacity={0.7} />
              <rect x={250} y={60} width={100} height={80} rx={6} fill="var(--muted)" opacity={0.7} />
              <rect x={70} y={280} width={120} height={70} rx={6} fill="var(--muted)" opacity={0.7} />
              <rect x={260} y={290} width={90} height={60} rx={6} fill="var(--muted)" opacity={0.7} />
            </>
          )}
          {sorted.map((s) => {
            const p = pos[s.id];
            const mx = (C + p.x) / 2;
            const my = (C + p.y) / 2;
            const hot = hover === s.id;
            return (
              <g key={`l-${s.id}`}>
                <line x1={C} y1={C} x2={p.x} y2={p.y} stroke={STROKE[s.state]} strokeWidth={hot ? 4 : s.state === "wait" ? 1.5 : 3} strokeDasharray={s.state === "v2" ? "7 5" : s.state === "wait" ? "3 4" : undefined} />
                <rect x={mx - 22} y={my - 10} width={44} height={20} rx={10} fill="var(--card)" stroke="var(--border)" />
                <text x={mx} y={my + 4} textAnchor="middle" className="text-[11px] font-semibold tabular-nums" fill="var(--foreground)">
                  {fmt(s.round_trip_min)} min
                </text>
              </g>
            );
          })}
          <rect x={C - 24} y={C - 12} width={48} height={24} rx={5} fill="var(--foreground)" />
          <text x={C} y={C + 4} textAnchor="middle" className="text-[10px] font-semibold" fill="var(--card)">
            Depot
          </text>
          {sorted.map((s) => {
            const p = pos[s.id];
            return (
              <g key={`n-${s.id}`} onMouseEnter={() => setHover(s.id)} onMouseLeave={() => setHover(null)} className="cursor-default">
                <circle cx={p.x} cy={p.y} r={15} fill={s.state === "wait" ? "var(--card)" : STROKE[s.state]} stroke={s.urgent ? "var(--urgent)" : STROKE[s.state]} strokeWidth={s.urgent ? 3 : 2} />
                <text x={p.x} y={p.y + 4.5} textAnchor="middle" className="text-[13px] font-bold" fill={s.state === "wait" ? "var(--foreground)" : "var(--card)"}>
                  {s.id}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Illustrative positions — the case gives only round-trip times. Straight lines from the depot; the label is the row's round trip.
        {failed ? " Offline sketch (map tiles not available)." : " Map data © OpenStreetMap contributors."}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- the map card's switch

const KEY = "farad.map-mode";

export function MapPanel({ sites, fleet = false, timeLimit }: { sites: MapSite[]; fleet?: boolean; timeLimit?: number }) {
  const [mode, setMode] = useState<"depot" | "campus">(() => (localStorage.getItem(KEY) === "campus" ? "campus" : "depot"));
  const pick = (m: "depot" | "campus") => {
    setMode(m);
    localStorage.setItem(KEY, m);
  };
  return (
    <>
      <div className="mb-1 flex items-center justify-between gap-2 text-sm">
        <div className="inline-flex rounded-md border p-0.5" role="tablist" aria-label="Map">
          {(["depot", "campus"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => pick(m)}
              className={cn("rounded px-2.5 py-1 text-sm font-medium", mode === m ? "bg-run-soft text-run-strong" : "text-muted-foreground hover:text-foreground")}
            >
              {m === "depot" ? "Depot map" : "Campus map"}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">{mode === "depot" ? "line length = round trip" : "positions assumed"}</span>
      </div>
      {mode === "depot" ? <DepotMap sites={sites} fleet={fleet} timeLimit={timeLimit} /> : <CampusMap sites={sites} />}
    </>
  );
}
