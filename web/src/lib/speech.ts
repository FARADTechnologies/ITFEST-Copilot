// "Read aloud": the sentence for the driver, built from the plan on screen, spoken with
// the browser's own speechSynthesis (installed voices only, offline, no server call).
// A voice in the selected language is used when the device has one, else English.
import { LANGS, tIn, type Key, type Lang, type Vars } from "@/i18n";
import { fmt } from "./model";
import type { FleetView, SingleView } from "./views";

type T = (key: Key, vars?: Vars) => string;

const stops = (ids: readonly string[]) => ids.join(" → ");
const totals = (tt: T, u: number, w: number, tm: number) =>
  `${tt("kpi.urgent")}: ${u}. ${tt("kpi.load")}: ${fmt(w)} ${tt("u.kg")}. ${tt("kpi.time")}: ${fmt(tm)} ${tt("u.min")}.`;

export function singleSentence(v: SingleView, tt: T): string {
  const planned = v.planned.map((s) => s.id);
  if (v.blocked) {
    const lims = v.excess.map((e) => tt(e.limit === "weight" ? "lim.weight" : "lim.time")).join(` ${tt("and")} `);
    return tt("res.blocked", { limits: lims });
  }
  if (!planned.length && !v.completedIds.length) return tt("res.noTrip");
  if (!planned.length) return `${tt("res.runComplete")} ${stops(v.completedIds)} ${tt("res.collectedEnd")} ${tt("res.nothingElse")}`;
  const lead = v.completedIds.length ? tt("res.nextSend") : tt("res.send");
  return `${lead} ${stops(planned)}. ${totals(tt, v.urgent, v.weight, v.time)}`;
}

export function fleetSentence(v: FleetView, tt: T): string {
  const parts = v.joint.runs.map((r) => {
    if (r.blocked) return `${r.vehicle} ${tt("fleet.blocked", { limits: r.excess.map((e) => tt(e.limit === "weight" ? "lim.weight" : "lim.time")).join(` ${tt("and")} `) })}`;
    if (r.planned.length) return `${r.vehicle} ${tt(r.completed.length ? "fleet.nextGoesTo" : "fleet.goesTo")} ${stops(r.planned)}.`;
    if (r.completed.length) return `${r.vehicle} ${tt("fleet.done", { ids: r.completed.join(", ") })}`;
    return `${r.vehicle} ${tt("fleet.stays")}`;
  });
  parts.push(`${tt("kpi.fleetUrgent")}: ${v.joint.urgent_count}. ${tt("kpi.fleetWeight")}: ${fmt(v.joint.total_weight)} ${tt("u.kg")}.`);
  return parts.join(" ");
}

export function pickVoice(lang: Lang): { voice: SpeechSynthesisVoice; lang: Lang } | null {
  if (typeof speechSynthesis === "undefined") return null;
  const voices = speechSynthesis.getVoices();
  if (!voices.length) return null;
  const code = LANGS.find((l) => l.id === lang)!.bcp47.slice(0, 2);
  const own = voices.find((v) => v.lang.toLowerCase().startsWith(code));
  if (own) return { voice: own, lang };
  const en = voices.find((v) => v.lang.toLowerCase().startsWith("en"));
  return en ? { voice: en, lang: "en" } : null;
}

export function speak(build: (tt: T) => string, lang: Lang, onEnd: () => void): boolean {
  const pick = pickVoice(lang);
  if (!pick) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(build((k, vars) => tIn(pick.lang, k, vars)));
  u.voice = pick.voice;
  u.lang = pick.voice.lang;
  u.rate = 0.98;
  u.onend = onEnd;
  u.onerror = onEnd;
  speechSynthesis.speak(u);
  return true;
}
