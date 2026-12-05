// What to do with a point picked on the street map (address search or a map click): a new depot
// there (and which vehicles to base at it), move an existing depot there, or add a container.
// Positions only change the street map (routes, road km, the simulation); plans still come from
// the site rows' round_trip_min.
import { MapPin, MapPinPlus, Move, PackagePlus, Warehouse, X } from "lucide-react";
import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { useT } from "@/i18n";
import { addDepot, moveDepot, setActiveDepot, setHome, useDepots, useSetup, type Depot } from "@/lib/setup";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { useLiveModel } from "./live";
import { formatDistance, roadRoute } from "./roads";
import { vehicleLabel } from "./SetupPanel";
import { useSimRuns } from "./simRuns";

const KX = 111_320 * Math.cos((51.09 * Math.PI) / 180);
const KY = 110_574;
const straightM = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.hypot((a.lng - b.lng) * KX, (a.lat - b.lat) * KY);

export function PlaceCard({ at, label, onClose, onAddContainer }: { at: { lat: number; lng: number }; label?: string; onClose: () => void; onAddContainer: () => void }) {
  const t = useT();
  const titleId = useId();
  const selectId = useId();
  const map = useStore((s) => s.defaults?.map);
  const { list, active } = useDepots(map);
  const homes = useSetup((s) => s.homes);
  const { model } = useLiveModel();
  const vehicles = useSimRuns(model).vehicles;
  const here = `${at.lat.toFixed(6)},${at.lng.toFixed(6)}`;

  // what this card did at this point (forgotten when the point changes)
  const [created, setCreated] = useState<{ id: string; at: string } | null>(null);
  const [moved, setMoved] = useState<{ name: string; at: string } | null>(null);
  const [moveId, setMoveId] = useState<string>("");

  const depotName = (d: Depot) => d.name || t("map.depot");
  const newDepot = created?.at === here ? list.find((d) => d.id === created.id) : undefined;
  const movable = list.filter((d) => d.id !== newDepot?.id);
  const target = movable.find((d) => d.id === moveId) ?? movable.find((d) => d.id === active?.id) ?? movable[0];

  // nearest depot by road (round trip), else in a straight line when no road is close
  const depotsKey = list.map((d) => `${d.id}@${d.lat},${d.lng}`).join(";");
  const nearest = useMemo(() => {
    let road: { d: Depot; m: number } | null = null;
    let line: { d: Depot; m: number } | null = null;
    for (const d of list) {
      if (d.id === newDepot?.id) continue;
      const r = roadRoute({ lat: d.lat, lng: d.lng }, at);
      if (r && (!road || r.roundTripM < road.m)) road = { d, m: r.roundTripM };
      const s = straightM(d, at);
      if (!line || s < line.m) line = { d, m: s };
    }
    return road ? { ...road, road: true } : line ? { ...line, road: false } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depotsKey, here, newDepot?.id]);

  const dist = (m: number) => formatDistance(m, t("u.km"), t("u.m"));

  const onNewDepot = () => {
    const before = active?.id;
    const d = addDepot(map, at, (n) => t("setup.depot.newName", { n }));
    // addDepot makes the new depot the active one; keep the previous active depot so vehicles
    // only move here when the dispatcher bases them here (chips below)
    if (before) setActiveDepot(before);
    setCreated({ id: d.id, at: here });
  };

  const onMove = () => {
    if (!target) return;
    moveDepot(map, target.id, at);
    setMoved({ name: depotName(target), at: here });
  };

  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation(); // the dock must not close too
    onClose();
  };

  return (
    <section data-place-card aria-labelledby={titleId} onKeyDown={onKey} className="as-card space-y-2.5">
      <header className="flex items-start gap-2">
        <span className="as-ico mt-0.5" data-kind="pin" aria-hidden>
          <MapPin className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id={titleId} className="text-[13px] leading-snug font-semibold break-words text-ink">
            {label || t("as.picked")}
          </h3>
          <p className="num text-[11px] text-muted">
            <span className="sr-only">{t("as.coords")}: </span>
            {at.lat.toFixed(4)}, {at.lng.toFixed(4)}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label={t("as.close")} title={t("as.close")} className="as-x" data-action="close">
          <X className="size-3.5" />
        </button>
      </header>

      <p className="flex items-start gap-1.5 text-[11.5px] text-ink-2" data-nearest-depot>
        <Warehouse className="mt-px size-3.5 flex-none text-muted" aria-hidden />
        <span className="min-w-0">
          {nearest
            ? t(nearest.road ? "as.nearest" : "as.nearestLine", { name: depotName(nearest.d), dist: dist(nearest.m) })
            : t("as.noDepot")}
        </span>
      </p>

      <div className="space-y-1.5">
        {/* new depot here + which vehicles to base at it */}
        {newDepot ? (
          <div className="as-box space-y-1.5" role="group" aria-label={t("as.baseHere")} data-base-vehicles>
            <p className="text-[12px] font-semibold text-ink" aria-live="polite">
              {t("as.created", { name: depotName(newDepot) })}
            </p>
            {vehicles.length ? (
              <>
                <p className="text-[11.5px] text-ink-2">{t("as.baseHere")}</p>
                <div className="flex flex-wrap gap-1">
                  {vehicles.map((v) => {
                    const on = homes[v.name] === newDepot.id;
                    const name = vehicleLabel(v.name, t);
                    return (
                      <button
                        key={v.name}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setHome(v.name, on ? null : newDepot.id)}
                        aria-label={t("as.baseVehicle", { v: name, name: depotName(newDepot) })}
                        className="as-chip"
                        style={{ ["--as-c" as string]: v.colour }}
                        data-base-vehicle={v.name}
                      >
                        <span className="as-dot" aria-hidden />
                        {name}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-muted">{t("as.baseNote")}</p>
              </>
            ) : (
              <p className="text-[11px] text-muted">{t("as.noVehicles")}</p>
            )}
          </div>
        ) : (
          <button type="button" onClick={onNewDepot} className="as-btn is-primary" data-action="new-depot">
            <MapPinPlus className="size-3.5 flex-none" aria-hidden />
            <span className="truncate">{t("as.newDepot")}</span>
          </button>
        )}

        {/* move an existing depot here */}
        {target && (
          <div className={cn("flex min-w-0 gap-1.5", movable.length > 1 ? "flex-wrap" : "")}>
            {movable.length > 1 && (
              <>
                <label htmlFor={selectId} className="sr-only">
                  {t("as.moveWhich")}
                </label>
                <select id={selectId} value={target.id} onChange={(e) => setMoveId(e.target.value)} className="as-select min-w-0 flex-1" data-move-depot-select>
                  {movable.map((d) => (
                    <option key={d.id} value={d.id}>
                      {depotName(d)}
                    </option>
                  ))}
                </select>
              </>
            )}
            <button type="button" onClick={onMove} className={cn("as-btn", movable.length > 1 ? "w-auto flex-none" : "")} data-action="move-depot">
              <Move className="size-3.5 flex-none" aria-hidden />
              <span className="truncate">{movable.length > 1 ? t("as.moveDepot") : t("as.moveNamed", { name: depotName(target) })}</span>
            </button>
          </div>
        )}
        {moved?.at === here && (
          <p className="text-[11.5px] text-ink-2" aria-live="polite" data-moved>
            {t("as.moved", { name: moved.name })}
          </p>
        )}

        <button type="button" onClick={onAddContainer} className="as-btn" data-action="add-container">
          <PackagePlus className="size-3.5 flex-none" aria-hidden />
          <span className="truncate">{t("as.addContainer")}</span>
        </button>
      </div>

      <p className="text-[11px] leading-snug text-muted">{t("as.note")}</p>
    </section>
  );
}
