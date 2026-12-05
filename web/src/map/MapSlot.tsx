// The right-hand map slot. Pages hand it a MapModel; it renders the registered renderer
// (the animated schematic by default). To plug in the team's live map:
//
//   import { registerMapRenderer } from "@/map/MapSlot";
//   registerMapRenderer(LiveMap);          // LiveMap: (props: MapRendererProps) => JSX
//
// Every page then shows the live map with the same model (nodes, routes, hover sync).
import { Maximize2, Minimize2, Radio } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useT } from "@/i18n";
import { useSetup, vehicleColour } from "@/lib/setup";
import { setHover, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { setFocusVehicle, setHoverVehicle, toggleFocusVehicle, useFocusVehicle } from "./focusVehicle";
import { usePublishModel } from "./live";
import { SchematicMap } from "./SchematicMap";
import type { MapModel, MapRenderer } from "./types";

let renderer: MapRenderer | null = null;
let rendererName = "schematic";
const listeners = new Set<() => void>();

export function registerMapRenderer(next: MapRenderer, name = "live") {
  renderer = next;
  rendererName = name;
  listeners.forEach((fn) => fn());
}

function useRenderer(): MapRenderer {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => renderer ?? SchematicMap,
  );
}

// the street map (Leaflet, base map, road graph) loads only when it is first opened
const StreetMap = lazy(() => import("./StreetMap").then((m) => ({ default: m.StreetMap })));
// the trip progress under the map (simulation clock, one bar per vehicle on the road)
const TripProgress = lazy(() => import("./TripProgress").then((m) => ({ default: m.TripProgress })));

export function MapSlot({ model, className, fleet = false }: { model: MapModel | null; className?: string; fleet?: boolean }) {
  const t = useT();
  const Registered = useRenderer();
  const hover = useStore((s) => s.hover);
  // only the street map is shown (the depot map was taken out of the page)
  const mode = useStore((s) => s.mapMode);
  const Renderer = mode === "street" ? StreetMap : Registered;
  usePublishModel(model, fleet); // the right dock reads the page's model
  const slot = useRef<HTMLElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!slot.current && document.fullscreenElement === slot.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => (full ? void document.exitFullscreen() : void slot.current?.requestFullscreen?.());
  return (
    <section ref={slot} className={cn("card overflow-hidden", className)} data-tour="map" data-map-slot={mode === "street" ? "street" : rendererName}>
      <header className="px-5 pt-4">
        <div className="flex items-center gap-2">
          <h3 className="text-[14px] font-semibold text-ink">
            {t("map.tab.street")}
          </h3>
          {mode !== "street" && (
            <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-2 py-1 text-[11px] font-medium whitespace-nowrap text-muted" title={t("map.live")} aria-label={t("map.trucks")}>
              <Radio className="size-3" /> <span className="hidden 2xl:inline">{t("map.trucks")}</span>
            </span>
          )}
          <button
            onClick={toggleFull}
            className={cn("map-tool shrink-0", mode === "street" && "ml-auto")}
            aria-label={t(full ? "map.fullscreenExit" : "map.fullscreen")}
            title={t(full ? "map.fullscreenExit" : "map.fullscreen")}
          >
            {full ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
        </div>
        <p className="mt-1.5 text-[12px] text-muted">{mode === "street" ? t("map.street.sub") : t("map.schematic")}</p>
      </header>
      <div className="px-4 pt-1 pb-2">
        {model ? (
          <Suspense fallback={<div className="shimmer aspect-[4/3] w-full rounded-lg opacity-60" />}>
            <Renderer model={model} hover={hover} onHover={setHover} />
          </Suspense>
        ) : (
          <div className="shimmer aspect-square w-full rounded-full opacity-60" />
        )}
      </div>
      {model && (
        <Suspense fallback={null}>
          <TripProgress model={model} />
        </Suspense>
      )}
      <footer className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t px-5 py-3 text-[11.5px] text-muted" data-map-legend>
        {model ? (
          <VehicleLegend model={model} street={mode === "street"} fallback={fleet} />
        ) : (
          <>
            <Legend swatch="bg-v1" label={fleet ? t("map.v1") : t("map.run")} />
            {fleet && <Legend swatch="bg-v2" label={t("map.v2")} />}
          </>
        )}
        <Legend swatch="bg-done" label={t("map.done")} />
        <Legend swatch="bg-surface shadow-[inset_0_0_0_1.5px_var(--line-2)]" label={t("map.wait")} />
        <Legend swatch="bg-transparent ring-[1.5px] ring-urgent" label={t("map.urgent")} />
      </footer>
    </section>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("size-2.5 rounded-full", swatch)} />
      {label}
    </span>
  );
}

/** The vehicles on this page, built from the model and the extra vehicles: a chip per vehicle
 *  with a stop to drive (colour, name, stops), one chip for the idle ones. On the street map a
 *  chip highlights that vehicle's routes, truck and sites (click again to clear; hover too). */
function VehicleLegend({ model, street, fallback }: { model: MapModel; street: boolean; fallback: boolean }) {
  const t = useT();
  const extras = useSetup((s) => s.extras);
  const { focus } = useFocusVehicle();
  const list = useMemo(() => {
    const ids = new Set(model.nodes.map((n) => n.id));
    const out: { name: string; colour: string; stops: number }[] = [];
    for (const r of model.routes) out.push({ name: r.vehicle, colour: vehicleColour(r.vehicle), stops: r.planned.filter((id) => ids.has(id)).length });
    for (const x of extras) out.push({ name: x.id, colour: vehicleColour(x.id), stops: x.stops.filter((id) => ids.has(id)).length });
    return out;
  }, [model, extras]);
  // a highlighted vehicle that left the page: show all again
  useEffect(() => {
    if (focus && !list.some((v) => v.name === focus)) setFocusVehicle(null);
  }, [focus, list]);
  useEffect(() => () => setHoverVehicle(null), []);
  const name = (v: string) => (v === "Truck" ? t("map.run") : v);
  const active = list.filter((v) => v.stops > 0);
  const idle = list.filter((v) => v.stops === 0);
  if (!list.length) {
    return (
      <>
        <Legend swatch="bg-v1" label={fallback ? t("map.v1") : t("map.run")} />
        {fallback && <Legend swatch="bg-v2" label={t("map.v2")} />}
      </>
    );
  }
  return (
    <div role="group" aria-label={t("tj.legend")} className={cn("tj-legend flex max-w-full min-w-0 flex-wrap items-center gap-1.5", street && focus && "has-focus")}>
      {active.map((v) => {
        const style = { "--tj-c": v.colour } as CSSProperties;
        if (!street) {
          return (
            <span key={v.name} className="tj-chip" style={style} data-tj-chip={v.name}>
              <span className="tj-dot" aria-hidden />
              {name(v.name)}
            </span>
          );
        }
        const on = focus === v.name;
        const label = t(on ? "tj.chipOn" : "tj.chip", { v: name(v.name), n: v.stops });
        return (
          <button
            key={v.name}
            type="button"
            className="tj-chip"
            style={style}
            data-tj-chip={v.name}
            aria-pressed={on}
            aria-label={label}
            title={label}
            onClick={() => toggleFocusVehicle(v.name)}
            onMouseEnter={() => setHoverVehicle(v.name)}
            onMouseLeave={() => setHoverVehicle(null)}
            onFocus={() => setHoverVehicle(v.name)}
            onBlur={() => setHoverVehicle(null)}
          >
            <span className="tj-dot" aria-hidden />
            {name(v.name)}
            <span className="tj-n num" aria-hidden>
              {v.stops}
            </span>
          </button>
        );
      })}
      {idle.length > 0 && (
        <span className="tj-chip" title={t("st.idleTagTitle", { list: idle.map((v) => name(v.name)).join(", ") })} data-tj-idle={idle.length}>
          <span className="tj-dot" style={{ "--tj-c": "var(--faint)" } as CSSProperties} aria-hidden />
          {t("veh.idleCount", { n: idle.length })}
        </span>
      )}
    </div>
  );
}
