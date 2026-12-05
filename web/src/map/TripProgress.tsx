// Trip progress ("reysin gedişatı") under the map: one compact bar per vehicle on the road, its
// legs as segments sized by minutes (driving light, collecting solid), a cursor at the current
// moment of the shared simulation clock, and the clock controls. Idle vehicles are one line with
// a count. Simulation only: it reads the live plan and never changes it.
import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useT } from "@/i18n";
import { clockText, cycleTime, replanStart, vehicleAt, type SimLeg, type VehicleNow } from "@/lib/sim";
import { restart, setSpeed, SPEEDS, togglePaused, useClock, useRunReset, useSimMinutes } from "@/lib/simClock";
import { setHover, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { useSimRuns, type SimVehicle } from "./simRuns";
import type { MapModel } from "./types";

const MAX_ROWS = 4;

export function TripProgress({ model }: { model: MapModel }) {
  const t = useT();
  const sim = useSimRuns(model);
  useRunReset(sim.runKey);
  const now = cycleTime(useSimMinutes(4), sim.timelines);
  const [open, setOpen] = useState(false);
  const rows = open ? sim.active : sim.active.slice(0, MAX_ROWS);
  const hidden = sim.active.length - MAX_ROWS;
  const time = clockText(replanStart(sim.timelines) + now);

  return (
    <section className="trip @container border-t px-4 pt-2.5 pb-3" aria-label={t("trip.title")}>
      <Controls time={time} />
      {sim.active.length ? (
        <ul className="mt-2 space-y-1">
          {rows.map((v) => (
            <TripRow key={v.name} v={v} now={vehicleAt(v.timeline, now)} />
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[12px] text-muted">{t("trip.none")}</p>
      )}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="mt-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink focus-visible:ring-2 focus-visible:ring-v1/40 focus-visible:outline-none"
        >
          {open ? t("trip.less") : t("trip.more", { n: hidden })}
        </button>
      )}
      {sim.idle.length > 0 && <IdleLine idle={sim.idle} />}
    </section>
  );
}

function Controls({ time }: { time: string }) {
  const t = useT();
  const { speed, paused } = useClock();
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
      <h3 className="eyebrow hidden truncate @sm:block">{t("trip.title")}</h3>
      <span className="inline-flex shrink-0 items-baseline gap-1 rounded-md bg-surface-2 px-1.5 py-0.5" title={t("sim.note")} aria-label={t("sim.clock", { time })}>
        <span className="text-[10px] font-semibold tracking-wide text-muted uppercase">{t("trip.sim")}</span>
        <span className="num text-[12.5px] font-semibold text-ink">{time}</span>
      </span>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <div role="group" aria-label={t("sim.speed")} className="hidden">
          {SPEEDS.filter(() => false).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={speed === s}
              onClick={() => setSpeed(s)}
              title={s === 1 ? t("sim.real") : t("sim.speedX", { n: s })}
              aria-label={t("sim.speedX", { n: s })}
              className={cn(
                "num h-6 min-w-7 rounded-[5px] px-1 text-[11px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-v1/40 focus-visible:outline-none",
                speed === s ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              {s}×
            </button>
          ))}
        </div>
        <button type="button" onClick={togglePaused} className="map-tool trip-tool" aria-label={t(paused ? "map.play" : "map.pause")} title={t(paused ? "map.play" : "map.pause")}>
          {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
        </button>
        <button type="button" onClick={restart} className="map-tool trip-tool" aria-label={t("sim.restart")} title={t("sim.restart")}>
          <RotateCcw className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

/** Width of an element in pixels (to decide whether a stop ID fits in its segment). */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function statusText(t: ReturnType<typeof useT>, now: VehicleNow, short: boolean): string {
  const id = now.stopId ?? "";
  if (now.status === "out" || now.status === "service" || now.status === "back") {
    return short ? t(`trip.s.${now.status}`, { id }) : t(`veh.status.${now.status}`, { id });
  }
  return short ? t(now.status === "idle" ? "veh.idle" : "trip.s.finished") : t(`veh.status.${now.status}`);
}

function TripRow({ v, now }: { v: SimVehicle; now: VehicleNow }) {
  const t = useT();
  const hover = useStore((s) => s.hover);
  const [barRef, barW] = useWidth<HTMLDivElement>();
  const tl = v.timeline;
  const total = tl.total || 1;
  const eta = now.eta !== null ? Math.max(1, Math.ceil(now.eta)) : null;
  const status = statusText(t, now, true);
  const full = statusText(t, now, false) + (eta !== null ? ` · ${t("veh.eta", { n: eta })}` : "");
  const done = v.run.done;
  const doneIds = done.map((s) => s.id);
  const pct = Math.round(now.progress * 100);
  const tint = (pctMix: number) => `color-mix(in oklab, ${v.colour} ${pctMix}%, transparent)`;
  const nameTitle = [v.name, v.breakdown ? t("veh.breakdown") : null, v.manual ? t("veh.manual") : null].filter(Boolean).join(" · ");

  return (
    <li className="grid h-[26px] grid-cols-[3.25rem_minmax(0,1fr)_minmax(0,5.75rem)] items-center gap-2 text-[12px]">
      <span className="flex min-w-0 items-center gap-1.5" title={nameTitle}>
        <span
          className={cn("size-2.5 shrink-0 rounded-full", v.breakdown && "ring-2 ring-urgent ring-offset-1 ring-offset-surface")}
          style={{ background: v.colour }}
        />
        <span className="truncate font-semibold text-ink">{v.name}</span>
      </span>
      <div className="flex min-w-0 items-center gap-1">
        {done.length > 0 && (
          <span className="trip-done num shrink-0 rounded-[5px] bg-surface-2 px-1 text-[10.5px] leading-4 font-medium text-muted" title={t("trip.done", { list: doneIds.join(", ") })}>
            ✓{done.length <= 2 ? doneIds.join("·") : done.length}
          </span>
        )}
        <div
          ref={barRef}
          role="progressbar"
          aria-label={`${v.name}: ${t("trip.title")}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-valuetext={`${pct}% · ${full}`}
          className="trip-bar relative flex h-4 min-w-0 flex-1 rounded-[5px]"
        >
          <div className="flex h-full w-full overflow-hidden rounded-[5px]">
            {tl.legs.map((leg, i) => (
              <Segment
                key={i}
                leg={leg}
                first={i === 0}
                px={((leg.end - leg.start) / total) * barW}
                total={total}
                hot={hover === leg.stop.id}
                bg={leg.phase === "service" ? v.colour : tint(24)}
              />
            ))}
          </div>
          <div className="trip-past pointer-events-none absolute inset-y-0 left-0 rounded-l-[5px]" style={{ width: `${now.progress * 100}%` }} />
          {now.status !== "finished" && <div className="trip-cursor pointer-events-none absolute -inset-y-[3px]" style={{ left: `${now.progress * 100}%` }} />}
        </div>
      </div>
      <span className="min-w-0 truncate text-right text-[11.5px] text-ink-2" title={full}>
        <span className={cn(now.status === "finished" && "text-muted")}>{status}</span>
        {eta !== null && <span className="num text-muted"> · {eta}{t("u.min")}</span>}
      </span>
    </li>
  );
}

function Segment({ leg, first, px, total, hot, bg }: { leg: SimLeg; first: boolean; px: number; total: number; hot: boolean; bg: string }) {
  const t = useT();
  const min = leg.end - leg.start;
  const collect = leg.phase === "service";
  const label = collect && px >= leg.stop.id.length * 7 + 6;
  const phase = t(collect ? "trip.ph.collect" : leg.phase === "out" ? "trip.ph.out" : "trip.ph.back");
  const style: CSSProperties = { flexGrow: min / total, background: bg };
  return (
    <span
      className={cn(
        "trip-seg flex h-full min-w-0 basis-0 items-center justify-center overflow-hidden",
        !first && leg.phase === "out" && "trip-gap",
        hot && "is-hot",
      )}
      style={style}
      title={`${leg.stop.name} (${leg.stop.id}) · ${phase} · ${Math.round(min)} ${t("u.min")}`}
      onMouseEnter={() => setHover(leg.stop.id)}
      onMouseLeave={() => setHover(null)}
    >
      {label && <span className="trip-id num text-[10px] leading-none font-semibold">{leg.stop.id}</span>}
    </span>
  );
}

function IdleLine({ idle }: { idle: SimVehicle[] }) {
  const t = useT();
  const names = idle.map((v) => v.name);
  return (
    <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[11.5px] text-muted" title={`${t("veh.idleCount", { n: idle.length })}: ${names.join(" · ")}`}>
      <span className="shrink-0 rounded-full bg-surface-2 px-1.5 py-px font-semibold text-ink-2">{t("veh.idleCount", { n: idle.length })}</span>
      <span className="flex min-w-0 items-center gap-1 truncate">
        {idle.map((v, i) => (
          <span key={v.name} className="inline-flex shrink-0 items-center gap-1">
            {i > 0 && <span aria-hidden>·</span>}
            <span className="size-2 rounded-full" style={{ background: v.colour }} />
            {v.name}
          </span>
        ))}
      </span>
    </p>
  );
}
