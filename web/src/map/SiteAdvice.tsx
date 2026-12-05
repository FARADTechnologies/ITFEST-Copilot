// Vehicle advice for a container (which vehicle suits it, and why the others do not) and the
// container card shown in the street map's side card. Advice only: lib/recommend.ts checks every
// vehicle against what its run leaves free, its energy and the road from its home depot. The
// planner still decides for its vehicles (V1, V2, the single truck); extra vehicles can be sent
// here as a simulation (their hand-made route in lib/setup.ts). Nothing here changes the plan.
import { Check, CircleAlert, Minus, Plus, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useT } from "@/i18n";
import {
  bestFor,
  recommend,
  type Reason,
  type Recommendation,
} from "@/lib/recommend";
import { getState, rowsTabOf } from "@/lib/store";
import {
  clockText,
  cycleTime,
  replanStart,
  vehicleAt,
  type SimLeg,
  type VehicleNow,
} from "@/lib/sim";
import { useSimMinutes } from "@/lib/simClock";
import { cn } from "@/lib/utils";
import { Num } from "@/components/ui";
import binUrl from "@/assets/sprites/bin.webp";
import binUrgentUrl from "@/assets/sprites/bin-urgent.webp";
import { assign, AssignBlock } from "./AssignPanel";
import { formatDistance } from "./roads";
import { vehicleLabel } from "./SetupPanel";
import type { SimRuns, SimVehicle } from "./simRuns";

type T = ReturnType<typeof useT>;

const URGENT = 85; // fill % from which a site is urgent (as the planner and the map pins)
const r1 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 10) / 10;
const clampPct = (n: number) => Math.min(100, Math.max(0, Number.isFinite(n) ? n : 0));

/** Display name of a vehicle ("Truck" -> "One vehicle", others as they are). */
export const vehicleName = (v: string, t: T) => vehicleLabel(v as Parameters<typeof vehicleLabel>[0], t);

// ------------------------------------------------------------------ live status (shared simulation)

/** A vehicle's visit to a site in its current run (the legs of that stop). */
export interface Visit {
  v: SimVehicle;
  index: number; // position in run.stops
  out: SimLeg;
  service: SimLeg;
}

/** What the simulation says about a site at this moment. */
export type Live =
  | { kind: "service"; v: SimVehicle }
  | { kind: "out"; v: SimVehicle; min: number }
  | { kind: "next"; v: SimVehicle; min: number }
  | { kind: "done"; v: SimVehicle; clock: number }
  | { kind: "earlier" }
  | { kind: "none" };

export function liveOf(visit: Visit, now: VehicleNow | undefined, start: number): Live {
  const { v, index, out, service } = visit;
  if (!now || now.status === "finished" || now.stopIndex > index) return { kind: "done", v, clock: start + service.end };
  if (now.stopIndex === index) {
    if (now.status === "service") return { kind: "service", v };
    if (now.status === "out") return { kind: "out", v, min: Math.max(0, out.end - now.elapsed) };
    return { kind: "done", v, clock: start + service.end }; // driving back from it
  }
  return { kind: "next", v, min: Math.max(0, out.end - now.elapsed) };
}

export function liveText(l: Live, t: T): string {
  switch (l.kind) {
    case "service":
      return t("cont.live.service", { v: vehicleName(l.v.name, t) });
    case "out":
      return t("cont.live.out", { v: vehicleName(l.v.name, t), n: Math.ceil(l.min) });
    case "next":
      return t("cont.live.next", { v: vehicleName(l.v.name, t), n: Math.ceil(l.min) });
    case "done":
      return t("cont.live.done", { time: clockText(l.clock) });
    case "earlier":
      return t("cont.live.earlier");
    default:
      return t("cont.live.none");
  }
}

/** The visits of a site in the active runs (planner vehicles first, then extras). */
export function visitsOf(siteId: string, sim: SimRuns): Visit[] {
  const out: Visit[] = [];
  for (const v of sim.active) {
    for (const l of v.timeline.legs) {
      if (l.phase !== "service" || l.stop.id !== siteId) continue;
      const o = v.timeline.legs.find((x) => x.index === l.index && x.phase === "out") ?? l;
      out.push({ v, index: l.index, out: o, service: l });
    }
  }
  return out;
}

// ------------------------------------------------------------------ reason wording

const GOOD = new Set<Reason["code"]>(["fits", "energyOk", "freeExtra", "serving"]);
const BAD = new Set<Reason["code"]>(["kgShort", "minShort", "excess", "energyLow", "noRoad"]);

export function reasonText(r: Reason, t: T): string {
  switch (r.code) {
    case "serving":
      return t(r.done ? "adv.r.collected" : "adv.r.serving");
    case "fits":
      return t("adv.r.fits", { kg: r1(r.kgLeft), min: r1(r.minLeft) });
    case "kgShort":
      return t("adv.r.kgShort", { kg: r1(r.kg) });
    case "minShort":
      return t("adv.r.minShort", { min: r1(r.min) });
    case "excess":
      return t("adv.r.excess");
    case "energyOk":
      return t("adv.r.energyOk", { n: Math.round(r.after) });
    case "energyLow":
      return t("adv.r.energyLow");
    case "freeExtra":
      return t("adv.r.freeExtra");
    case "busyExtra":
      return t("adv.r.busyExtra", { n: r.stops });
    case "noRoad":
      return t("adv.r.noRoad");
  }
}

/** Road round trip from the vehicle's home depot, in words. */
function fromText(rec: Recommendation, t: T): string {
  const depot = rec.depotName || t("map.depot");
  return rec.km === null ? t("adv.fromNoRoad", { depot }) : t("adv.from", { dist: formatDistance(rec.km * 1000, t("u.km"), t("u.m")), depot });
}

/** One line: why this vehicle is not the recommended one. */
function whyNot(rec: Recommendation, t: T): string {
  const bad = rec.reasons.filter((r) => BAD.has(r.code) && (r.code !== "noRoad" || !rec.suitable));
  if (rec.serving) return reasonText(rec.reasons.find((r) => r.code === "serving")!, t);
  if (!rec.suitable && bad.length) return bad.map((r) => reasonText(r, t)).join(" · ");
  const extra = rec.reasons.find((r) => r.code === "busyExtra" || r.code === "freeExtra");
  return [t("adv.alsoFits"), extra && reasonText(extra, t)].filter(Boolean).join(" · ");
}

/** Which limit blocks most when no vehicle fits (with the smallest gap, so the dispatcher knows
 *  how much to change). */
function blockText(recs: Recommendation[], t: T): string {
  const open = recs.filter((r) => !r.serving && !r.suitable);
  const all = (code: Reason["code"]) => open.flatMap((r) => r.reasons.filter((x) => x.code === code).map((x) => ({ v: r.vehicle, x })));
  const kg = all("kgShort");
  const min = all("minShort");
  const energy = all("energyLow");
  const excess = all("excess");
  const top = Math.max(kg.length, min.length, energy.length, excess.length);
  if (top === 0) return t("adv.none");
  if (kg.length === top) {
    const best = kg.reduce((a, b) => ((a.x as { kg: number }).kg <= (b.x as { kg: number }).kg ? a : b));
    return t("adv.block.kg", { kg: r1((best.x as { kg: number }).kg), v: vehicleName(best.v, t) });
  }
  if (min.length === top) {
    const best = min.reduce((a, b) => ((a.x as { min: number }).min <= (b.x as { min: number }).min ? a : b));
    return t("adv.block.min", { min: r1((best.x as { min: number }).min), v: vehicleName(best.v, t) });
  }
  if (energy.length === top) return t("adv.block.energy");
  return t("adv.block.excess");
}

/** Short advice for a container chip: the recommended vehicle and the tooltip text. */
export function adviceFor(siteId: string, sim: SimRuns, t: T): { vehicle: string | null; colour: string | null; label: string; tip: string; extra: boolean } {
  const recs = recommend(siteId, sim);
  const best = bestFor(recs);
  if (!best) return { vehicle: null, colour: null, label: t("adv.chipNone"), tip: `${blockText(recs, t)} ${t("adv.badge")}`, extra: false };
  const name = vehicleName(best.vehicle, t);
  const why = best.reasons.filter((r) => GOOD.has(r.code) || BAD.has(r.code)).map((r) => reasonText(r, t));
  return {
    vehicle: best.vehicle,
    colour: best.colour,
    label: t(best.kind === "extra" ? "adv.chipSim" : "adv.chip", { v: name }),
    tip: `${name}: ${[...why, fromText(best, t)].join(" · ")}. ${t("adv.badge")}`,
    extra: best.kind === "extra",
  };
}

// ------------------------------------------------------------------ recommendation list

function ReasonIcon({ code }: { code: Reason["code"] }) {
  if (GOOD.has(code)) return <Check className="adv-ico is-good" aria-hidden />;
  if (BAD.has(code)) return <CircleAlert className="adv-ico is-bad" aria-hidden />;
  return <Minus className="adv-ico" aria-hidden />;
}

function Dot({ colour }: { colour: string }) {
  return <span className="adv-dot" style={{ background: colour }} aria-hidden />;
}

/** Send an extra vehicle here / take the site out of its route (simulation). */
function ExtraButton({ rec, siteId, primary, short, t }: { rec: Recommendation; siteId: string; primary?: boolean; short?: boolean; t: T }) {
  const on = rec.serving;
  const full = t(on ? "adv.remove" : "adv.send", { v: rec.vehicle });
  return (
    <button
      type="button"
      className={cn("adv-btn", primary && "is-primary", short && "is-small")}
      onClick={() => {
        const tab = rowsTabOf(getState().tab);
        if (tab) assign(tab, siteId, on ? null : rec.vehicle, rec);
      }}
      aria-label={full}
      title={short ? full : undefined}
      data-adv-send={rec.vehicle}
      data-adv-on={on ? "true" : "false"}
    >
      {on ? <X aria-hidden /> : <Plus aria-hidden />}
      {short ? t(on ? "adv.removeShort" : "adv.sendShort") : full}
    </button>
  );
}

export function RecommendationList({ siteId, sim, compact }: { siteId: string; sim: SimRuns; compact?: boolean }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const headId = useId();
  const recs = useMemo(() => recommend(siteId, sim), [siteId, sim]);
  const best = bestFor(recs);
  const block = best ? "" : blockText(recs, t);
  const serving = recs.filter((r) => r.serving);
  const collected = sim.nodeById.get(siteId)?.state === "done" || serving.some((r) => r.reasons.some((x) => x.code === "serving" && x.done));
  const others = recs.filter((r) => r !== best && !r.serving);
  const limit = compact && !all ? 3 : Infinity;
  const shown = others.slice(0, limit);
  const hidden = others.length - shown.length;
  const planNames = sim.vehicles.filter((v) => v.kind === "plan").map((v) => vehicleName(v.name, t));
  // planner vehicles can be assigned in the card's assign block (map/AssignPanel.tsx); the hint
  // only shows where there is no such block (the dock's compact list)
  const planHint = !!compact && planNames.length > 0 && !collected && (!best || best.kind === "plan" || others.some((r) => r.kind === "plan" && !r.suitable));

  return (
    <section className="adv flex min-w-0 flex-col gap-2" aria-labelledby={headId} data-adv-list={siteId}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <h4 id={headId} className="text-[12px] font-semibold text-ink">
          {t("adv.title")}
        </h4>
        <span className="adv-badge" data-adv-badge>
          {t("adv.badge")}
        </span>
      </div>

      {!recs.length && <p className="text-[11.5px] text-muted">{t("adv.noVehicles")}</p>}

      {serving.map((r) => {
        const done = r.reasons.some((x) => x.code === "serving" && x.done);
        return (
          <div key={r.vehicle} className="adv-now flex min-w-0 items-center gap-2" data-adv-serving={r.vehicle}>
            <Dot colour={r.colour} />
            <span className="min-w-0 flex-1 text-[12px] text-ink-2">
              {t(done ? "adv.collectedBy" : r.kind === "extra" ? "adv.inRoute" : "adv.inRun", { v: vehicleName(r.vehicle, t) })}
            </span>
            {r.kind === "extra" && !done && <ExtraButton siteId={siteId} rec={r} short t={t} />}
          </div>
        );
      })}

      {collected ? (
        <p className="text-[11.5px] text-muted">{t("adv.noNeed")}</p>
      ) : (
        recs.length > 0 && (
          <>
            {best ? (
              <div className="adv-best flex min-w-0 flex-col gap-1.5" style={{ ["--adv-c" as string]: best.colour }} data-recommended={best.vehicle}>
                <div className="flex min-w-0 items-center gap-2">
                  <Dot colour={best.colour} />
                  <span className="min-w-0 flex-1 text-[12.5px] font-semibold text-ink">
                    {t(serving.length ? "adv.bestOther" : "adv.recommended", { v: vehicleName(best.vehicle, t) })}
                  </span>
                  {best.kind === "extra" && <span className="adv-sim">{t("cont.sim")}</span>}
                </div>
                <ul className="flex flex-col gap-0.5 text-[11.5px] leading-snug text-ink-2">
                  {best.reasons
                    .filter((r) => r.code !== "serving")
                    .map((r, i) => (
                      <li key={i} className="flex min-w-0 items-start gap-1.5">
                        <ReasonIcon code={r.code} />
                        <span className="min-w-0">{reasonText(r, t)}</span>
                      </li>
                    ))}
                </ul>
                <p className="text-[11px] text-muted">{fromText(best, t)}</p>
                {best.kind === "extra" && <ExtraButton siteId={siteId} rec={best} primary t={t} />}
              </div>
            ) : (
              <p className="adv-none flex items-start gap-1.5 text-[12px] text-ink-2" data-adv-none>
                <CircleAlert className="adv-ico is-bad mt-px" aria-hidden />
                <span className="min-w-0">
                  <span className="font-semibold text-ink">
                    {t(serving.length ? "adv.noOther" : "adv.none")}
                  </span>{" "}
                  {serving.length || block === t("adv.none") ? "" : block}
                </span>
              </p>
            )}

            {shown.length > 0 && (
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-[11px] font-semibold text-muted">{t("adv.others")}</p>
                <ol className="flex min-w-0 flex-col gap-1">
                  {shown.map((r) => (
                    <li key={r.vehicle} className="adv-row flex min-w-0 items-center gap-2" data-adv-vehicle={r.vehicle} data-adv-suitable={r.suitable ? "true" : "false"}>
                      <Dot colour={r.colour} />
                      <span className="num w-auto shrink-0 text-[12px] font-semibold text-ink">{vehicleName(r.vehicle, t)}</span>
                      <span className="min-w-0 flex-1 truncate text-[11.5px] text-muted" title={`${whyNot(r, t)} · ${fromText(r, t)}`}>
                        {whyNot(r, t)}
                      </span>
                      {r.km !== null && <span className="num shrink-0 text-[11px] text-muted">{formatDistance(r.km * 1000, t("u.km"), t("u.m"))}</span>}
                      {r.kind === "extra" && <ExtraButton siteId={siteId} rec={r} short t={t} />}
                    </li>
                  ))}
                </ol>
                {hidden > 0 && (
                  <button type="button" className="adv-more" onClick={() => setAll(true)} aria-label={t("adv.moreTip", { n: hidden })}>
                    {t("adv.more", { n: hidden })}
                  </button>
                )}
              </div>
            )}

            {planHint && (
              <p className="text-[11px] leading-snug text-muted" data-adv-plan-hint>
                {t("adv.planHint", { list: planNames.join("/") })}
              </p>
            )}
          </>
        )
      )}
    </section>
  );
}

// ------------------------------------------------------------------ container card (side card on the map)

function LiveLine({ siteId, sim, t }: { siteId: string; sim: SimRuns; t: T }) {
  const simMin = useSimMinutes(4);
  const tNow = cycleTime(simMin, sim.timelines);
  const start = replanStart(sim.timelines);
  const node = sim.nodeById.get(siteId);
  const history = sim.vehicles.some((v) => v.run.done.some((s) => s.id === siteId));
  const visits = visitsOf(siteId, sim);
  const plan = visits.find((x) => x.v.kind === "plan");
  const primary = plan ?? visits[0];
  const live: Live =
    node?.state === "done" || history ? { kind: "earlier" } : primary ? liveOf(primary, vehicleAt(primary.v.timeline, tNow), start) : { kind: "none" };
  const text = liveText(live, t);
  return (
    <p className={cn("flex min-w-0 items-center gap-1.5 text-[11.5px] leading-tight", live.kind === "service" ? "font-medium text-ink" : "text-muted")} data-adv-live={live.kind}>
      {"v" in live && <span className={cn("size-1.5 shrink-0 rounded-full", live.kind === "service" ? "cont-dot" : "opacity-70")} style={{ background: live.v.colour }} aria-hidden />}
      <span className="min-w-0">
        {text} <span className="text-muted">({t("cont.sim")})</span>
      </span>
    </p>
  );
}

export function SiteCard({ siteId, sim, onClose }: { siteId: string; sim: SimRuns; onClose: () => void }) {
  const t = useT();
  const headId = useId();
  const n = sim.nodeById.get(siteId);
  if (!n) {
    return (
      <div className="flex items-start gap-2" data-site-card={siteId}>
        <p className="min-w-0 flex-1 text-[12px] text-muted">{t("adv.gone", { id: siteId })}</p>
        <button type="button" className="adv-x" onClick={onClose} aria-label={t("adv.close")} title={t("adv.close")} data-site-card-close>
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
    );
  }
  const fill = clampPct(n.fill);
  const urgent = n.urgent || n.fill >= URGENT;
  const who = sim.servedBy.get(n.id);
  const wv = who ? sim.vehicles.find((v) => v.name === who) : undefined;
  const done = n.state === "done" || !!wv?.run.done.some((s) => s.id === n.id);
  const order = wv ? wv.run.stops.findIndex((s) => s.id === n.id) : -1;
  const pin = done ? "var(--done)" : wv ? wv.colour : "#b5b5ad";
  const state = done
    ? wv
      ? t("adv.collectedBy", { v: vehicleName(wv.name, t) })
      : t("map.state.done")
    : wv
      ? order >= 0
        ? t("cont.stop", { v: vehicleName(wv.name, t), n: order + 1 })
        : vehicleName(wv.name, t)
      : t("map.state.wait");
  const gauge = urgent ? "bg-urgent" : fill >= 60 ? "bg-warn" : "bg-[var(--faint)]";

  return (
    <article className={cn("adv-card flex min-w-0 flex-col gap-3", urgent && "is-urgent")} aria-labelledby={headId} data-site-card={n.id} style={{ ["--pin" as string]: pin }}>
      <header className="flex min-w-0 items-start gap-2">
        <span className="cont-plate adv-plate grid size-9 shrink-0 place-items-center rounded-full" aria-hidden>
          <img src={urgent ? binUrgentUrl : binUrl} alt="" draggable={false} className="size-6 object-contain" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id={headId} className="flex min-w-0 items-baseline gap-1.5">
            <span className="num text-[13px] font-bold text-ink">{n.id}</span>
            <span className="min-w-0 truncate text-[12.5px] font-medium text-ink-2" title={n.name}>
              {n.name}
            </span>
          </h3>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
            {n.material && <span className="min-w-0 truncate">{n.material}</span>}
            {urgent && <span className="adv-urgent">{t("map.urgent")}</span>}
          </div>
        </div>
        <button type="button" className="adv-x" onClick={onClose} aria-label={t("adv.close")} title={t("adv.close")} data-site-card-close>
          <X className="size-3.5" aria-hidden />
        </button>
      </header>

      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
          <span className="text-muted">{t("map.fill")}</span>
          <span className={cn("num font-semibold", urgent ? "text-urgent" : "text-ink")}>
            <Num value={r1(n.fill)} suffix=" %" />
          </span>
        </div>
        <div
          role="meter"
          aria-label={`${t("map.fill")}. ${t("cont.threshold", { n: URGENT })}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={r1(fill)}
          title={t("cont.threshold", { n: URGENT })}
          className="relative h-2 overflow-hidden rounded-full bg-surface-2"
        >
          <div className={cn("cont-fill h-full rounded-full", gauge)} style={{ width: `${fill}%` }} />
          <span className="cont-threshold" style={{ left: `${URGENT}%` }} aria-hidden />
        </div>
      </div>

      <dl className="adv-facts grid grid-cols-2 gap-2 text-[11.5px]">
        <div className="min-w-0">
          <dt className="text-muted">{t("map.load")}</dt>
          <dd className="num font-semibold text-ink">
            {r1(n.load)} <span className="font-normal text-muted">{t("u.kg")}</span>
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted">{t("map.trip")}</dt>
          <dd className="num font-semibold text-ink">
            {r1(n.trip)} <span className="font-normal text-muted">{t("u.min")}</span>
          </dd>
        </div>
        <p className="col-span-2 text-[10.5px] text-muted">{t("adv.fromRow")}</p>
      </dl>

      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted">{t("adv.state")}</span>
          <span
            className={cn("inline-flex max-w-full items-center truncate rounded-full px-2 py-0.5 text-[11px] font-semibold", wv && !done ? "text-white" : done ? "bg-ink text-bg" : "bg-surface-2 text-ink-2")}
            style={wv && !done ? { background: wv.colour } : undefined}
            data-adv-state={done ? "done" : wv ? wv.name : "wait"}
          >
            {state}
            {wv?.kind === "extra" && !done ? ` (${t("cont.sim")})` : ""}
          </span>
        </div>
        <LiveLine siteId={n.id} sim={sim} t={t} />
      </div>

      {!done && (
        <div className="border-t pt-3">
          <AssignBlock siteId={n.id} sim={sim} />
        </div>
      )}
      <div className="border-t pt-3">
        <RecommendationList siteId={n.id} sim={sim} />
      </div>
    </article>
  );
}
