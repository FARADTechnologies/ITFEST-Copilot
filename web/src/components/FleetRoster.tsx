// "Fleet" card on the Vehicles page: every vehicle of the page, the planner's V1 and V2 first,
// then the extra vehicles (lib/setup.ts), so the list grows with the fleet (2..10). Per vehicle:
// colour and truck, role (planned / extra simulation), home depot, type and energy (sample
// values), status on the shared simulation clock and its stops. Reads the same runs as the street
// map (map/simRuns.ts); the planner still plans exactly V1 and V2 from the rows.
import { Check, ChevronDown, Plus, Siren, Trash2 } from "lucide-react";
import { useId, useMemo, useState, type CSSProperties } from "react";
import { useT } from "@/i18n";
import { addExtra, deleteExtra, level, MAX_EXTRAS, setHome, useSetup } from "@/lib/setup";
import { cycleTime, vehicleAt, type VehicleNow } from "@/lib/sim";
import { useRunReset, useSimMinutes } from "@/lib/simClock";
import { setHover } from "@/lib/store";
import { cn } from "@/lib/utils";
import { energySprite, truckSprite } from "@/map/EnergyStrip";
import { ExtraRouteChips, HomeDepotSelect, typeName, vehicleLabel } from "@/map/SetupPanel";
import { useSimRuns, type SimVehicle } from "@/map/simRuns";
import type { MapModel, MapNode } from "@/map/types";

type T = ReturnType<typeof useT>;

const LEVEL_TONE = { full: "text-v1", half: "text-warn", low: "text-urgent" };

function statusText(t: T, now: VehicleNow): string {
  const id = now.stopId ?? "";
  const eta = now.eta !== null ? ` · ${t("veh.eta", { n: Math.max(1, Math.ceil(now.eta)) })}` : "";
  if (now.status === "out" || now.status === "service" || now.status === "back") return t(`veh.status.${now.status}`, { id }) + eta;
  return t(`veh.status.${now.status}`);
}

export function FleetRoster({ model }: { model: MapModel | null }) {
  const t = useT();
  const sim = useSimRuns(model);
  useRunReset(sim.runKey);
  const tNow = cycleTime(useSimMinutes(2), sim.timelines);
  const extras = useSetup((s) => s.extras);
  const full = extras.length >= MAX_EXTRAS;
  const sites = useMemo(() => (model ? [...model.nodes].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })) : null), [model]);
  const [editing, setEditing] = useState<string | null>(null);
  const summary = [t("fl.count", { n: sim.vehicles.length }), t("veh.activeCount", { n: sim.active.length }), sim.idle.length ? t("veh.idleCount", { n: sim.idle.length }) : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className="card @container p-5" aria-labelledby="fl-title" data-fleet-roster>
      <div className="mb-1 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="fl-title" className="text-[14.5px] font-semibold">
            {t("fl.title")}
          </h2>
          <p className="num text-[12.5px] text-muted" data-roster-summary>
            {summary}
          </p>
        </div>
        <button
          type="button"
          className="fl-add"
          onClick={() => {
            const x = addExtra();
            if (x) setEditing(x.id);
          }}
          disabled={full}
          title={full ? t("sx.max", { n: MAX_EXTRAS }) : undefined}
          data-roster-add
        >
          <Plus className="size-3.5" aria-hidden />
          {t("sx.add")}
        </button>
      </div>
      <p className="mb-3 text-[12px] text-muted">{t("fl.note")}</p>
      <ul className="grid grid-cols-1 gap-2.5 @[620px]:grid-cols-2" aria-label={t("fl.title")}>
        {sim.vehicles.map((v) => (
          <RosterRow
            key={v.name}
            v={v}
            now={vehicleAt(v.timeline, tNow)}
            sites={sites}
            editing={editing === v.name}
            onEdit={(on) => setEditing(on ? v.name : null)}
          />
        ))}
      </ul>
      <p className="mt-2.5 text-[11px] text-faint">{t("fl.sim")}</p>
    </section>
  );
}

function RosterRow({ v, now, sites, editing, onEdit }: { v: SimVehicle; now: VehicleNow; sites: MapNode[] | null; editing: boolean; onEdit: (on: boolean) => void }) {
  const t = useT();
  const panelId = useId();
  const extra = useSetup((s) => s.extras.find((x) => x.id === v.name));
  const name = vehicleLabel(v.name, t);
  const sprite = truckSprite(v);
  const e = v.energy;
  const lv = level(e.end);
  const pct = `${Math.round(e.end)} %`;
  const done = v.run.done;
  const stops = v.run.stops;
  const live = now.status === "out" || now.status === "service" || now.status === "back";
  const style = { "--fl-c": v.colour } as CSSProperties;

  return (
    <li className={cn("fl-row", v.idle && "is-idle")} style={style} data-roster-vehicle={v.name}>
      <div className="flex items-start gap-2.5">
        <img src={sprite.src} style={sprite.style} alt="" className="mt-0.5 h-8 w-10 shrink-0 object-contain" draggable={false} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="fl-name num">{name}</span>
            <span className="text-[11.5px] text-muted">{t(v.kind === "plan" ? "fl.role.plan" : "fl.role.extra")}</span>
            {v.breakdown && (
              <span className="fl-tag" title={t("veh.breakdown")}>
                <Siren className="size-3" aria-hidden />
                {t("fl.breakdown")}
              </span>
            )}
          </div>
          <p className={cn("mt-0.5 truncate text-[12px]", live ? "font-medium text-ink-2" : "text-muted")} title={statusText(t, now)} data-roster-status={now.status}>
            {live && <span className="fl-pulse" aria-hidden />}
            {statusText(t, now)}
          </p>
        </div>
        {extra && (
          <button
            type="button"
            className="fl-icon"
            onClick={() => {
              deleteExtra(extra.id);
              setHome(extra.id, null);
            }}
            aria-label={t("sx.delete", { id: extra.id })}
            title={t("sx.delete", { id: extra.id })}
          >
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>

      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1.5 text-[12px]">
        <dt className="text-muted">{t("fl.home")}</dt>
        <dd className="min-w-0">
          <HomeDepotSelect vehicle={v.name} className="w-full" />
        </dd>
        <dt className="text-muted">{t("fl.energy")}</dt>
        <dd className="flex min-w-0 items-center gap-1.5" title={t("fl.energyTitle", { type: typeName(e.type, t), pct })}>
          <img src={energySprite(e)} alt="" className="size-5 shrink-0 object-contain" draggable={false} />
          <span className="min-w-0 truncate text-ink-2">{typeName(e.type, t)}</span>
          <span className={cn("num shrink-0 font-bold", LEVEL_TONE[lv])}>{pct}</span>
          <span className="sr-only">{t("fl.energyTitle", { type: typeName(e.type, t), pct })}</span>
        </dd>
        <dt className="text-muted">{t("fl.stops")}</dt>
        <dd className="min-w-0">
          {done.length + stops.length > 0 ? (
            <ul className="flex flex-wrap gap-1" aria-label={`${name}: ${t("fl.stops")}`}>
              {done.map((s) => (
                <li key={`d-${s.id}`}>
                  <span className="fl-stop is-done" title={`${s.id} · ${s.name} · ${t("fl.collected")}`} onMouseEnter={() => setHover(s.id)} onMouseLeave={() => setHover(null)}>
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                    {s.id}
                    <span className="sr-only">, {t("fl.collected")}</span>
                  </span>
                </li>
              ))}
              {stops.map((s) => {
                const isNow = live && now.stopId === s.id;
                const moved = v.kind === "plan" && v.assigned.includes(s.id);
                const title = [`${s.id} · ${s.name}`, moved ? t("fl.moved") : null].filter(Boolean).join(" · ");
                return (
                  <li key={s.id}>
                    <span className={cn("fl-stop num", isNow && "is-now", moved && "is-moved")} title={title} onMouseEnter={() => setHover(s.id)} onMouseLeave={() => setHover(null)}>
                      {s.id}
                      {moved && <span className="sr-only">, {t("fl.moved")}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <span className="text-muted">{t("fl.noStops")}</span>
          )}
        </dd>
      </dl>
      {v.over && <p className="mt-1.5 text-[11.5px] font-medium text-urgent">{t("fl.over", { kg: Math.round(v.over.kg * 10) / 10, min: Math.round(v.over.min * 10) / 10 })}</p>}

      {extra && (
        <div className="mt-2">
          <button type="button" className="fl-link" aria-expanded={editing} aria-controls={editing ? panelId : undefined} onClick={() => onEdit(!editing)} data-roster-route={extra.id}>
            <ChevronDown className={cn("size-3.5 transition-transform", editing && "rotate-180")} aria-hidden />
            {t(editing ? "fl.route.close" : "fl.route.edit")}
          </button>
          {editing && (
            <div id={panelId} className="mt-1.5 rounded-md bg-surface-2/50 p-2 dark:bg-surface-2/70">
              <ExtraRouteChips x={extra} sites={sites} />
              <p className="mt-1 text-[11px] text-muted">{t("fl.route.hint")}</p>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
