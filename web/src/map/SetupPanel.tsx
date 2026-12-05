// "Depots & vehicles": the street map's set-up (lib/setup.ts). Depots: choose the active one,
// rename, delete, add one on the map, see which vehicles are based where. Vehicles: the type,
// start level and home depot of V1, V2, the single truck and the extra vehicles, and the
// catalogue of types. The popover goes into the full-screen element while the map is full screen.
import { Popover } from "radix-ui";
import { Check, Eraser, MapPinPlus, Plus, RotateCcw, Trash2, Warehouse } from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useT } from "@/i18n";
import {
  addExtra,
  addType,
  deleteDepot,
  deleteExtra,
  deleteType,
  homeOf,
  MAX_EXTRAS,
  renameDepot,
  resetDepots,
  resetTypes,
  setActiveDepot,
  setExtraStops,
  setHome,
  setVehicle,
  toggleExtraStop,
  typeInUse,
  updateType,
  useDepots,
  useSetup,
  vehicleColour,
  VEHICLES,
  type Depot,
  type Energy,
  type ExtraVehicle,
  type VehicleName,
  type VehicleType,
} from "@/lib/setup";
import { useStore } from "@/lib/store";
import type { MapData } from "@/lib/types";
import { cn } from "@/lib/utils";
import { modelOf } from "@/lib/vehicleModels";
import { useLiveModel } from "./live";
import type { MapNode } from "./types";

export type SetupTab = "depots" | "vehicles";

export const typeName = (x: VehicleType, t: ReturnType<typeof useT>) => x.name || (x.nameKey ? t(x.nameKey) : x.id);
export const energyUnit = (e: Energy, t: ReturnType<typeof useT>) => t(e === "electric" ? "u.kwh" : e === "cng" ? "u.kg" : "u.l");
export const energyName = (e: Energy, t: ReturnType<typeof useT>) => t(e === "electric" ? "setup.energy.electric" : e === "cng" ? "setup.energy.cng" : "setup.energy.diesel");
export const vehicleLabel = (v: VehicleName, t: ReturnType<typeof useT>) => (v === "Truck" ? t("setup.veh.truck") : v);

/** Popovers go to <body>, or into the full-screen element while the map is in full screen
 *  (anything outside it is not shown then). */
export function usePortalTarget(): HTMLElement | undefined {
  const [el, setEl] = useState<Element | null>(() => (typeof document !== "undefined" ? document.fullscreenElement : null));
  useEffect(() => {
    const on = () => setEl(document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  return (el as HTMLElement | null) ?? undefined;
}

export function SetupPanel({
  map,
  open,
  onOpenChange,
  tab,
  onTab,
  onAddDepot,
}: {
  map: MapData | null | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab: SetupTab;
  onTab: (tab: SetupTab) => void;
  onAddDepot: () => void;
}) {
  const t = useT();
  const portal = usePortalTarget();
  const idle = useIdleCount();
  const label = idle > 0 ? `${t("setup.open")} · ${t("veh.idleCount", { n: idle })}` : t("setup.open");
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button className={cn("map-tool is-wide", open && "text-ink")} aria-label={label} title={label} data-setup-open>
          <Warehouse className="size-3.5" />
          <span className="hidden text-[11.5px] font-medium @[420px]:inline">{t("setup.open")}</span>
          {idle > 0 && (
            <span className="sx-badge num" aria-hidden>
              {idle}
            </span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal container={portal}>
      <Popover.Content
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        data-setup-panel
        className="z-[70] max-h-[min(560px,calc(100vh-120px))] w-[min(440px,calc(100vw-24px))] origin-[var(--radix-popover-content-transform-origin)] overflow-y-auto rounded-lg bg-surface p-4 shadow-float scroll-thin data-[state=open]:animate-[pop-in_160ms_cubic-bezier(0.2,0.9,0.3,1.2)]"
      >
        <div role="tablist" aria-label={t("setup.open")} className="mb-3 inline-flex rounded-lg bg-surface-2 p-0.5">
          {(["depots", "vehicles"] as SetupTab[]).map((id) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => onTab(id)}
              className={cn("h-7 rounded-md px-2.5 text-[13px] font-semibold transition-colors", tab === id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}
            >
              {t(id === "depots" ? "setup.tab.depots" : "setup.tab.vehicles")}
            </button>
          ))}
        </div>
        {tab === "depots" ? <DepotsTab map={map} onAdd={onAddDepot} /> : <VehiclesTab />}
      </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

// ------------------------------------------------------------------ depots

function DepotsTab({ map, onAdd }: { map: MapData | null | undefined; onAdd: () => void }) {
  const t = useT();
  const { list, active } = useDepots(map);
  const custom = useSetup((s) => s.depots !== null);
  const homes = useSetup((s) => s.homes);
  const extras = useSetup((s) => s.extras);
  const names = [...VEHICLES, ...extras.map((x) => x.id)];
  return (
    <div className="space-y-3">
      <ul className="space-y-1" aria-label={t("setup.tab.depots")}>
        {list.map((d) => {
          const name = d.name || t("map.depot");
          const on = d.id === active?.id;
          return (
            <li key={d.id} className={cn("grid grid-cols-[28px_minmax(0,1fr)_auto_28px] items-center gap-x-1.5 rounded-md px-1 py-0.5", on && "bg-surface-2/70")}>
              <button
                role="radio"
                aria-checked={on}
                onClick={() => setActiveDepot(d.id)}
                aria-label={t("setup.depot.makeActive", { name })}
                title={on ? t("setup.depot.active") : t("setup.depot.makeActive", { name })}
                className={cn("grid size-6 place-items-center rounded-full ring-[1.5px] transition-colors", on ? "bg-ink text-bg ring-ink" : "text-transparent ring-line-2 hover:ring-faint")}
              >
                <Check className="size-3.5" strokeWidth={3} />
              </button>
              <input
                value={d.name}
                placeholder={t("map.depot")}
                onChange={(e) => renameDepot(map, d.id, e.target.value)}
                aria-label={t("setup.depot.name")}
                className="field-bare h-7 text-[13px] font-medium"
              />
              <span className="num text-[11px] text-muted">
                {d.lat.toFixed(4)}, {d.lng.toFixed(4)}
              </span>
              <button
                onClick={() => deleteDepot(map, d.id)}
                disabled={list.length <= 1}
                aria-label={t("setup.depot.delete", { name })}
                title={list.length <= 1 ? t("setup.depot.lastOne") : t("setup.depot.delete", { name })}
                className="grid size-7 place-items-center rounded-md text-muted transition-colors hover:bg-urgent-soft hover:text-urgent disabled:pointer-events-none disabled:opacity-35"
              >
                <Trash2 className="size-3.5" />
              </button>
              <DepotVehicles depotId={d.id} names={names} homes={homes} list={list} active={active} />
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        <PanelButton onClick={onAdd} icon={<MapPinPlus className="size-3.5" />} primary data-add-depot>
          {t("setup.depot.add")}
        </PanelButton>
        {custom && (
          <PanelButton onClick={resetDepots} icon={<RotateCcw className="size-3.5" />}>
            {t("setup.depot.reset")}
          </PanelButton>
        )}
      </div>
      <p className="text-[11.5px] text-muted">{t("setup.depot.hint")}</p>
      <p className="text-[11.5px] text-muted">{t("fl.depots.homes")}</p>
    </div>
  );
}

/** The vehicles based at a depot, as coloured chips (dashed: no home of its own, it follows the
 *  active depot). Nothing for a depot no vehicle starts from. */
function DepotVehicles({ depotId, names, homes, list, active }: { depotId: string; names: string[]; homes: Record<string, string>; list: Depot[]; active: Depot | null }) {
  const t = useT();
  const here = names.filter((n) => homeOf(homes, n, list, active)?.id === depotId);
  if (!here.length) return null;
  const own = (n: string) => list.some((d) => d.id === homes[n]);
  return (
    <ul className="col-start-2 col-end-[-1] flex flex-wrap gap-1 pb-1" aria-label={t("fl.depot.based", { list: here.map((n) => vehicleLabel(n, t)).join(", ") })} data-depot-vehicles={depotId}>
      {here.map((n) => (
        <li
          key={n}
          className={cn("fl-vchip num", !own(n) && "is-follow")}
          style={{ "--fl-c": vehicleColour(n) } as CSSProperties}
          title={own(n) ? t("fl.depot.own", { v: vehicleLabel(n, t) }) : t("fl.depot.follows", { v: vehicleLabel(n, t) })}
        >
          {vehicleLabel(n, t)}
        </li>
      ))}
    </ul>
  );
}

/** Home depot of a vehicle: a depot of the list, or the first option "Active depot (name)" =
 *  no home of its own (it follows the active depot). Street map only: plans do not change. */
export function HomeDepotSelect({ vehicle, className }: { vehicle: string; className?: string }) {
  const t = useT();
  const map = useStore((s) => s.defaults?.map);
  const { list, active } = useDepots(map);
  const homes = useSetup((s) => s.homes);
  const value = list.some((d) => d.id === homes[vehicle]) ? homes[vehicle] : "";
  const depotName = (d: { name: string } | null, i: number) => d?.name || (list.length > 1 ? `${t("map.depot")} ${i + 1}` : t("map.depot"));
  const label = t("fl.home.label", { v: vehicleLabel(vehicle, t) });
  return (
    <select
      value={value}
      onChange={(e) => setHome(vehicle, e.target.value || null)}
      aria-label={label}
      title={label}
      data-home-depot={vehicle}
      className={cn("field-bare h-7 min-w-0 bg-surface-2/70 text-[12.5px] dark:bg-surface-2", className)}
    >
      <option value="">{t("fl.home.active", { name: depotName(active, Math.max(0, list.findIndex((d) => d.id === active?.id))) })}</option>
      {list.map((d, i) => (
        <option key={d.id} value={d.id}>
          {depotName(d, i)}
        </option>
      ))}
    </select>
  );
}

// ------------------------------------------------------------------ vehicles

function VehiclesTab() {
  const t = useT();
  const types = useSetup((s) => s.types);
  const vehicles = useSetup((s) => s.vehicles);
  const extras = useSetup((s) => s.extras);
  return (
    <div className="space-y-4">
      <section>
        <h3 className="mb-1.5 text-[12px] font-semibold text-ink-2">{t("setup.veh.title")}</h3>
        <div className="grid grid-cols-[minmax(72px,auto)_minmax(0,1fr)_64px] items-center gap-x-2 gap-y-1.5 text-[12.5px]">
          <span />
          <span className="text-[11px] text-muted">{t("setup.veh.type")}</span>
          <span className="text-right text-[11px] text-muted">{t("setup.veh.start")}</span>
          {VEHICLES.map((v) => (
            <VehicleRow key={v} v={v} typeId={vehicles[v].typeId} start={vehicles[v].start} types={types} home />
          ))}
        </div>
      </section>
      <ExtrasSection extras={extras} types={types} />
      <section>
        <h3 className="mb-1.5 text-[12px] font-semibold text-ink-2">{t("setup.types")}</h3>
        <div className="grid grid-cols-[minmax(0,1fr)_86px_70px_62px_28px] items-center gap-x-1.5 gap-y-1 text-[12.5px]">
          <span className="text-[11px] text-muted">{t("setup.type.name")}</span>
          <span className="text-[11px] text-muted">{t("setup.type.energy")}</span>
          <span className="text-right text-[11px] text-muted">{t("setup.type.capacity")}</span>
          <span className="text-right text-[11px] text-muted">{t("setup.type.per100")}</span>
          <span />
          {types.map((x) => (
            <TypeRow key={x.id} x={x} used={typeInUse({ vehicles, extras }, x.id)} last={types.length <= 1} />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <PanelButton onClick={() => addType(t("setup.type.newName"))} icon={<Plus className="size-3.5" />}>
            {t("setup.type.add")}
          </PanelButton>
          <PanelButton onClick={resetTypes} icon={<RotateCcw className="size-3.5" />}>
            {t("setup.type.reset")}
          </PanelButton>
        </div>
      </section>
      <p className="text-[11.5px] text-muted">
        {t("setup.sample")} {t("vm.note")}
      </p>
    </div>
  );
}

/** One vehicle in a 3-column grid (name, type, start level); with `home` a second line spans
 *  type and start with its home depot. */
export function VehicleRow({ v, typeId, start, types, home = false }: { v: VehicleName; typeId: string; start: number; types: VehicleType[]; home?: boolean }) {
  const t = useT();
  return (
    <>
      <span className={cn("w-fit rounded-full px-2 py-0.5 text-[11.5px] font-semibold text-white", v === "V2" ? "bg-v2" : "bg-v1")}>{vehicleLabel(v, t)}</span>
      <TypeSelect value={typeId} types={types} onChange={(id) => setVehicle(v, { typeId: id })} label={`${vehicleLabel(v, t)}: ${t("setup.veh.type")}`} />
      <NumInput value={start} min={0} max={100} onCommit={(n) => setVehicle(v, { start: n })} label={`${vehicleLabel(v, t)}: ${t("setup.veh.start")}`} />
      {home && (
        <>
          <span className="pl-1 text-[11px] text-muted" aria-hidden>
            {t("fl.home")}
          </span>
          <HomeDepotSelect vehicle={v} className="col-span-2 mb-1" />
        </>
      )}
    </>
  );
}

export function TypeSelect({ value, types, onChange, label }: { value: string; types: VehicleType[]; onChange: (id: string) => void; label: string }) {
  const t = useT();
  const model = modelOf(value);
  const option = (x: VehicleType) => (
    <option key={x.id} value={x.id}>
      {typeName(x, t)} · {x.payload ? `${t("vm.payload", { kg: x.payload })} · ` : ""}
      {x.capacity} {energyUnit(x.energy, t)}
    </option>
  );
  const own = types.filter((x) => !x.model);
  const models = types.filter((x) => x.model);
  return (
    <span className="flex min-w-0 items-center gap-1" data-type-select>
      {model && <img src={model.sprite} alt="" className="size-7 shrink-0 object-contain" draggable={false} data-type-sprite={model.id} />}
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="field-bare h-7 min-w-0 flex-1 bg-surface-2/70 text-[12.5px] dark:bg-surface-2">
        {own.map(option)}
        {models.length > 0 && <optgroup label={t("vm.title")}>{models.map(option)}</optgroup>}
      </select>
    </span>
  );
}

function TypeRow({ x, used, last }: { x: VehicleType; used: boolean; last: boolean }) {
  const t = useT();
  const name = typeName(x, t);
  const unit = energyUnit(x.energy, t);
  return (
    <>
      <span className="flex min-w-0 items-center gap-1">
        {modelOf(x.id) && <img src={modelOf(x.id)!.sprite} alt="" className="size-7 shrink-0 object-contain" draggable={false} />}
        <input
          value={name}
          onChange={(e) => updateType(x.id, { name: e.target.value })}
          aria-label={t("setup.type.name")}
          title={modelOf(x.id) ? `${name} · ${t(`vm.body.${modelOf(x.id)!.body}`)} · ${t("vm.payload", { kg: x.payload ?? 0 })}` : undefined}
          className="field-bare h-7 min-w-0 flex-1 text-[12.5px] font-medium"
        />
      </span>
      <select
        value={x.energy}
        onChange={(e) => updateType(x.id, { energy: e.target.value as Energy })}
        aria-label={`${name}: ${t("setup.type.energy")}`}
        className="field-bare h-7 min-w-0 bg-surface-2/70 text-[12.5px] dark:bg-surface-2"
      >
        <option value="diesel">{t("setup.energy.diesel")}</option>
        <option value="electric">{t("setup.energy.electric")}</option>
        <option value="cng">{t("setup.energy.cng")}</option>
      </select>
      <NumInput value={x.capacity} min={0.1} max={100000} suffix={unit} onCommit={(n) => updateType(x.id, { capacity: n })} label={`${name}: ${t("setup.type.capacity")}, ${unit}`} />
      <NumInput value={x.per100} min={0} max={10000} suffix={unit} onCommit={(n) => updateType(x.id, { per100: n })} label={`${name}: ${t("setup.type.per100")}, ${unit}`} />
      <button
        onClick={() => deleteType(x.id)}
        disabled={used || last || !!x.model}
        aria-label={t("setup.type.delete", { name })}
        title={x.model ? t("vm.builtIn") : used ? t("setup.type.inUse") : t("setup.type.delete", { name })}
        className="grid size-7 place-items-center rounded-md text-muted transition-colors hover:bg-urgent-soft hover:text-urgent disabled:pointer-events-none disabled:opacity-35"
      >
        <Trash2 className="size-3.5" />
      </button>
    </>
  );
}

/** A number typed as text: committed while valid, marked invalid otherwise, restored on blur. */
export function NumInput({ value, min, max, onCommit, label, suffix }: { value: number; min: number; max: number; onCommit: (n: number) => void; label: string; suffix?: string }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? String(value);
  const parse = (s: string) => {
    const n = Number(s.replace(",", "."));
    return s.trim() !== "" && Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  return (
    <span className="relative block min-w-0">
      <input
        inputMode="decimal"
        value={shown}
        aria-label={label}
        aria-invalid={text !== null && parse(text) === null}
        onChange={(e) => {
          setText(e.target.value);
          const n = parse(e.target.value);
          if (n !== null) onCommit(n);
        }}
        onBlur={() => setText(null)}
        className={cn("field-bare num h-7 bg-surface-2/70 text-right text-[12.5px] font-medium dark:bg-surface-2", suffix && "pr-7")}
      />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-[10px] text-muted">{suffix}</span>}
    </span>
  );
}

// ------------------------------------------------------------------ extra vehicles

/** Sites of the page on screen, by ID (none on pages without a map). */
function usePageSites(): MapNode[] | null {
  const { model } = useLiveModel();
  return useMemo(() => (model ? [...model.nodes].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })) : null), [model]);
}

/** Vehicles with nothing to drive on this page: planned vehicles without planned stops and extra
 *  vehicles without stops here (the same rule as useSimRuns().idle, without building the runs). */
function useIdleCount(): number {
  const { model } = useLiveModel();
  const extras = useSetup((s) => s.extras);
  return useMemo(() => {
    if (!model) return 0;
    const here = new Set(model.nodes.map((n) => n.id));
    const plan = model.routes.filter((r) => !r.planned.some((id) => here.has(id))).length;
    return plan + extras.filter((x) => !x.stops.some((id) => here.has(id))).length;
  }, [model, extras]);
}

function ExtrasSection({ extras, types }: { extras: ExtraVehicle[]; types: VehicleType[] }) {
  const t = useT();
  const sites = usePageSites();
  const full = extras.length >= MAX_EXTRAS;
  return (
    <section aria-labelledby="sx-title">
      <h3 id="sx-title" className="mb-1 text-[12px] font-semibold text-ink-2">
        {t("sx.title")}
      </h3>
      <p className="mb-2 text-[11.5px] text-muted">{t("sx.note")}</p>
      {extras.length > 0 ? (
        <ul className="mb-2 space-y-2">
          {extras.map((x) => (
            <ExtraRow key={x.id} x={x} types={types} sites={sites} />
          ))}
        </ul>
      ) : (
        <p className="mb-2 text-[11.5px] text-faint">{t("sx.empty")}</p>
      )}
      <PanelButton
        onClick={() => addExtra()}
        icon={<Plus className="size-3.5" />}
        disabled={full}
        title={full ? t("sx.max", { n: MAX_EXTRAS }) : undefined}
      >
        {t("sx.add")}
      </PanelButton>
    </section>
  );
}

function ExtraRow({ x, types, sites }: { x: ExtraVehicle; types: VehicleType[]; sites: MapNode[] | null }) {
  const t = useT();
  const style = { "--sx-c": vehicleColour(x.id) } as CSSProperties;
  return (
    <li className="rounded-md bg-surface-2/40 p-1.5 dark:bg-surface-2/60" style={style}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_64px_28px] items-center gap-x-2 text-[12.5px]">
        <span className="inline-flex items-center gap-1.5 px-1 text-[12px] font-semibold text-ink">
          <span className="sx-dot" aria-hidden />
          {x.id}
        </span>
        <TypeSelect value={x.typeId} types={types} onChange={(id) => setVehicle(x.id, { typeId: id })} label={`${x.id}: ${t("setup.veh.type")}`} />
        <NumInput value={x.start} min={0} max={100} onCommit={(n) => setVehicle(x.id, { start: n })} label={`${x.id}: ${t("setup.veh.start")}`} />
        <button
          onClick={() => {
            deleteExtra(x.id);
            setHome(x.id, null); // a new vehicle with the same name starts without a home
          }}
          aria-label={t("sx.delete", { id: x.id })}
          title={t("sx.delete", { id: x.id })}
          className="grid size-7 place-items-center rounded-md text-muted transition-colors hover:bg-urgent-soft hover:text-urgent focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
      <div className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 px-1">
        <span className="text-[11px] text-muted" aria-hidden>
          {t("fl.home")}
        </span>
        <HomeDepotSelect vehicle={x.id} />
      </div>
      <div className="mt-1.5 px-1">
        <ExtraRouteChips x={x} sites={sites} />
      </div>
    </li>
  );
}

/** An extra vehicle's route as chips: every site of the page, pressed = on the route, with its
 *  number in the driving order; a click adds it at the end or takes it out. Then the route as
 *  text and the stops that are not on this page. */
export function ExtraRouteChips({ x, sites }: { x: ExtraVehicle; sites: MapNode[] | null }) {
  const t = useT();
  const here = new Set((sites ?? []).map((n) => n.id));
  const route = x.stops.filter((id) => here.has(id)); // the order it drives them on this page
  const away = sites ? x.stops.filter((id) => !here.has(id)) : [];
  return (
    <div style={{ "--sx-c": vehicleColour(x.id) } as CSSProperties}>
        {sites && sites.length > 0 ? (
          <div role="group" aria-label={`${x.id}: ${t("sx.route")}`} className="flex flex-wrap items-center gap-1">
            {sites.map((n) => {
              const at = route.indexOf(n.id);
              const on = at >= 0;
              const name = `${t("sx.stop", { v: x.id, id: n.id, name: n.name })}${on ? `, ${t("sx.stopOrder", { n: at + 1 })}` : ""}`;
              return (
                <button key={n.id} className="sx-chip" aria-pressed={on} aria-label={name} title={`${n.id} · ${n.name}`} onClick={() => toggleExtraStop(x.id, n.id)}>
                  {n.id}
                  {on && (
                    <span className="sx-ord num" aria-hidden>
                      {at + 1}
                    </span>
                  )}
                </button>
              );
            })}
            <button className="sx-tool ml-auto" disabled={x.stops.length === 0} onClick={() => setExtraStops(x.id, [])} aria-label={`${x.id}: ${t("sx.clear")}`} title={t("sx.clear")}>
              <Eraser className="size-3" />
              <span className="hidden min-[380px]:inline">{t("sx.clear")}</span>
            </button>
          </div>
        ) : (
          <p className="text-[11.5px] text-muted">{t("sx.noSites")}</p>
        )}
        {sites && (
          <p className="mt-1 text-[11.5px] text-ink-2" aria-live="polite">
            {route.length ? t("sx.drives", { list: route.join(" → ") }) : t("veh.status.idle")}
          </p>
        )}
        {away.length > 0 && <p className="mt-0.5 text-[11px] text-faint">{t("sx.offPage", { list: away.join(", ") })}</p>}
    </div>
  );
}

function PanelButton({ onClick, icon, children, primary, ...rest }: { onClick: () => void; icon: ReactNode; children: ReactNode; primary?: boolean } & Record<string, unknown>) {
  return (
    <button
      onClick={onClick}
      {...rest}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        primary ? "bg-ink text-bg hover:bg-ink-2" : "bg-surface-2 text-ink-2 hover:text-ink",
      )}
    >
      {icon}
      {children}
    </button>
  );
}

