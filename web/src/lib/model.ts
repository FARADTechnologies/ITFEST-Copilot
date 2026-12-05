import type { FieldErr, LimitsText, RawSite, SiteRow, VehicleText } from "./types";

export const URGENT_PCT = 85;

/** Integers without decimals, others to two places. */
export function fmt(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

export const joinIds = (ids: readonly string[] | null | undefined, sep = "+") =>
  ids && ids.length ? ids.join(sep) : "none";

export const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

export const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** "Send the truck to A, then B." style list: "A", "A and B", "A, B and C". */
export function sentenceList(ids: readonly string[], last = "then"): string {
  if (ids.length <= 1) return ids.join("");
  return `${ids.slice(0, -1).join(", ")}, ${last} ${ids[ids.length - 1]}`;
}

/** What the dispatcher typed: numbers as numbers, anything else as text so the API names the field. */
export function toValue(raw: unknown): number | string {
  if (typeof raw === "number") return raw;
  const text = String(raw ?? "").trim().replace(",", ".");
  return /^[-+]?\d+(\.\d+)?$/.test(text) ? Number(text) : text;
}

let rowSeq = 0;
export const rowKey = () => `r${Date.now().toString(36)}${(rowSeq++).toString(36)}`;

export function siteRow(site: Partial<RawSite> & { id?: string }): SiteRow {
  return {
    k: rowKey(),
    id: String(site.id ?? ""),
    name: String(site.name ?? ""),
    material: String(site.material ?? ""),
    fill_pct: String(site.fill_pct ?? ""),
    load_kg: String(site.load_kg ?? ""),
    round_trip_min: String(site.round_trip_min ?? ""),
    ...coords(site),
  };
}

/** lat/lng only when both are real numbers (the street map needs both). */
function coords(site: { lat?: unknown; lng?: unknown }): { lat?: number; lng?: number } {
  const lat = typeof site.lat === "number" ? site.lat : NaN;
  const lng = typeof site.lng === "number" ? site.lng : NaN;
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : {};
}

export function sitePayload(row: SiteRow) {
  return {
    id: row.id.trim(),
    name: row.name.trim(),
    material: row.material.trim(),
    fill_pct: toValue(row.fill_pct),
    load_kg: toValue(row.load_kg),
    round_trip_min: toValue(row.round_trip_min),
    ...coords(row),
  };
}

export const limitsPayload = (l: LimitsText) => ({
  capacity_kg: toValue(l.capacity_kg),
  time_limit_min: toValue(l.time_limit_min),
});

export const vehiclePayload = (v: VehicleText) => ({
  id: v.id.trim(),
  capacity_kg: toValue(v.capacity_kg),
  time_limit_min: toValue(v.time_limit_min),
});

export function isUrgentText(fill: string): boolean {
  const v = toValue(fill);
  return typeof v === "number" && v >= URGENT_PCT && v <= 100;
}

export function findRow(rows: SiteRow[], id: string): number {
  const key = String(id).trim().toUpperCase();
  return rows.findIndex((r) => r.id.trim().toUpperCase() === key);
}

export function nextSiteId(rows: SiteRow[]): string {
  const used = new Set(rows.map((r) => r.id.trim().toUpperCase()));
  for (let c = 65; c <= 90; c++) {
    const id = String.fromCharCode(c);
    if (!used.has(id)) return id;
  }
  let n = rows.length + 1;
  while (used.has(`S${n}`)) n++;
  return `S${n}`;
}

// The case guide's starting table; expectations apply only while the sites match it.
export const CASE_SITES: RawSite[] = [
  { id: "A", name: "Building 1", material: "Paper", fill_pct: 90, load_kg: 30, round_trip_min: 15 },
  { id: "B", name: "Cafeteria", material: "Plastic", fill_pct: 95, load_kg: 20, round_trip_min: 20 },
  { id: "C", name: "Residence hall", material: "Glass", fill_pct: 88, load_kg: 25, round_trip_min: 15 },
  { id: "D", name: "Building 2", material: "Paper", fill_pct: 60, load_kg: 10, round_trip_min: 10 },
];

/** Active and completed rows together are the case guide's table (in any order). */
export function sitesMatchCase(rows: SiteRow[]): boolean {
  if (rows.length !== CASE_SITES.length) return false;
  const sorted = rows.map(sitePayload).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return CASE_SITES.every((c, i) => {
    const r = sorted[i];
    return r.id === c.id && r.fill_pct === c.fill_pct && r.load_kg === c.load_kg && r.round_trip_min === c.round_trip_min;
  });
}

// ---- field paths from the API ("sites[2].fill_pct") in the dispatcher's words

const FIELD_NAMES: Record<string, string> = {
  id: "ID",
  name: "name",
  material: "material",
  fill_pct: "fill %",
  load_kg: "load (kg)",
  round_trip_min: "round trip (min)",
  capacity_kg: "weight limit",
  time_limit_min: "time limit",
};

export const PATH_RE = /^(\w+)(?:\[(\d+)\])?(?:\.(\w+))?/;

export interface NamingContext {
  sites: SiteRow[];
  vehicles?: VehicleText[];
  completed: SiteRow[];
}

export function humanField(ctx: NamingContext, field: string): string {
  const m = PATH_RE.exec(field || "");
  if (!m) return field || "input";
  const [, root, index, key] = m;
  const i = index === undefined ? null : Number(index);
  const what = key ? FIELD_NAMES[key] || key : "";
  if (root === "sites" && i !== null) {
    const id = ctx.sites[i]?.id.trim();
    return `Site ${id ? `${id} ` : ""}(row ${i + 1})${what ? ` ${what}` : ""}`;
  }
  if (root === "limits") return what ? what.charAt(0).toUpperCase() + what.slice(1) : "Vehicle limits";
  if (root === "vehicles" && i !== null) {
    const v = ctx.vehicles?.[i];
    return `${v ? v.id : `Vehicle ${i + 1}`}${what ? ` ${what}` : ""}`;
  }
  if ((root === "serviced" || root === "completed") && i !== null) {
    const c = ctx.completed[i];
    return `Collected site ${c ? c.id : i + 1}`;
  }
  if (root === "sites") return "Sites table";
  return "Request";
}

/** Error messages that belong to one input path (exact, or a parent row/object). */
export function errorsFor(errors: FieldErr[], path: string): FieldErr[] {
  return errors.filter((e) => {
    if (e.field === path) return true;
    // whole-row errors ("sites[2]") mark every field of that row
    return path.startsWith(`${e.field}.`) || path.startsWith(`${e.field}[`);
  });
}

/** Explanation lines start with "C (urgent, 88 % ≥ 85 %): ..."; the row already says that. */
export function stripLead(line: string, id: string): string {
  const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rest = line.replace(new RegExp(`^${esc} \\([^)]*\\):?\\s*`), "");
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

export const UNIT = { weight: "kg", time: "min" } as const;
