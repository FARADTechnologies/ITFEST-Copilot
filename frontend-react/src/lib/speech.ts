// The sentence "Read aloud" speaks, built from the plan the API returned. No planning here:
// every number and site ID comes from the view model the screen already shows.
import { fmt } from "./model";
import type { Excess } from "./types";
import type { FleetView, SingleView } from "./views";

const plural = (n: number | string, word: string) => `${fmt(n)} ${word}${Number(n) === 1 ? "" : "s"}`;
const kg = (n: number | string) => plural(n, "kilogram");
const min = (n: number | string) => plural(n, "minute");
const urgent = (n: number) => plural(n, "urgent site");

/** "A", "A, then B", "A, B, then C": the order the truck drives. */
function stops(ids: readonly string[]): string {
  if (ids.length <= 1) return ids.join("");
  return `${ids.slice(0, -1).join(", ")}, then ${ids[ids.length - 1]}`;
}

/** "A", "A and B", "A, B and C": collected sites, no order implied. */
function both(ids: readonly string[]): string {
  if (ids.length <= 1) return ids.join("");
  return `${ids.slice(0, -1).join(", ")} and ${ids[ids.length - 1]}`;
}

function over(excess: readonly Excess[]): string {
  return excess.map((e) => `${e.limit} limit by ${e.limit === "weight" ? kg(e.excess) : min(e.excess)}`).join(" and ");
}

export function singleSentence(v: SingleView): string {
  const planned = v.planned.map((s) => s.id);
  if (v.mode === "plan") {
    if (!planned.length) return `No trip fits within ${kg(v.limits.kg)} and ${min(v.limits.min)}.`;
    return `Send the truck to ${stops(planned)}. ${urgent(v.urgent)}, ${kg(v.weight)}, ${min(v.time)}.`;
  }
  const done = `${both(v.completedIds)} ${v.completedIds.length === 1 ? "is" : "are"} collected.`;
  if (v.blocked) return `${done} New trips are blocked: the truck is over its ${over(v.excess)}.`;
  if (!planned.length) return `${done} Nothing else fits. Return to the depot.`;
  return `${done} Next, send the truck to ${stops(planned)}. Run total: ${urgent(v.urgent)}, ${kg(v.weight)}, ${min(v.time)}.`;
}

export function fleetSentence(v: FleetView): string {
  const parts = v.joint.runs.map((r) => {
    if (r.blocked) return `${r.vehicle} is blocked: over its ${over(r.excess)}.`;
    if (r.planned.length && r.completed.length)
      return `${r.vehicle} has collected ${both(r.completed)} and goes next to ${stops(r.planned)}.`;
    if (r.planned.length) return `${r.vehicle} goes to ${stops(r.planned)}.`;
    if (r.completed.length) return `${r.vehicle} is done after ${both(r.completed)}.`;
    return `${r.vehicle} stays at the depot.`;
  });
  parts.push(`In total ${urgent(v.joint.urgent_count)} and ${kg(v.joint.total_weight)}.`);
  return parts.join(" ");
}
