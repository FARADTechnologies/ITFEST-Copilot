import { Equal, Scale, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { useMemo } from "react";
import { Details, Meter, SiteToken, WhyButton } from "@/components/bits";
import { ErrorList, ExpectCard, NumberField, ScenarioPicker, SitesTable, StaleNotice } from "@/components/inputs";
import { EmptyState, PlanningLayout, RailCard } from "@/components/layout";
import { Num, Pill, SectionTitle } from "@/components/ui";
import { tk, useT } from "@/i18n";
import { fmt, sameList } from "@/lib/model";
import { explanation, waitReason } from "@/lib/reasons";
import { COMPARE_SCENARIOS, compareCheck, compareScenario } from "@/lib/scenarios";
import { loadCompare, setLimit, useStore } from "@/lib/store";
import type { Plan, SiteOut } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { CompareView as CV } from "@/lib/views";
import { MapSlot } from "@/map/MapSlot";
import { compareMap } from "@/map/models";

export function ComparePage() {
  const t = useT();
  const st = useStore((s) => s.compare);
  const rt = useStore((s) => s.rt.compare);
  const sc = compareScenario(st.scenario);
  const check = useMemo(() => compareCheck(st), [st]);
  const v = rt.last?.view ?? null;
  const fresh = !!v && !rt.errors.length && !rt.offline;
  const model = useMemo(() => (v ? compareMap(v) : null), [v]);
  const stateOf = (id: string) => (v?.plan.selected.includes(id) ? ("v1" as const) : ("wait" as const));

  const rail = (
    <RailCard>
      <div>
        <SectionTitle>{t("in.scenario")}</SectionTitle>
        <ScenarioPicker prefix="c" value={sc.id} options={COMPARE_SCENARIOS} onChange={(id) => loadCompare(id)} />
        <div className="mt-3">
          <ExpectCard note={tk(`sc.c.${sc.id}.n`, sc.note)} check={check} view={v} fresh={fresh} onReload={() => loadCompare(sc.id)} />
        </div>
      </div>
      <div>
        <SectionTitle>{t("in.limits")}</SectionTitle>
        <div className="grid grid-cols-2 gap-2.5">
          <NumberField big label={t("in.capacity")} unit={t("u.kg")} path="limits.capacity_kg" value={st.limits.capacity_kg} errors={rt.errors} onChange={(x) => setLimit("compare", "capacity_kg", x)} />
          <NumberField big label={t("in.time")} unit={t("u.min")} path="limits.time_limit_min" value={st.limits.time_limit_min} errors={rt.errors} onChange={(x) => setLimit("compare", "time_limit_min", x)} />
        </div>
      </div>
      <div>
        <SectionTitle aside={t("in.sites", { n: st.sites.length })}>{t("in.containers")}</SectionTitle>
        <SitesTable tab="compare" rows={st.sites} errors={rt.errors} stateOf={stateOf} />
      </div>
      <ErrorList errors={rt.errors} ctx={{ sites: st.sites, completed: [] }} />
    </RailCard>
  );

  const main = (
    <>
      <StaleNotice tab="compare" />
      {v ? (
        <div className={cn("space-y-4 transition-opacity duration-300", !fresh && "opacity-60")}>
          <Verdict v={v} />
          <div className="grid gap-4 md:grid-cols-2">
            <Method title={t("cmp.planner")} sub={t("cmp.plannerSub")} plan={v.plan} v={v} other={v.baseline} accent />
            <Method title={t("cmp.baseline")} sub={t("cmp.baselineSub")} plan={v.baseline} v={v} other={v.plan} />
          </div>
          <Trace v={v} />
        </div>
      ) : (
        <EmptyState>{rt.errors.length ? t("calc.fixFirst") : rt.offline ? t("err.offline") : t("calc.first")}</EmptyState>
      )}
    </>
  );

  return <PlanningLayout rail={rail} main={main} map={<MapSlot model={model} />} />;
}

function verdictText(v: CV, t: ReturnType<typeof useT>): string {
  const c = v.comparison;
  const ug = Number(c.urgent_gain);
  const wg = Number(c.weight_gain);
  const td = Number(c.time_diff);
  if (c.equal) return sameList(v.plan.selected, v.baseline.selected) ? t("cmp.sameRun") : t("cmp.sameTotals");
  if (ug > 0) return t("cmp.moreUrgent", { n: ug });
  if (ug === 0 && wg > 0) return t("cmp.moreKg", { kg: fmt(wg) });
  if (ug === 0 && wg === 0 && td < 0) return t("cmp.lessTime", { min: fmt(-td) });
  return t("cmp.different");
}

function Verdict({ v }: { v: CV }) {
  const t = useT();
  const c = v.comparison;
  const deltas = [
    { label: t("cmp.urgent"), value: Number(c.urgent_gain), unit: "", good: Number(c.urgent_gain) > 0 },
    { label: t("cmp.weight"), value: Number(c.weight_gain), unit: t("u.kg"), good: Number(c.weight_gain) > 0 },
    { label: t("cmp.time"), value: Number(c.time_diff), unit: t("u.min"), good: Number(c.time_diff) < 0 },
  ];
  return (
    <section className="card p-5 sm:p-6" data-tour="headline">
      <div className="flex items-start gap-3">
        <span className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-md", c.equal ? "bg-surface-2 text-ink-2" : "bg-v1-soft text-v1-strong")}>
          {c.equal ? <Equal className="size-5" /> : <Sparkles className="size-5" />}
        </span>
        <h1 className="text-[clamp(20px,2vw,27px)] leading-[1.3] font-semibold tracking-[-0.02em]">{verdictText(v, t)}</h1>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2.5" data-tour="numbers">
        {deltas.map((d) => (
          <div key={d.label} className="rounded-md bg-surface-2/70 px-3.5 py-3 dark:bg-surface-2">
            <div className="truncate text-[12px] font-medium text-muted">{d.label}</div>
            <div className={cn("mt-1 flex items-baseline gap-1", d.good ? "text-v1-strong" : d.value === 0 ? "text-ink" : "text-urgent")}>
              <Num value={d.value} prefix={d.value > 0 ? "+" : ""} className="text-[26px] leading-none font-semibold" />
              <span className="text-[13px] font-medium text-muted">{d.unit}</span>
            </div>
            <div className="mt-1 text-[11px] text-faint">{t("cmp.vsBaseline")}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Method({ title, sub, plan, other, v, accent = false }: { title: string; sub: string; plan: Plan; other: Plan; v: CV; accent?: boolean }) {
  const t = useT();
  const only = plan.selected.filter((id) => !other.selected.includes(id));
  const urgentLeft = plan.deferred.filter((d) => d.urgent);
  const bar = (used: number, limit: number, key: "load_kg" | "round_trip_min") => (
    <Meter labels limit={limit} segments={plan.selected.map((id) => ({ id, value: Number(v.byId[id]?.[key] ?? 0), kind: accent ? "v1" : "wait" }))} className={cn(used > limit && "bg-urgent-soft")} />
  );
  return (
    <motion.section layout className={cn("card flex flex-col p-5", accent && "ring-2 ring-v1/40")}>
      <div className="flex items-start gap-2.5">
        <span className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-md", accent ? "bg-v1 text-white" : "bg-surface-2 text-ink-2")}>
          {accent ? <Sparkles className="size-4" /> : <Scale className="size-4" />}
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <p className="text-[12px] text-muted">{sub}</p>
        </div>
      </div>
      <div className="mt-4 flex min-h-10 flex-wrap items-center gap-1.5">
        {plan.selected.length ? (
          plan.selected.map((id, i) => (
            <span key={id} className="inline-flex items-center gap-1.5">
              {i > 0 && <span className="text-faint">→</span>}
              <span className={cn("rounded-full p-0.5", only.includes(id) && "ring-2 ring-warn")}>
                <SiteToken id={id} kind={accent ? "v1" : "done"} urgent={!!v.byId[id]?.urgent} size="lg" />
              </span>
            </span>
          ))
        ) : (
          <span className="text-[13px] text-muted">—</span>
        )}
      </div>
      <div className="num mt-4 grid grid-cols-3 gap-2 text-[12px]">
        <div>
          <div className="font-sans whitespace-nowrap text-muted">{t("cmp.urgent")}</div>
          <div className="text-[18px] font-semibold text-ink">{plan.urgent_count}</div>
        </div>
        <div>
          <div className="font-sans whitespace-nowrap text-muted">{t("cmp.weight")}</div>
          <div className="text-[18px] font-semibold">{fmt(plan.total_weight)} <span className="text-[12px] text-muted">/ {fmt(v.limits.kg)}</span></div>
          <div className="mt-1">{bar(Number(plan.total_weight), v.limits.kg, "load_kg")}</div>
        </div>
        <div>
          <div className="font-sans whitespace-nowrap text-muted">{t("cmp.time")}</div>
          <div className="text-[18px] font-semibold">{fmt(plan.total_time)} <span className="text-[12px] text-muted">/ {fmt(v.limits.min)}</span></div>
          <div className="mt-1">{bar(Number(plan.total_time), v.limits.min, "round_trip_min")}</div>
        </div>
      </div>
      {only.length > 0 && (
        <p className="mt-3 text-[12px] font-medium text-warn">
          {accent ? t("cmp.onlyPlanner") : t("cmp.onlyBaseline")}: {only.join(", ")}
        </p>
      )}
      <div className="mt-4 border-t pt-3">
        <div className="eyebrow mb-2">{t("cmp.urgentLeft")}</div>
        {urgentLeft.length ? (
          <ul className="space-y-1.5">
            {urgentLeft.map((d) => (
              <li key={d.id} className="flex items-center gap-2 text-[12.5px]">
                <SiteToken id={d.id} kind="wait" urgent size="sm" />
                <span className="min-w-0 flex-1 leading-snug text-ink-2">{waitReason(d)}</span>
                {accent && <WhyButton id={`cmp-${d.id}`} title={t("why.title", { id: d.id })} lines={explanation(d.explanation, d.id)} />}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12.5px] text-muted">{t("cmp.none")}</p>
        )}
      </div>
    </motion.section>
  );
}

interface TraceStep {
  s: SiteOut;
  taken: boolean;
  text: string;
}

/** The simple rule's decisions, one site at a time, from the same rows the API used. */
function baselineTrace(sites: SiteOut[], limits: { kg: number; min: number }, t: ReturnType<typeof useT>): TraceStep[] {
  const ordered = [...sites].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const eps = 1e-9;
  let w = 0;
  let tm = 0;
  return ordered.map((s) => {
    const nw = w + Number(s.load_kg);
    const nt = tm + Number(s.round_trip_min);
    const okW = nw <= limits.kg + eps;
    const okT = nt <= limits.min + eps;
    if (okW && okT) {
      w = nw;
      tm = nt;
      return { s, taken: true, text: t("cmp.taken", { kg: fmt(w), lkg: fmt(limits.kg), min: fmt(tm), lmin: fmt(limits.min) }) };
    }
    const why = [okW ? "" : `${t("lim.weight")} ${fmt(nw)} > ${fmt(limits.kg)} ${t("u.kg")}`, okT ? "" : `${t("lim.time")} ${fmt(nt)} > ${fmt(limits.min)} ${t("u.min")}`]
      .filter(Boolean)
      .join(` ${t("and")} `);
    return { s, taken: false, text: t("cmp.skipped", { why }) };
  });
}

function Trace({ v }: { v: CV }) {
  const t = useT();
  const trace = baselineTrace(v.sitesIn, v.limits, t);
  // Shown only when it reproduces the API's baseline exactly (it is a narration, not a planner).
  if (!trace.length || !sameList(trace.filter((x) => x.taken).map((x) => x.s.id), v.baseline.selected)) return null;
  return (
    <Details id="baseline-trace" title={t("cmp.trace")} summary={<span className="num">{trace.map((x) => `${x.s.id}${x.taken ? "✓" : "✕"}`).join("  ")}</span>} defaultOpen>
      <ol className="space-y-1.5">
        {trace.map((x, i) => (
          <motion.li
            key={x.s.id}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
            className={cn("flex items-center gap-3 rounded-md px-3 py-2 text-[13px]", x.taken ? "bg-surface-2/70 dark:bg-surface-2" : "text-muted")}
          >
            <span className="num w-4 text-[11px] text-faint">{i + 1}</span>
            <SiteToken id={x.s.id} kind={x.taken ? "done" : "wait"} urgent={x.s.urgent} size="sm" />
            <span className="num w-28 shrink-0 text-[12px] text-muted">
              {fmt(x.s.load_kg)} {t("u.kg")} · {fmt(x.s.round_trip_min)} {t("u.min")}
            </span>
            <span className="num min-w-0">{x.text}</span>
            {!x.taken && x.s.urgent && <Pill tone="urgent" className="ml-auto">{t("fleet.urgentTag")}</Pill>}
          </motion.li>
        ))}
      </ol>
    </Details>
  );
}
