// Placeholder renderer for the map slot: an animated schematic of the depot.
// Depot in the centre; each site on its own spoke whose length is proportional to the
// round trip in minutes (rings every 5 or 10 min); circle size = load; the arc around a
// site = its fill level, red from 85 %. Trucks follow the shared run simulation (lib/sim.ts,
// lib/simClock.ts): depot → stop → depot → next stop, each stop timed by its row's round trip,
// at the same moment as the street map, the trip progress and the dock. Trucks that would sit
// on top of each other are fanned out; idle vehicles are one "+N idle" tag at the depot.
import { Pause, Play } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useMemo } from "react";
import { useT } from "@/i18n";
import { fmt } from "@/lib/model";
import { cycleTime, parkingSlots, spread, vehicleAt } from "@/lib/sim";
import { togglePaused, useClock, useRunReset, useSimMinutes } from "@/lib/simClock";
import { cn } from "@/lib/utils";
import { useSimRuns, type SimRuns } from "./simRuns";
import { vehicleLabel } from "./SetupPanel";
import type { MapModel, MapNode, MapRendererProps } from "./types";

const W = 420;
const C = W / 2;
const R_MAX = 172;
const PAD = 44; // room for site names on the left/right spokes

interface Placed extends MapNode {
  x: number;
  y: number;
  r: number;
  angle: number;
}

function layout(model: MapModel) {
  const nodes = [...model.nodes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const longest = Math.max(model.timeLimit || 0, ...nodes.map((n) => n.trip || 0), 5);
  const step = longest > 40 ? 10 : 5;
  const span = Math.ceil(longest / step) * step;
  const n = Math.max(nodes.length, 1);
  const placed: Placed[] = nodes.map((node, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n + (n === 2 ? Math.PI / 4 : 0);
    const dist = 26 + (Math.max(node.trip, 0) / span) * (R_MAX - 26);
    return {
      ...node,
      angle,
      x: C + Math.cos(angle) * dist,
      y: C + Math.sin(angle) * dist,
      r: Math.max(9, Math.min(21, 6 + Math.sqrt(Math.max(node.load, 0)) * 2.3)),
    };
  });
  const rings: { r: number; label: number }[] = [];
  for (let m = step; m <= span; m += step) rings.push({ r: 26 + (m / span) * (R_MAX - 26), label: m });
  // ring labels sit in the middle of the first gap between spokes, away from the sites
  const labelAngle = -Math.PI / 2 + Math.PI / n + (n === 2 ? Math.PI / 4 : 0);
  return { placed, rings, labelAngle };
}

const STROKE: Record<string, string> = { v1: "var(--v1)", v2: "var(--v2)", done: "var(--done)", wait: "var(--wait)" };

export function SchematicMap({ model, hover, onHover }: MapRendererProps) {
  const t = useT();
  const reduce = useReducedMotion();
  // the shared simulation clock: pause is shared with the other views (reduced motion: starts paused)
  const { paused } = useClock();
  const sim = useSimRuns(model);
  useRunReset(sim.runKey);
  const { placed, rings, labelAngle } = useMemo(
    () => layout({ ...model, nodes: sim.nodes }),
    [model, sim.nodes],
  ); // as dispatched
  const byId = useMemo(
    () => Object.fromEntries(placed.map((p) => [p.id, p])),
    [placed],
  );
  const hovered = hover ? byId[hover] : undefined;
  const animate = !reduce && !paused;

  return (
    <div className="relative">
      <svg viewBox={`${-PAD} 0 ${W + 2 * PAD} ${W}`} className="block h-auto w-full select-none" role="img" aria-label={t("map.title")}>
        <defs>
          <radialGradient id="depot-glow">
            <stop offset="0%" stopColor="var(--v1)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--v1)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* time rings */}
        {rings.map((ring, i) => (
          <g key={ring.label}>
            <motion.circle
              cx={C}
              cy={C}
              initial={false}
              animate={{ r: ring.r }}
              transition={{ type: "spring", stiffness: 120, damping: 22 }}
              fill="none"
              stroke="var(--map-grid)"
              strokeWidth={i === rings.length - 1 ? 1.25 : 1}
              strokeDasharray={i === rings.length - 1 ? undefined : "2 4"}
            />
            <motion.text
              initial={false}
              animate={{ x: C + Math.cos(labelAngle) * ring.r, y: C + Math.sin(labelAngle) * ring.r }}
              textAnchor="middle"
              dy="0.35em"
              className="num fill-faint text-[9px]"
              style={{ paintOrder: "stroke", stroke: "var(--surface)", strokeWidth: 4 }}
            >
              {t("map.ring", { n: ring.label })}
            </motion.text>
          </g>
        ))}
        <circle cx={C} cy={C} r={60} fill="url(#depot-glow)" />

        {/* spokes */}
        {placed.map((p) => {
          const tone = p.state;
          const active = !hover || hover === p.id;
          return (
            <motion.line
              key={`l-${p.id}`}
              x1={C}
              y1={C}
              initial={{ x2: C, y2: C }}
              animate={{ x2: p.x, y2: p.y, opacity: active ? 1 : 0.25 }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
              stroke={STROKE[tone]}
              strokeWidth={tone === "wait" ? 1.25 : 2.5}
              strokeLinecap="round"
              strokeDasharray={tone === "wait" ? "1 5" : tone === "v2" ? "7 5" : undefined}
              className={cn(tone === "v2" && animate && "dash-flow")}
            />
          );
        })}

        {/* hand-made routes of extra vehicles (simulation): thin dashed spokes in their colour,
            side by side when several share a site */}
        {sim.vehicles
          .filter((v) => v.manual)
          .map((v, k) => {
            const off = (k % 2 ? -1 : 1) * (2.5 + Math.floor(k / 2) * 2.5);
            return (
              <g key={`m-${v.name}`} data-vehicle={v.name} opacity={hover ? 0.4 : 0.9}>
                {v.run.stops.map((st) => {
                  const p = byId[st.id];
                  if (!p) return null;
                  const nx = -Math.sin(p.angle) * off;
                  const ny = Math.cos(p.angle) * off;
                  return <line key={st.id} x1={C + nx} y1={C + ny} x2={p.x + nx} y2={p.y + ny} stroke={v.colour} strokeWidth={1.5} strokeDasharray="3 4" strokeLinecap="round" />;
                })}
              </g>
            );
          })}

        {/* depot */}
        <g>
          <rect x={C - 15} y={C - 15} width={30} height={30} rx={9} fill="var(--ink)" />
          <path d={`M${C - 7} ${C + 1} L${C} ${C - 6} L${C + 7} ${C + 1} M${C - 5} ${C - 1} V${C + 7} H${C + 5} V${C - 1}`} fill="none" stroke="var(--bg)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
          <text x={C} y={C + 29} textAnchor="middle" className="fill-ink-2 text-[10px] font-semibold">
            {t("map.depot")}
          </text>
        </g>

        {/* sites */}
        {placed.map((p) => {
          const dim = hover && hover !== p.id;
          const ringR = p.r + 4.5;
          const circ = 2 * Math.PI * ringR;
          const fill = Math.max(0, Math.min(100, p.fill));
          const lx = Math.cos(p.angle) * (p.r + 16);
          const ly = Math.sin(p.angle) * (p.r + 16);
          return (
            <motion.g
              key={p.id}
              initial={{ x: C, y: C, opacity: 0 }}
              animate={{ x: p.x, y: p.y, opacity: dim ? 0.35 : 1 }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
              onMouseEnter={() => onHover(p.id)}
              onMouseLeave={() => onHover(null)}
              className="cursor-pointer"
            >
              {p.urgent && p.state === "wait" && animate && <circle r={p.r + 2} fill="none" stroke="var(--urgent)" strokeWidth={2} className="pulse-ring" />}
              <circle r={ringR + 6} fill="transparent" />
              {/* fill gauge */}
              <circle r={ringR} fill="none" stroke="var(--surface-3)" strokeWidth={2.5} />
              <motion.circle
                r={ringR}
                fill="none"
                stroke={p.urgent ? "var(--urgent)" : "var(--faint)"}
                strokeWidth={2.5}
                strokeLinecap="round"
                transform="rotate(-90)"
                strokeDasharray={circ}
                initial={{ strokeDashoffset: circ }}
                animate={{ strokeDashoffset: circ * (1 - fill / 100) }}
                transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
              />
              <motion.circle
                initial={false}
                animate={{ r: p.r }}
                fill={p.state === "wait" ? "var(--surface)" : STROKE[p.state]}
                stroke={p.state === "wait" ? "var(--line-2)" : "none"}
                strokeWidth={1.25}
              />
              <text textAnchor="middle" dy="0.35em" className={cn("num pointer-events-none text-[12px] font-bold", p.state === "wait" ? "fill-ink" : p.state === "done" ? "fill-bg" : "fill-white")}>
                {p.id}
              </text>
              {p.order !== undefined && p.state !== "wait" && (
                <g transform={`translate(${p.r * 0.78} ${-p.r * 0.78})`}>
                  <circle r={7} fill="var(--surface)" stroke={STROKE[p.state]} strokeWidth={1.5} />
                  <text textAnchor="middle" dy="0.35em" className="num pointer-events-none fill-ink text-[8.5px] font-bold">
                    {p.state === "done" ? "✓" : p.order}
                  </text>
                </g>
              )}
              <text
                x={lx}
                y={ly}
                textAnchor={Math.abs(Math.cos(p.angle)) < 0.3 ? "middle" : Math.cos(p.angle) > 0 ? "start" : "end"}
                dy={Math.sin(p.angle) > 0.3 ? "0.9em" : Math.sin(p.angle) < -0.3 ? "-0.2em" : "0.35em"}
                className="pointer-events-none fill-ink-2 text-[10px] font-medium"
              >
                {p.name.length > 16 ? `${p.name.slice(0, 15)}…` : p.name}
              </text>
            </motion.g>
          );
        })}

        {/* trucks (shared simulation) and the idle count */}
        <SimTrucks sim={sim} byId={byId} animate={animate} />
      </svg>

      <AnimatePresence>
        {hovered && (
          <motion.div
            key={hovered.id}
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute z-10 w-48 rounded-md bg-surface p-3 text-[12px] shadow-float"
            style={{
              left: `${Math.min(Math.max((hovered.x / W) * 100, 22), 78)}%`,
              top: `${(hovered.y / W) * 100}%`,
              transform: `translate(-50%, ${hovered.y > C ? "calc(-100% - 26px)" : "26px"})`,
            }}
          >
            <div className="flex items-center gap-2">
              <span className={cn("num inline-flex size-6 items-center justify-center rounded-full text-[11px] font-bold", hovered.state === "wait" ? "bg-surface-2 text-ink" : hovered.state === "done" ? "bg-done text-bg" : hovered.state === "v2" ? "bg-v2 text-white" : "bg-v1 text-white")}>
                {hovered.id}
              </span>
              <div className="min-w-0">
                <div className="truncate font-semibold">{hovered.name}</div>
                <div className="truncate text-[11px] text-muted">{hovered.material}</div>
              </div>
            </div>
            <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="text-muted">{t("map.fill")}</dt>
              <dd className={cn("num text-right font-medium", hovered.urgent && "text-urgent")}>{fmt(hovered.fill)} %</dd>
              <dt className="text-muted">{t("map.load")}</dt>
              <dd className="num text-right font-medium">{fmt(hovered.load)} {t("u.kg")}</dd>
              <dt className="text-muted">{t("map.trip")}</dt>
              <dd className="num text-right font-medium">{fmt(hovered.trip)} {t("u.min")}</dd>
            </dl>
            <div className="mt-2 border-t pt-2 text-[11.5px] font-medium text-ink-2">
              {hovered.state === "wait"
                ? t("map.state.wait")
                : hovered.state === "done"
                  ? t("map.state.done")
                  : hovered.vehicle && hovered.vehicle !== "Truck"
                    ? t(hovered.state === "v2" ? "map.state.v2" : "map.state.v1", { n: hovered.order ?? "" })
                    : t("map.state.run", { n: hovered.order ?? "" })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {sim.active.length > 0 && (
        <button
          onClick={togglePaused}
          aria-label={paused ? t("map.play") : t("map.pause")}
          title={paused ? t("map.play") : t("map.pause")}
          className="absolute right-0 bottom-0 inline-flex size-7 items-center justify-center rounded-full bg-surface-2 text-muted transition outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-v1"
        >
          {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
        </button>
      )}
    </div>
  );
}

/** Push moving points out of the parking places (fixed), so a truck leaving the depot never
 *  sits on a parked one. */
function keepClear(pts: { x: number; y: number }[], fixed: { x: number; y: number }[], min: number) {
  for (const p of pts) {
    for (const f of fixed) {
      const dx = p.x - f.x;
      const dy = p.y - f.y;
      const d = Math.hypot(dx, dy);
      if (d >= min) continue;
      if (d < 0.5) p.y = f.y + min;
      else {
        p.x = f.x + (dx / d) * min;
        p.y = f.y + (dy / d) * min;
      }
    }
  }
}

const PARK_MAX = 4; // finished trucks drawn above the depot; the rest is a "+N"

/** Every vehicle on the road at the clock's current minute: out along its spoke, collecting just
 *  inside the site (pulsing ring), back to the depot; finished runs park in a row above the
 *  depot; idle vehicles are one count tag under it. Re-renders on its own (15 fps), not the map. */
function SimTrucks({ sim, byId, animate }: { sim: SimRuns; byId: Record<string, Placed>; animate: boolean }) {
  const t = useT();
  const minutes = useSimMinutes(15);
  const tm = cycleTime(minutes, sim.timelines);

  const moving: { name: string; colour: string; x: number; y: number; west: boolean; loading: boolean }[] = [];
  const parked: { name: string; colour: string }[] = [];
  for (const v of sim.active) {
    const now = vehicleAt(v.timeline, tm);
    const p = now.stopId ? byId[now.stopId] : undefined;
    if (!p || !now.leg || now.status === "finished" || now.status === "idle") {
      parked.push({ name: v.name, colour: v.colour });
      continue;
    }
    const dx = p.x - C;
    const dy = p.y - C;
    let k: number;
    if (now.status === "out") k = now.frac;
    else if (now.status === "back") k = 1 - now.frac;
    else {
      const d = Math.hypot(dx, dy) || 1;
      k = Math.max(0, (d - p.r - 12) / d); // just inside the site circle, on its spoke
    }
    moving.push({ name: v.name, colour: v.colour, x: C + dx * k, y: C + dy * k, west: now.status === "back" ? dx > 0 : dx < 0, loading: now.status === "service" });
  }

  const slots = parkingSlots(parked.length, 20, PARK_MAX).map((s) => ({ x: C + s.x, y: C - 32 - (s.y - 44) }));
  const pts = spread(moving, 16);
  keepClear(pts, slots, 15);
  const overflow = parked.length - slots.length;
  const idle = sim.idle;
  const idleText = t("st.idleTag", { n: String(idle.length) });
  const dotsW = Math.min(4, idle.length) * 4 + 4;
  const idleW = idleText.length * 5.6 + 12 + dotsW;

  return (
    <g data-sim-trucks>
      {parked.slice(0, slots.length).map((v, i) => (
        <g key={`p-${v.name}`} transform={`translate(${slots[i].x} ${slots[i].y}) scale(0.85)`} data-vehicle={v.name}>
          <TruckGlyph color={v.colour} />
        </g>
      ))}
      {overflow > 0 && (
        <text x={slots[slots.length - 1].x + 16} y={slots[0].y} dy="0.35em" className="num fill-ink-2 text-[9px] font-bold">
          +{overflow}
        </text>
      )}
      {moving.map((v, i) => (
        <g key={v.name} className="st-svg-truck" style={{ transform: `translate(${pts[i].x}px, ${pts[i].y}px)` }} data-vehicle={v.name}>
          {v.loading && <circle r={11} fill="none" stroke={v.colour} strokeWidth={1.75} className={cn(animate && "pulse-ring")} opacity={animate ? undefined : 0.5} />}
          <g transform={v.west ? "scale(-1 1)" : undefined}>
            <TruckGlyph color={v.colour} />
          </g>
        </g>
      ))}
      {idle.length > 0 && (
        <g transform={`translate(${C} ${C + 46})`} data-idle-count={idle.length}>
          <title>{t("st.idleTagTitle", { list: idle.map((v) => vehicleLabel(v.name, t)).join(", ") })}</title>
          <rect x={-idleW / 2} y={-8} width={idleW} height={16} rx={8} fill="var(--surface-2)" stroke="var(--line-2)" strokeWidth={1} />
          {idle.slice(0, 4).map((v, i) => (
            <circle key={v.name} cx={-idleW / 2 + 8 + i * 4} cy={0} r={2.4} fill={v.colour} stroke="var(--surface-2)" strokeWidth={0.8} />
          ))}
          <text x={dotsW / 2} textAnchor="middle" dy="0.35em" className="num fill-ink-2 text-[9.5px] font-semibold">
            {idleText}
          </text>
        </g>
      )}
    </g>
  );
}

function TruckGlyph({ color }: { color: string }) {
  return (
    <g className="pointer-events-none" filter="drop-shadow(0 1px 1.5px rgb(0 0 0 / 0.35))">
      <rect x={-9} y={-6} width={12} height={9} rx={2} fill={color} stroke="var(--surface)" strokeWidth={1.2} />
      <path d="M3 -3 H6.5 L9 0 V3 H3 Z" fill={color} stroke="var(--surface)" strokeWidth={1.2} strokeLinejoin="round" />
      <circle cx={-5.5} cy={4} r={1.9} fill="var(--ink)" stroke="var(--surface)" strokeWidth={0.9} />
      <circle cx={5} cy={4} r={1.9} fill="var(--ink)" stroke="var(--surface)" strokeWidth={0.9} />
    </g>
  );
}
