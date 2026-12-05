// The dispatcher decides which vehicle takes a container (lib/dispatch.ts). With "assign
// automatically" on (the default), selecting a waiting container gives it to the recommended
// vehicle at once (lib/recommend.ts), with an Undo in the toast; any vehicle can be chosen by
// hand, and a container goes back to the planner's choice with one click. Assignments are a
// layer on top of the plan: the results panels keep the planner's answer, the map, the trip
// progress, the dock and the mascot follow the assignment, and a vehicle pushed over a limit
// is flagged with how much.
import { RotateCcw, Sparkles, Wand2 } from "lucide-react";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";
import { t as tt, useT } from "@/i18n";
import { assignSite, clearAssignments, overrideOf, setAutoAssign, useAutoAssign, useOverrides, type DispatchTab } from "@/lib/dispatch";
import { bestFor, recommend, type Recommendation } from "@/lib/recommend";
import { getSetup, setExtraStops, stopsOn, useSetup } from "@/lib/setup";
import { rowsTabOf, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { say } from "@/mascot/bus";
import { vehicleLabel } from "./SetupPanel";
import type { SimRuns } from "./simRuns";

const name = (v: string) => vehicleLabel(v as Parameters<typeof vehicleLabel>[0], tt);
const handled = new Set<string>(); // tab|site already auto-assigned this visit (so Undo sticks)

/** What to restore on Undo: the page's override, or the extra vehicle's route (in its order). */
function snapshot(tab: DispatchTab, siteId: string): { ov: string | null; extra: { id: string; index: number } | null } {
  const x = getSetup().extras.find((e) => stopsOn(e, tab).includes(siteId));
  return { ov: overrideOf(tab, siteId) ?? null, extra: x ? { id: x.id, index: stopsOn(x, tab).indexOf(siteId) } : null };
}
/** Put the site back where it was, on the page the toast was made on (even if another page is
 *  open now). An extra route gets the site back at its old place; stops added since stay. */
function undo(tab: DispatchTab, siteId: string, before: ReturnType<typeof snapshot>) {
  assignSite(tab, siteId, before.ov, getSetup().extras);
  if (!before.extra) return;
  const x = getSetup().extras.find((e) => e.id === before.extra!.id);
  if (!x) return;
  const stops = stopsOn(x, tab).filter((s) => s !== siteId);
  stops.splice(Math.min(before.extra.index, stops.length), 0, siteId);
  setExtraStops(x.id, stops, tab);
}

/** Give a site to a vehicle (null: back to the plan), with a toast that can undo it. */
export function assign(
  tab: DispatchTab,
  siteId: string,
  vehicle: string | null,
  rec?: Recommendation | null,
  quietMascot = false,
  planned: string | null = null,
) {
  const before = snapshot(tab, siteId);
  // giving it to the vehicle the planner chose is no change: no override is kept for it
  assignSite(
    tab,
    siteId,
    vehicle && vehicle === planned ? null : vehicle,
    getSetup().extras,
  );
  const over = rec && !rec.suitable && rec.kind === "plan" ? rec.reasons : null;
  const kg = over?.find((r) => r.code === "kgShort");
  const min = over?.find((r) => r.code === "minShort");
  const warn = over?.some((r) => r.code === "excess")
    ? tt("da.excessWarn", { vehicle: name(rec!.vehicle) })
    : kg || min
      ? tt("da.overWarn", {
          kg: kg && kg.code === "kgShort" ? Math.round(kg.kg) : 0,
          min: min && min.code === "minShort" ? Math.round(min.min) : 0,
        })
      : undefined;
  toast(
    vehicle
      ? tt("da.toast", { site: siteId, vehicle: name(vehicle) })
      : `${siteId}: ${tt("da.unassign")}`,
    {
      description: warn,
      action: {
        label: tt("da.undo"),
        onClick: () => undo(tab, siteId, before),
      },
    },
  );
  if (vehicle && !quietMascot)
    say("mascot.assigned", warn ? "alert" : "explain", {
      vehicle: name(vehicle),
      site: siteId,
    });
}

/** The planner vehicle the plan gave this site to (before any assignment), if any. */
export function plannerOf(sim: SimRuns, siteId: string): string | null {
  const v = sim.vehicles.find(
    (x) =>
      x.kind === "plan" &&
      (x.removed.includes(siteId) ||
        (x.run.stops.some((s) => s.id === siteId) &&
          !x.assigned.includes(siteId))),
  );
  return v ? v.name : null;
}

/** Sites no vehicle serves yet (not collected), urgent first, fuller first. */
export function waitingSites(sim: SimRuns): string[] {
  return [...sim.nodeById.values()]
    .filter((n) => n.state !== "done" && !sim.servedBy.has(n.id))
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.fill - a.fill || (a.id < b.id ? -1 : 1))
    .map((n) => n.id);
}

/** Assign every waiting site to a vehicle that still fits it, counting the ones given out in
 *  this same pass against the planner vehicles' room left. Returns how many were assigned. */
export function planWaiting(sim: SimRuns): [string, string][] {
  const used = new Map<string, { kg: number; min: number }>();
  const out: [string, string][] = [];
  for (const id of waitingSites(sim)) {
    const node = sim.nodeById.get(id)!;
    const pick = recommend(id, sim).find((r) => {
      if (!r.suitable || r.serving) return false;
      if (r.kind === "extra") return true;
      const fits = r.reasons.find((x) => x.code === "fits");
      const u = used.get(r.vehicle) ?? { kg: 0, min: 0 };
      return !!fits && fits.code === "fits" && node.load <= fits.kgLeft - u.kg + 1e-9 && node.trip <= fits.minLeft - u.min + 1e-9;
    });
    if (!pick) continue;
    const u = used.get(pick.vehicle) ?? { kg: 0, min: 0 };
    used.set(pick.vehicle, { kg: u.kg + node.load, min: u.min + node.trip });
    out.push([id, pick.vehicle]);
  }
  return out;
}

export function assignAllWaiting(tab: DispatchTab, sim: SimRuns): number {
  const plan = planWaiting(sim);
  for (const [id, v] of plan) assignSite(tab, id, v, getSetup().extras);
  const n = plan.length;
  if (n) say("mascot.assignedAll", "celebrate", { n });
  else say("da.autoAllNone", "thinking");
  toast(n ? tt("mascot.assignedAll", { n }) : tt("da.autoAllNone"));
  return n;
}

/** The "assign a vehicle" block of a container card. Auto-assigns a waiting container once
 *  when the card opens (if the switch is on). */
export function AssignBlock({ siteId, sim }: { siteId: string; sim: SimRuns }) {
  const t = useT();
  const tab = rowsTabOf(useStore((s) => s.tab));
  const auto = useAutoAssign();
  const overrides = useOverrides(tab);
  const extras = useSetup((s) => s.extras);
  const recs = useMemo(() => recommend(siteId, sim), [siteId, sim]);
  const planned = useMemo(() => plannerOf(sim, siteId), [siteId, sim]);
  const node = sim.nodeById.get(siteId);
  const who = sim.servedBy.get(siteId) ?? null;
  const done = node?.state === "done" || sim.vehicles.some((v) => v.run.done.some((s) => s.id === siteId));
  const mine = !!overrides[siteId] || extras.some((x) => x.stops.includes(siteId));

  useEffect(() => {
    if (!tab || !auto || done || who) return;
    const key = `${tab}|${siteId}`;
    if (handled.has(key)) return;
    const best = bestFor(recs);
    if (best) {
      handled.add(key); // only after it worked: a container no vehicle fitted is tried again next time
      assign(tab, siteId, best.vehicle, best, false, planned);
    } else say("mascot.assignedNone", "alert", { site: siteId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId, tab, auto]);

  if (!tab || !node || done) return null;
  return (
    <section className="flex min-w-0 flex-col gap-2" data-assign={siteId}>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h4 className="text-[12px] font-semibold text-ink">{t("da.title")}</h4>
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-muted" title={t("da.auto")}>
          <input type="checkbox" checked={auto} onChange={(e) => setAutoAssign(e.target.checked)} className="size-3.5 accent-[var(--v1)]" data-assign-auto />
          <Wand2 className="size-3" aria-hidden />
          {t("da.autoShort")}
        </label>
      </div>
      <div className="flex min-w-0 flex-wrap gap-1.5" role="group" aria-label={t("da.title")}>
        {recs.map((r) => {
          const on = who === r.vehicle;
          const warn = !r.suitable && !on;
          return (
            <button
              key={r.vehicle}
              type="button"
              aria-pressed={on}
              onClick={() =>
                on
                  ? undefined
                  : assign(tab, siteId, r.vehicle, r, false, planned)
              }
              title={`${t("da.assign", { vehicle: name(r.vehicle) })}${warn ? ` · ${t("adv.badge")}` : ""}`}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-semibold transition-colors",
                on ? "border-transparent text-white" : "bg-surface text-ink-2 hover:bg-surface-2",
                warn && "border-dashed opacity-80",
              )}
              style={on ? { background: r.colour } : { borderColor: r.colour }}
              data-assign-to={r.vehicle}
              data-assign-ok={r.suitable ? "true" : "false"}
            >
              {!on && <span className="size-2 rounded-full" style={{ background: r.colour }} aria-hidden />}
              {name(r.vehicle)}
              {r.kind === "extra" && <span className="font-normal opacity-75">· {t("cont.sim")}</span>}
              {bestFor(recs)?.vehicle === r.vehicle && !on && <Sparkles className="size-3" aria-label={t("adv.recommended", { v: name(r.vehicle) })} />}
            </button>
          );
        })}
      </div>
      {mine && (
        <button type="button" onClick={() => assign(tab, siteId, null)} className="inline-flex w-fit items-center gap-1 text-[11.5px] font-medium text-muted hover:text-ink" data-assign-back>
          <RotateCcw className="size-3" aria-hidden />
          {t("da.unassign")}
        </button>
      )}
      <p className="text-[10.5px] leading-snug text-muted">{t("da.note")}</p>
    </section>
  );
}

/** Page-level line on the street map / dock: how many dispatcher changes, reset, assign all. */
export function DispatchBar({ sim, className }: { sim: SimRuns; className?: string }) {
  const t = useT();
  const tab = rowsTabOf(useStore((s) => s.tab));
  const ready = useMemo(() => planWaiting(sim).length, [sim]);
  if (!tab) return null;
  // what really differs from the plan (an override equal to the planner's choice is no change)
  const changes = sim.vehicles.reduce(
    (a, v) => a + (v.kind === "plan" ? v.assigned.length : v.run.stops.length),
    0,
  );
  const waiting = waitingSites(sim).length;
  if (!changes && !waiting) return null;
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]", className)} data-dispatch-bar>
      {changes > 0 && (
        <span className="text-ink-2" title={t("da.note")}>
          {t("da.banner", { n: changes })}
        </span>
      )}
      {waiting > 0 && ready === 0 && (
        <span className="text-muted" data-dispatch-none>
          {t("da.noRoom", { n: waiting })}
        </span>
      )}
      {ready > 0 && (
        <button type="button" onClick={() => assignAllWaiting(tab, sim)} className="inline-flex items-center gap-1 font-semibold text-v1-strong hover:underline" data-dispatch-all>
          <Wand2 className="size-3" aria-hidden />
          {t("da.autoAll")} ({ready})
        </button>
      )}
      {changes > 0 && (
        <button
          type="button"
          onClick={() => {
            clearAssignments(tab);
            // extra vehicles keep only their stops on other pages
            for (const x of getSetup().extras) if (stopsOn(x, tab).length) setExtraStops(x.id, [], tab);
          }}
          className="inline-flex items-center gap-1 font-medium text-muted hover:text-ink"
          data-dispatch-reset
        >
          <RotateCcw className="size-3" aria-hidden />
          {t("da.reset")}
        </button>
      )}
    </div>
  );
}
