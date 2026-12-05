// One-line reasons for waiting / unserved sites, worded from the API's structured fields
// (no recalculation), in the selected language.
import { t } from "@/i18n";
import { fmt } from "./model";
import type { Deferred, SiteOut, Unserved } from "./types";

/** `replan`: the limits checked are what is left after collected sites, so a site that breaks
 *  them is not "too big on its own" but bigger than what is left ("needs 25 kg, 0 kg left"). */
export function waitReason(d: Deferred, replan = false): string {
  if (d.alone_exceeds.length) {
    if (replan) {
      const parts = d.alone_exceeds
        .map((e) => t("r.leftPart", { need: fmt(e.needed), left: fmt(e.allowed), u: t(e.limit === "weight" ? "u.kg" : "u.min") }))
        .join(", ");
      return t(d.urgent ? "r.leftU" : "r.left", { parts });
    }
    const parts = d.alone_exceeds
      .map((e) => `${fmt(e.needed)} > ${fmt(e.allowed)} ${t(e.limit === "weight" ? "u.kg" : "u.min")}`)
      .join(", ");
    return t(d.urgent ? "r.aloneU" : "r.alone", { parts });
  }
  const lims = (d.blocking_limits.length ? d.blocking_limits : d.exceeds_if_added.map((e) => e.limit)) as string[];
  const w = lims.includes("weight");
  const tm = lims.includes("time");
  const k = w && tm ? "both" : w ? "room" : "time";
  return t(`r.${k}${d.urgent ? "U" : ""}` as "r.room");
}

export function needs(s: SiteOut | undefined): string {
  return s ? `${fmt(s.load_kg)} ${t("u.kg")} · ${fmt(s.round_trip_min)} ${t("u.min")}` : "";
}

export function unservedReason(u: Unserved): string {
  if (u.no_vehicle_can_serve) return t(u.urgent ? "r.fleetNoneU" : "r.fleetNone");
  const lims = new Set(u.if_added.flatMap(([, ex]) => ex.map((e) => e.limit)));
  const k = lims.has("weight") && lims.has("time") ? "Both" : lims.has("weight") ? "Room" : "Time";
  return t(`r.fleet${k}${u.urgent ? "U" : ""}` as "r.fleetRoom");
}

/** Planner explanation lines; the first repeats "C (urgent, 88 % ≥ 85 %):", drop that lead. */
export function explanation(lines: string[], id: string): string[] {
  const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return lines
    .map((line, i) => (i === 0 ? line.replace(new RegExp(`^${esc} \\([^)]*\\):?\\s*`), "") : line))
    .filter((l) => l.trim() && !/is not served:$/.test(l))
    .map((l) => l.charAt(0).toUpperCase() + l.slice(1));
}
