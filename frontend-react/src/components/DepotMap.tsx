// The depot map: depot in the centre, one spoke per site. Spoke length is proportional to the
// site's round trip in minutes (guide rings mark the scale), node size to its load, a red ring
// marks urgent sites. It is a schematic, not geography.
import { useEffect, useMemo, useRef, useState } from "react";
import { fmt } from "@/lib/model";
import { setHover, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export type NodeState = "run" | "v2" | "done" | "wait";

export interface MapSite {
  id: string;
  name?: string;
  load_kg: number;
  round_trip_min: number;
  urgent: boolean;
  state: NodeState;
  order?: number; // stop number within its vehicle's run
  vehicle?: string; // fleet: which vehicle (for the stop badge colour)
}

const SIZE = 420;
const C = SIZE / 2;
const R_MAX = 172;
const DEPOT = 17;

interface Geo {
  a: number; // angle (radians)
  r: number; // spoke length
  n: number; // node radius
}

function niceStep(max: number): number {
  for (const s of [5, 10, 15, 20, 30, 60, 120]) if (max / s <= 4) return s;
  return Math.ceil(max / 4 / 60) * 60;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Glide every node from where it was to where it should be (or jump with reduced motion). */
function useTween(target: Record<string, Geo>, ms = 520): Record<string, Geo> {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  const raf = useRef(0);
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    if (prefersReducedMotion()) {
      from.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const origin = from.current;
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const k = ease(t);
      const out: Record<string, Geo> = {};
      for (const [id, g] of Object.entries(target)) {
        const o = origin[id] ?? { a: g.a, r: 0, n: 0 };
        let da = g.a - o.a;
        if (da > Math.PI) da -= 2 * Math.PI;
        if (da < -Math.PI) da += 2 * Math.PI;
        out[id] = { a: o.a + da * k, r: o.r + (g.r - o.r) * k, n: o.n + (g.n - o.n) * k };
      }
      from.current = out;
      setShown(out);
      if (t < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(target)]);
  return shown;
}

const STROKE: Record<NodeState, string> = {
  run: "var(--run)",
  v2: "var(--v2)",
  done: "var(--done)",
  wait: "var(--waiting)",
};

export function DepotMap({ sites, fleet = false, timeLimit }: { sites: MapSite[]; fleet?: boolean; timeLimit?: number }) {
  const hover = useStore((s) => s.hover);
  const detailed = useStore((s) => s.detailed);
  const sorted = useMemo(() => [...sites].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0)), [sites]);
  const maxTrip = Math.max(10, ...sorted.map((s) => s.round_trip_min));
  const step = niceStep(maxTrip);
  const ringMax = Math.ceil(maxTrip / step) * step;
  const k = R_MAX / ringMax;
  const maxLoad = Math.max(1, ...sorted.map((s) => s.load_kg));

  const target = useMemo(() => {
    const out: Record<string, Geo> = {};
    const n = sorted.length || 1;
    const start = n === 4 ? -0.75 * Math.PI : -0.5 * Math.PI;
    sorted.forEach((s, i) => {
      const node = 9 + 11 * Math.sqrt(s.load_kg / maxLoad);
      out[s.id] = {
        a: start + (i * 2 * Math.PI) / n,
        // very short trips keep a minimum distance so the node never covers the depot
        r: Math.max(DEPOT * 1.42 + node + 6, s.round_trip_min * k),
        n: node,
      };
    });
    return out;
  }, [sorted, k, maxLoad]);
  const geo = useTween(target);

  const rings: number[] = [];
  for (let m = step; m <= ringMax; m += step) rings.push(m);
  // Ring labels sit between the first two spokes, where no spoke label can cover them.
  const count = sorted.length || 1;
  const first = count === 4 ? -0.75 * Math.PI : -0.5 * Math.PI;
  const labelA = count >= 2 ? first + Math.PI / count : first + Math.PI / 4;
  const ringLabel = (r: number) => [C + Math.cos(labelA) * r, C + Math.sin(labelA) * r] as const;
  const showLimit = detailed && timeLimit !== undefined && timeLimit > 0 && timeLimit <= ringMax * 1.15;

  const pos = (g: Geo, r = g.r) => [C + Math.cos(g.a) * r, C + Math.sin(g.a) * r] as const;

  // Draw waiting spokes first, then collected, then the run on top.
  const layer = (s: MapSite) => (s.state === "wait" ? 0 : s.state === "done" ? 1 : 2);
  const drawOrder = [...sorted].sort((x, y) => layer(x) - layer(y) || (hover === x.id ? 1 : 0) - (hover === y.id ? 1 : 0));

  return (
    <figure className="flex h-full flex-col">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={`Depot map: ${sorted.map((s) => `${s.id} ${s.round_trip_min} min round trip, ${s.state === "wait" ? "waiting" : s.state === "done" ? "collected" : `stop ${s.order ?? ""}${s.vehicle ? ` of ${s.vehicle}` : ""}`}`).join("; ")}`}
        className="mx-auto block aspect-square w-full max-w-[440px] select-none"
      >
        {rings.map((m) => (
          <g key={m}>
            <circle cx={C} cy={C} r={m * k} fill="none" stroke="var(--border)" strokeWidth={1} strokeDasharray={m === ringMax ? undefined : "2 4"} />
            <text
              x={ringLabel(m * k)[0]}
              y={ringLabel(m * k)[1] + 4}
              textAnchor="middle"
              className="fill-muted-foreground text-[10px]"
              paintOrder="stroke"
              stroke="var(--card)"
              strokeWidth={4}
            >
              {m} min
            </text>
          </g>
        ))}
        {showLimit && (
          <g>
            <circle cx={C} cy={C} r={timeLimit! * k} fill="none" stroke="var(--warn)" strokeOpacity={0.8} strokeWidth={1.3} strokeDasharray="1 3" />
            <text
              x={C + Math.cos(labelA + Math.PI) * timeLimit! * k}
              y={C + Math.sin(labelA + Math.PI) * timeLimit! * k + 4}
              textAnchor="middle"
              className="text-[10px] font-semibold"
              fill="var(--warn)"
              paintOrder="stroke"
              stroke="var(--card)"
              strokeWidth={4}
            >
              limit {fmt(timeLimit)} min
            </text>
          </g>
        )}

        {drawOrder.map((s) => {
          const g = geo[s.id];
          if (!g) return null;
          const [x0, y0] = pos(g, DEPOT);
          const [x1, y1] = pos(g, Math.max(DEPOT, g.r - g.n));
          const lit = hover === s.id;
          const stroke = STROKE[s.state];
          const dash = s.state === "wait" ? "3 5" : s.state === "v2" ? "7 4" : undefined;
          const w = s.state === "wait" ? 1.5 : 3;
          return (
            <line
              key={`l-${s.id}`}
              className="map-spoke"
              x1={x0}
              y1={y0}
              x2={x1}
              y2={y1}
              stroke={stroke}
              strokeWidth={lit ? w + 1.5 : w}
              strokeDasharray={dash}
              strokeLinecap="round"
              opacity={s.state === "done" ? 0.55 : 1}
            />
          );
        })}

        {/* minutes on the spokes of the run (all spokes in detailed view, or the one pointed at) */}
        {drawOrder.map((s) => {
          const g = geo[s.id];
          if (!g) return null;
          const show = hover === s.id || (detailed ? true : s.state === "run" || s.state === "v2");
          if (!show) return null;
          const [mx, my] = pos(g, (DEPOT + g.r - g.n) / 2 + 4);
          const nx = -Math.sin(g.a) * 11;
          const ny = Math.cos(g.a) * 11;
          return (
            <text
              key={`t-${s.id}`}
              x={mx + nx}
              y={my + ny + 4}
              textAnchor="middle"
              className={cn("text-[11px] font-semibold", s.state === "wait" || s.state === "done" ? "fill-muted-foreground" : "")}
              fill={s.state === "v2" ? "var(--v2)" : s.state === "run" ? "var(--run-strong)" : undefined}
              paintOrder="stroke"
              stroke="var(--card)"
              strokeWidth={4}
            >
              {fmt(s.round_trip_min)} min
            </text>
          );
        })}

        {/* depot */}
        <rect x={C - DEPOT} y={C - DEPOT} width={DEPOT * 2} height={DEPOT * 2} rx={8} fill="var(--done)" />
        <text x={C} y={C + 4} textAnchor="middle" className="fill-white text-[10px] font-semibold tracking-wide">
          Depot
        </text>

        {drawOrder.map((s) => {
          const g = geo[s.id];
          if (!g) return null;
          const [x, y] = pos(g);
          const lit = hover === s.id;
          const fill = s.state === "wait" ? "var(--card)" : STROKE[s.state];
          const text = s.state === "wait" ? "var(--foreground)" : "#fff";
          const badge = s.order !== undefined && s.state !== "wait";
          const [bx, by] = [x + g.n * 0.78, y - g.n * 0.78];
          return (
            <g
              key={`n-${s.id}`}
              className="map-node cursor-default"
              onMouseEnter={() => setHover(s.id)}
              onMouseLeave={() => setHover(null)}
            >
              <title>
                {`${s.id}${s.name ? ` ${s.name}` : ""}: ${fmt(s.load_kg)} kg, ${fmt(s.round_trip_min)} min round trip${s.urgent ? ", urgent" : ""}; ${
                  s.state === "wait" ? "waiting" : s.state === "done" ? "collected" : `stop ${s.order}${fleet && s.vehicle ? ` of ${s.vehicle}` : ""}`
                }`}
              </title>
              {lit && <circle cx={x} cy={y} r={g.n + 9} fill="var(--foreground)" opacity={0.07} />}
              {s.urgent && <circle cx={x} cy={y} r={g.n + 4.5} fill="none" stroke="var(--urgent)" strokeWidth={2.2} />}
              <circle
                cx={x}
                cy={y}
                r={g.n}
                fill={fill}
                stroke={s.state === "wait" ? "var(--waiting)" : fill}
                strokeWidth={s.state === "wait" ? 1.5 : 0}
              />
              <text x={x} y={y + 4.5} textAnchor="middle" fill={text} className="text-[13px] font-semibold">
                {s.id}
              </text>
              {badge && (
                <g>
                  <circle cx={bx} cy={by} r={8} fill="var(--card)" stroke={STROKE[s.state]} strokeWidth={1.5} />
                  <text x={bx} y={by + 3.5} textAnchor="middle" className="text-[10px] font-semibold" fill={s.state === "done" ? "var(--done)" : STROKE[s.state]}>
                    {s.state === "done" ? "✓" : s.order}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 space-y-1.5 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          {fleet ? (
            <>
              <Legend line="var(--run)">V1 run</Legend>
              <Legend line="var(--v2)" dash>
                V2 run
              </Legend>
            </>
          ) : (
            <Legend dot="var(--run)">In this run</Legend>
          )}
          <Legend dot="var(--card)" ring="var(--waiting)">
            Waiting
          </Legend>
          <Legend dot="var(--done)">Collected</Legend>
          <Legend dot="transparent" ring="var(--urgent)">
            Urgent
          </Legend>
          <span>Circle size = load</span>
          {showLimit && (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full border border-dotted border-warn" />
              Time limit: a site beyond this ring never fits
            </span>
          )}
        </div>
        <p>Schematic: line length = round trip from the depot, not geography.</p>
      </figcaption>
    </figure>
  );
}

function Legend({ children, dot, ring, line, dash }: { children: string; dot?: string; ring?: string; line?: string; dash?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {line ? (
        <svg width="18" height="6" aria-hidden>
          <line x1="1" y1="3" x2="17" y2="3" stroke={line} strokeWidth="2.5" strokeDasharray={dash ? "5 3" : undefined} strokeLinecap="round" />
        </svg>
      ) : (
        <span className="inline-block size-2.5 rounded-full" style={{ background: dot, boxShadow: ring ? `0 0 0 1.5px ${ring}` : undefined }} />
      )}
      {children}
    </span>
  );
}
