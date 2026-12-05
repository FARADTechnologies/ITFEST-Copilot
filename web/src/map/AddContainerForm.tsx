// Add a container at a picked point (address search or a map click) as a NEW SITE ROW of the
// current page. The planner then plans it like any other row; the backend is unchanged.
// The round trip minutes are only suggested from the road distance (an estimate) and stay editable.
import { PackagePlus, Route, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useT, type Key } from "@/i18n";
import { nextSiteId, URGENT_PCT } from "@/lib/model";
import { useDepots, type Depot } from "@/lib/setup";
import { DRIVE_KMH } from "@/lib/sim";
import { addSiteAt, rowsTabOf, useStore } from "@/lib/store";
import { formatDistance, roadRoute } from "./roads";

/** Stored values stay English like the existing rows; only the labels are translated. */
const MATERIALS = ["Paper", "Plastic", "Glass", "Metal", "Mixed"] as const;
type Material = (typeof MATERIALS)[number];
const MAT_KEY: Record<Material, Key> = {
  Paper: "ac.mat.paper",
  Plastic: "ac.mat.plastic",
  Glass: "ac.mat.glass",
  Metal: "ac.mat.metal",
  Mixed: "ac.mat.mixed",
};

/** Minutes at the bin added to the driving time of the suggestion. */
const STOP_MIN = 6;
const NAME_MAX = 60;

const num = (s: string): number | null => {
  const v = s.trim().replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const clean = (s: string) => s.trim().replace(",", ".");

type Field = "name" | "fill" | "load" | "trip";

export function AddContainerForm({
  at,
  label,
  onDone,
  onCancel,
}: {
  at: { lat: number; lng: number };
  label?: string;
  onDone: (id: string) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const uid = useId();
  const fid = (f: string) => `${uid}-${f}`;
  const tab = rowsTabOf(useStore((s) => s.tab));
  const map = useStore((s) => s.defaults?.map);
  const { list } = useDepots(map);
  const sites = useStore((s) => (tab ? s[tab].sites : null));
  const completed = useStore((s) => (tab && "completed" in s[tab] ? (s[tab] as { completed: typeof s.single.completed }).completed : null));
  const nextId = useMemo(() => (sites ? nextSiteId([...sites, ...(completed ?? [])]) : null), [sites, completed]);

  // shortest road round trip from any depot -> suggested minutes (ceil to 5)
  const here = `${at.lat.toFixed(6)},${at.lng.toFixed(6)}`;
  const depotsKey = list.map((d) => `${d.id}@${d.lat},${d.lng}`).join(";");
  const suggest = useMemo(() => {
    let best: { d: Depot; m: number } | null = null;
    for (const d of list) {
      const r = roadRoute({ lat: d.lat, lng: d.lng }, at);
      if (r && (!best || r.roundTripM < best.m)) best = { d, m: r.roundTripM };
    }
    if (!best) return null;
    const drive = (best.m / 1000 / DRIVE_KMH) * 60;
    return { depot: best.d, m: best.m, min: Math.max(5, Math.ceil((drive + STOP_MIN) / 5) * 5) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depotsKey, here]);

  // null = follow the default (label / suggestion) until the dispatcher types
  const [name, setName] = useState<string | null>(null);
  const [material, setMaterial] = useState<Material>("Mixed");
  const [fill, setFill] = useState("70");
  const [load, setLoad] = useState("15");
  const [trip, setTrip] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  const defaultName = (label?.trim() || t("ac.defaultName")).slice(0, NAME_MAX);
  const nameV = name ?? defaultName;
  const tripV = trip ?? (suggest ? String(suggest.min) : "");

  const fillN = num(fill);
  const loadN = num(load);
  const tripN = num(tripV);
  const errors: Partial<Record<Field, Key>> = {};
  if (!nameV.trim()) errors.name = "ac.err.name";
  if (fillN === null || fillN < 0 || fillN > 100) errors.fill = "ac.err.fill";
  if (loadN === null || loadN <= 0) errors.load = "ac.err.load";
  if (tripN === null || tripN <= 0) errors.trip = suggest ? "ac.err.trip" : "ac.err.tripNoRoad";
  const urgent = fillN !== null && fillN >= URGENT_PCT && fillN <= 100;

  const firstRef = useRef<HTMLInputElement>(null);
  const refs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});
  useEffect(() => {
    const el = firstRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.select();
  }, [here]);

  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation(); // the side card / dock must not close too
    onCancel();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!tab) return;
    const bad = (["name", "fill", "load", "trip"] as Field[]).find((f) => errors[f]);
    if (bad) {
      setTried(true);
      refs.current[bad]?.focus();
      return;
    }
    const { id } = addSiteAt(tab, {
      name: nameV.trim(),
      material,
      fill_pct: clean(fill),
      load_kg: clean(load),
      round_trip_min: clean(tripV),
      lat: at.lat,
      lng: at.lng,
    });
    onDone(id);
  };

  const dist = (m: number) => formatDistance(m, t("u.km"), t("u.m"));
  const show = (f: Field) => tried && !!errors[f];
  const inputProps = (f: Field) => ({
    id: fid(f),
    ref: (el: HTMLInputElement | null) => {
      refs.current[f] = el;
      if (f === "name") firstRef.current = el;
    },
    "data-field": f,
    "aria-invalid": show(f) || undefined,
    "aria-describedby": [show(f) && fid(`${f}-err`), f === "trip" && fid("trip-hint"), f === "fill" && urgent && fid("urgent")].filter(Boolean).join(" ") || undefined,
    className: "ac-input num",
  });
  const err = (f: Field) =>
    show(f) ? (
      <p id={fid(`${f}-err`)} className="ac-err">
        {t(errors[f]!)}
      </p>
    ) : null;

  const header = (
    <header className="flex items-start gap-2">
      <span className="ac-ico mt-0.5" aria-hidden>
        <PackagePlus className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 id={fid("title")} className="text-[13px] leading-snug font-semibold text-ink">
          {t("ac.title")}
        </h3>
        <p className="text-[11px] break-words text-muted">
          {label ? <span className="text-ink-2">{label} · </span> : null}
          <span className="num">
            <span className="sr-only">{t("ac.coords")}: </span>
            {at.lat.toFixed(4)}, {at.lng.toFixed(4)}
          </span>
        </p>
      </div>
      <button type="button" onClick={onCancel} aria-label={t("ac.cancel")} title={t("ac.cancel")} className="ac-x" data-action="add-container-close">
        <X className="size-3.5" />
      </button>
    </header>
  );

  if (!tab)
    return (
      <section data-add-container-form data-state="no-page" aria-labelledby={fid("title")} onKeyDown={onKey} className="min-w-0 space-y-2.5">
        {header}
        <p className="text-[12px] text-muted" role="status">
          {t("ac.noPage", { a: t("nav.single"), b: t("nav.fleet"), c: t("nav.compare") })}
        </p>
        <div className="flex justify-end">
          <button type="button" onClick={onCancel} className="ac-btn" data-action="add-container-cancel">
            {t("ac.cancel")}
          </button>
        </div>
      </section>
    );

  return (
    <form data-add-container-form aria-labelledby={fid("title")} onSubmit={submit} onKeyDown={onKey} noValidate className="min-w-0 space-y-2.5">
      {header}

      <div className="space-y-1">
        <label htmlFor={fid("name")} className="ac-label">
          {t("ac.name")}
        </label>
        <input
          {...inputProps("name")}
          className="ac-input"
          type="text"
          maxLength={NAME_MAX}
          autoComplete="off"
          value={nameV}
          onChange={(e) => setName(e.target.value)}
        />
        {err("name")}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0 space-y-1">
          <label htmlFor={fid("material")} className="ac-label">
            {t("ac.material")}
          </label>
          <select
            id={fid("material")}
            data-field="material"
            value={material}
            onChange={(e) => setMaterial(e.target.value as Material)}
            className="ac-input ac-select"
          >
            {MATERIALS.map((m) => (
              <option key={m} value={m}>
                {t(MAT_KEY[m])}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0 space-y-1">
          <label htmlFor={fid("fill")} className="ac-label flex items-center gap-1.5">
            {t("ac.fill")}
            {urgent ? (
              <span id={fid("urgent")} className="ac-urgent" data-urgent>
                {t("ac.urgent")}
              </span>
            ) : null}
          </label>
          <input {...inputProps("fill")} type="text" inputMode="decimal" value={fill} onChange={(e) => setFill(e.target.value)} />
          {err("fill")}
        </div>
        <div className="min-w-0 space-y-1">
          <label htmlFor={fid("load")} className="ac-label">
            {t("ac.load")}
          </label>
          <input {...inputProps("load")} type="text" inputMode="decimal" value={load} onChange={(e) => setLoad(e.target.value)} />
          {err("load")}
        </div>
        <div className="min-w-0 space-y-1">
          <label htmlFor={fid("trip")} className="ac-label">
            {t("ac.trip")}
          </label>
          <input
            {...inputProps("trip")}
            type="text"
            inputMode="decimal"
            required={!suggest}
            value={tripV}
            onChange={(e) => setTrip(e.target.value)}
          />
          {err("trip")}
        </div>
      </div>

      <div id={fid("trip-hint")} className="ac-hint" data-trip-suggestion={suggest ? suggest.min : "none"}>
        <Route className="mt-px size-3.5 flex-none text-muted" aria-hidden />
        <div className="min-w-0 flex-1">
          {suggest ? (
            <>
              <p>
                {t("ac.suggest", {
                  min: suggest.min,
                  dist: dist(suggest.m),
                  depot: suggest.depot.name || t("map.depot"),
                  kmh: DRIVE_KMH,
                  stop: STOP_MIN,
                })}
              </p>
              {tripV.trim() !== String(suggest.min) ? (
                <button type="button" className="ac-link" onClick={() => setTrip(null)} data-action="add-container-apply-trip">
                  {t("ac.apply", { min: suggest.min })}
                </button>
              ) : null}
            </>
          ) : (
            <p>{t("ac.noRoad")}</p>
          )}
        </div>
      </div>

      <p className="text-[11px] text-muted" data-add-container-note>
        {nextId ? t("ac.rowId", { id: nextId, page: t(`nav.${tab}` as Key) }) : t("ac.rowNext", { page: t(`nav.${tab}` as Key) })}{" "}
        {t("ac.note")}
      </p>

      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <button type="button" onClick={onCancel} className="ac-btn" data-action="add-container-cancel">
          {t("ac.cancel")}
        </button>
        <button type="submit" className="ac-btn is-primary" data-action="add-container-submit">
          <PackagePlus className="size-3.5" aria-hidden />
          {t("ac.submit")}
        </button>
      </div>
    </form>
  );
}
