// Energy of the vehicles on the street map: one chip per vehicle on the road (jerrycan for
// diesel, battery for electric; full / half / low) and ONE "Idle N" chip for the vehicles that
// have no run on this page (a list; a click on a row opens its details). A chip opens the
// details: type, start level, home depot, road km of the run, what is left after the plan and whether the
// next stop can be reached. Sample values for information (lib/setup.ts): the planner never
// reads them.
import { Popover } from "radix-ui";
import { Check, ChevronDown, TriangleAlert } from "lucide-react";
import { useState, type CSSProperties } from "react";
import batteryFull from "@/assets/sprites/battery-full.webp";
import batteryHalf from "@/assets/sprites/battery-half.webp";
import batteryLow from "@/assets/sprites/battery-low.webp";
import fuelFull from "@/assets/sprites/fuel-full.webp";
import fuelHalf from "@/assets/sprites/fuel-half.webp";
import fuelLow from "@/assets/sprites/fuel-low.webp";
import truckBreakdownUrl from "@/assets/sprites/truck-breakdown.webp";
import truckV1Url from "@/assets/sprites/truck-v1.webp";
import truckV2Url from "@/assets/sprites/truck-v2.webp";
import { useT } from "@/i18n";
import { level, setVehicle, useSetup, type EnergyEstimate } from "@/lib/setup";
import { modelOf } from "@/lib/vehicleModels";
import { cn } from "@/lib/utils";
import { energyName, energyUnit, HomeDepotSelect, NumInput, typeName, TypeSelect, usePortalTarget, vehicleLabel } from "./SetupPanel";

const SPRITE = {
  diesel: { full: fuelFull, half: fuelHalf, low: fuelLow },
  electric: { full: batteryFull, half: batteryHalf, low: batteryLow },
  cng: { full: fuelFull, half: fuelHalf, low: fuelLow },
};
const TONE = { full: "text-v1", half: "text-warn", low: "text-urgent" };
const BAR = { full: "bg-v1", half: "bg-warn", low: "bg-urgent" };

const f1 = (n: number) => String(Math.round(n * 10) / 10);
const pct = (n: number) => `${Math.round(n)} %`;

export const energySprite = (e: EnergyEstimate) => SPRITE[e.type.energy][level(e.end)];

/** What a chip needs to know about a vehicle (a SimVehicle from map/simRuns.ts fits). */
export interface StripVehicle {
  name: string;
  kind: "plan" | "extra";
  tone: "v1" | "v2";
  hue: number;
  colour: string;
  breakdown: boolean;
  energy: EnergyEstimate;
}

/** Truck sprite of a vehicle: V2 blue, breakdown grey-red, the rest the green truck turned to
 *  the vehicle's colour (extras). */
export function truckSprite(v: Pick<StripVehicle, "tone" | "hue" | "breakdown" | "kind"> & { colour?: string; energy?: { type: { id: string } } }): { src: string; style?: CSSProperties } {
  if (v.breakdown) return { src: truckBreakdownUrl };
  // a vehicle model (lib/vehicleModels.ts): its own render, outlined in the vehicle's colour
  const model = modelOf(v.energy?.type.id);
  if (model) return { src: model.sprite, style: v.colour ? { filter: `drop-shadow(0 0 1px ${v.colour}) drop-shadow(0 0 0.5px ${v.colour})` } : undefined };
  if (v.kind === "plan" && v.tone === "v2") return { src: truckV2Url };
  return { src: truckV1Url, style: v.hue ? { filter: `hue-rotate(${v.hue}deg)` } : undefined };
}

export function EnergyStrip({ items, idle = [], className }: { items: StripVehicle[]; idle?: StripVehicle[]; className?: string }) {
  const t = useT();
  if (!items.length && !idle.length) return null;
  return (
    <div role="group" aria-label={t("fuel.strip")} className={cn("flex flex-wrap-reverse gap-1.5", className)} data-energy-strip>
      {items.map((v) => (
        <EnergyChip key={v.name} e={v.energy} vehicle={v} />
      ))}
      {idle.length > 0 && <IdleChip vehicles={idle} />}
    </div>
  );
}

export function EnergyChip({ e, vehicle }: { e: EnergyEstimate; vehicle?: StripVehicle }) {
  const t = useT();
  const lv = level(e.end);
  const name = vehicleLabel(e.vehicle, t);
  const portal = usePortalTarget();
  const sprite = vehicle ? truckSprite(vehicle) : { src: e.vehicle === "V2" ? truckV2Url : truckV1Url };
  const extra = vehicle?.kind === "extra";
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          className="energy-chip"
          data-vehicle={e.vehicle}
          aria-label={t("fuel.open", { v: name, pct: pct(e.end) })}
          title={t("fuel.open", { v: name, pct: pct(e.end) })}
        >
          <img src={sprite.src} style={sprite.style} alt="" className="h-5 w-6 object-contain @max-[560px]:hidden" draggable={false} />
          <img src={energySprite(e)} alt="" className="size-6 object-contain" draggable={false} />
          {e.vehicle !== "Truck" &&
            (extra ? (
              <span className="st-chip-name num" style={{ background: vehicle!.colour }}>
                {e.vehicle}
              </span>
            ) : (
              <span className="text-[11px] font-semibold text-ink-2">{e.vehicle}</span>
            ))}
          <span className={cn("num text-[12px] font-bold", TONE[lv])}>{pct(e.end)}</span>
          {e.next && !e.next.reach && <TriangleAlert className="size-3.5 text-urgent" aria-hidden />}
        </button>
      </Popover.Trigger>
      <Popover.Portal container={portal}>
        <Popover.Content
          onOpenAutoFocus={(ev) => ev.preventDefault()}
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          data-energy-panel
          className="z-[70] w-[min(340px,calc(100vw-24px))] origin-[var(--radix-popover-content-transform-origin)] rounded-lg bg-surface p-4 shadow-float data-[state=open]:animate-[pop-in_160ms_cubic-bezier(0.2,0.9,0.3,1.2)]"
        >
          <EnergyDetails e={e} />
          <Popover.Arrow className="fill-surface" width={14} height={7} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** One chip for every vehicle without a run: "Idle N" with up to three small trucks; the
 *  popover lists them (sprite, type, start level) and opens one's details on click. */
function IdleChip({ vehicles }: { vehicles: StripVehicle[] }) {
  const t = useT();
  const portal = usePortalTarget();
  const types = useSetup((s) => s.types);
  const [openId, setOpenId] = useState<string | null>(null);
  const n = vehicles.length;
  const label = t("st.idleOpen", { n: String(n) });
  return (
    <Popover.Root onOpenChange={(o) => !o && setOpenId(null)}>
      <Popover.Trigger asChild>
        <button className="energy-chip" data-idle-chip={n} aria-label={label} title={label}>
          <span className="flex items-center pl-0.5 @max-[560px]:hidden" aria-hidden>
            {vehicles.slice(0, 3).map((v, i) => {
              const sp = truckSprite(v);
              return <img key={v.name} src={sp.src} style={sp.style} alt="" className={cn("h-5 w-5 object-contain", i > 0 && "-ml-2")} draggable={false} />;
            })}
          </span>
          <span className="text-[11px] font-semibold text-ink-2">{t("veh.idle")}</span>
          <span className="num min-w-[18px] rounded-full bg-surface-2 px-1.5 text-center text-[11.5px] leading-[18px] font-bold text-ink">{n}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal container={portal}>
        <Popover.Content
          onOpenAutoFocus={(ev) => ev.preventDefault()}
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          data-energy-panel
          data-idle-panel
          className="z-[70] flex max-h-[min(72vh,560px)] w-[min(340px,calc(100vw-24px))] origin-[var(--radix-popover-content-transform-origin)] flex-col rounded-lg bg-surface shadow-float data-[state=open]:animate-[pop-in_160ms_cubic-bezier(0.2,0.9,0.3,1.2)]"
        >
          <div className="border-b px-4 pt-3 pb-2">
            <p className="text-[13px] font-semibold text-ink">{t("veh.idleCount", { n: String(n) })}</p>
            <p className="text-[11.5px] text-muted">{t("st.idleNote")}</p>
          </div>
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2" aria-label={t("st.idleTitle")}>
            {vehicles.map((v) => {
              const e = v.energy;
              const open = openId === v.name;
              const sp = truckSprite(v);
              const type = types.find((x) => x.id === e.type.id) ?? e.type;
              const name = vehicleLabel(v.name, t);
              return (
                <li key={v.name} className={cn("rounded-md", open && "bg-surface-2")}>
                  <button
                    onClick={() => setOpenId(open ? null : v.name)}
                    aria-expanded={open}
                    aria-label={t("st.idleRow", { v: name, pct: pct(e.start) })}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-v1"
                  >
                    <img src={sp.src} style={sp.style} alt="" className="h-6 w-7 shrink-0 object-contain" draggable={false} />
                    <span className="num shrink-0 rounded-full px-1.5 text-[10.5px] leading-4 font-bold text-white" style={{ background: v.colour }}>
                      {name}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-ink-2">{typeName(type, t)}</span>
                    <img src={energySprite(e)} alt="" className="size-5 shrink-0 object-contain" draggable={false} />
                    <span className={cn("num shrink-0 font-bold", TONE[level(e.start)])}>{pct(e.start)}</span>
                    <ChevronDown className={cn("size-3.5 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden />
                  </button>
                  {open && (
                    <div className="px-2 pt-1 pb-3">
                      <EnergyDetails e={e} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <Popover.Arrow className="fill-surface" width={14} height={7} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function EnergyDetails({ e }: { e: EnergyEstimate }) {
  const t = useT();
  const types = useSetup((s) => s.types);
  const unit = energyUnit(e.type.energy, t);
  const lv = level(e.end);
  const name = vehicleLabel(e.vehicle, t);
  const amount = (pctValue: number) => `${f1((e.type.capacity * pctValue) / 100)} ${unit}`;
  const used = (km: number, x: number) => `${f1(km)} ${t("u.km")} · −${f1(x)} ${unit}`;
  return (
    <div className="space-y-3 text-[12.5px]">
      <div className="flex items-center gap-2.5">
        <img src={energySprite(e)} alt="" className="size-12 object-contain" draggable={false} />
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-ink">
            {name} · {typeName(e.type, t)}
          </p>
          <p className="text-[11.5px] text-muted">
            {energyName(e.type.energy, t)} · {f1(e.type.capacity)} {unit} · {f1(e.type.per100)} {unit}/100 {t("u.km")}
          </p>
          {modelOf(e.type.id) && (
            <p className="text-[11.5px] text-muted" data-energy-model>
              {t(`vm.body.${modelOf(e.type.id)!.body}`)} · {t("vm.payload", { kg: e.type.payload ?? modelOf(e.type.id)!.payload })}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_64px] gap-2">
        <TypeSelect value={e.type.id} types={types} onChange={(id) => setVehicle(e.vehicle, { typeId: id })} label={`${name}: ${t("setup.veh.type")}`} />
        <NumInput value={e.start} min={0} max={100} suffix="%" onCommit={(n) => setVehicle(e.vehicle, { start: n })} label={`${name}: ${t("setup.veh.start")}`} />
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2" data-energy-home>
        <span className="text-muted" aria-hidden>
          {t("fl.home")}
        </span>
        <HomeDepotSelect vehicle={e.vehicle} />
      </div>

      {/* start → after the plan: the used part fades, the rest keeps the level colour */}
      <div>
        <div className="flex items-baseline justify-between">
          <span className="text-muted">{t("fuel.end")}</span>
          <span className={cn("num text-[18px] font-bold", TONE[lv])}>{pct(e.end)}</span>
        </div>
        <div className="relative mt-1 h-2.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          <div className="absolute inset-y-0 left-0 rounded-full bg-faint/40" style={{ width: `${Math.min(100, e.start)}%` }} />
          <div className={cn("absolute inset-y-0 left-0 rounded-full transition-[width] duration-300", BAR[lv])} style={{ width: `${Math.min(100, e.end)}%` }} />
        </div>
      </div>

      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
        <dt className="text-muted">{t("fuel.start")}</dt>
        <dd className="num text-right font-medium text-ink-2">
          {pct(e.start)} · {f1(e.startAmount)} {unit}
        </dd>
        <dt className="text-muted">{t("fuel.done")}</dt>
        <dd className="num text-right font-medium text-ink-2">{used(e.kmDone, e.usedDone)}</dd>
        <dt className="text-muted">{t("fuel.plan")}</dt>
        <dd className="num text-right font-medium text-ink-2">{used(e.kmPlan, e.usedPlan)}</dd>
        <dt className="text-muted">{t("fuel.end")}</dt>
        <dd className="num text-right font-semibold text-ink">
          {pct(e.end)} · {amount(e.end)}
        </dd>
      </dl>

      {e.next ? (
        <p className={cn("flex items-start gap-1.5 rounded-md px-2 py-1.5 font-medium", e.next.reach ? "bg-v1-soft text-ink" : "bg-urgent-soft text-urgent")} data-next-reach={e.next.reach}>
          {e.next.reach ? <Check className="mt-0.5 size-3.5 shrink-0 text-v1" strokeWidth={3} /> : <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />}
          <span>
            {t("fuel.next", { id: e.next.id })} ({f1(e.next.km)} {t("u.km")}, −{f1(e.next.need)} {unit}): {t(e.next.reach ? "fuel.reach" : "fuel.noReach")}
          </span>
        </p>
      ) : (
        <p className="rounded-md bg-surface-2 px-2 py-1.5 text-muted">{t("fuel.noNext")}</p>
      )}
      {e.missing.length > 0 && <p className="font-medium text-warn">{t("fuel.missing", { list: e.missing.join(", ") })}</p>}
      <p className="text-[11px] text-muted">
        {t("fuel.how")} {t("setup.sample")}
      </p>
    </div>
  );
}
