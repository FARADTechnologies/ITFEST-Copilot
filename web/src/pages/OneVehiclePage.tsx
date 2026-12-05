import { ArrowRightLeft, CircleCheck, OctagonAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo } from "react";
import { Banner, Details, Formula, Kpi, LimitGap, Meter, SiteToken, WhyButton, type Segment } from "@/components/bits";
import { CollectedList, ErrorList, ExpectCard, NumberField, ScenarioPicker, SitesTable, StaleNotice, stepLabel } from "@/components/inputs";
import { EmptyState, PlanningLayout, RailCard } from "@/components/layout";
import { OperationLog, RunLane, SpeakButton, StopSentence } from "@/components/results";
import { Button, Pill, SectionTitle } from "@/components/ui";
import { tk, useT } from "@/i18n";
import { findRow, fmt, hhmm } from "@/lib/model";
import { explanation, needs, waitReason } from "@/lib/reasons";
import { SINGLE_SCENARIOS, singleCheck, singleScenario } from "@/lib/scenarios";
import { singleSentence } from "@/lib/speech";
import { collect, loadCompare, loadSingle, runSingleStep, setLimit, setTab, undoCollect, useStore } from "@/lib/store";
import type { Deferred } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { SingleView as SV } from "@/lib/views";
import { MapSlot } from "@/map/MapSlot";
import { singleMap } from "@/map/models";

export function OneVehiclePage() {
  const t = useT();
  const st = useStore((s) => s.single);
  const rt = useStore((s) => s.rt.single);
  const sc = singleScenario(st.scenario);
  const check = useMemo(() => singleCheck(st), [st]);
  const v = rt.last?.view ?? null;
  const fresh = !!v && !rt.errors.length && !rt.offline;
  const model = useMemo(() => (v ? singleMap(v) : null), [v]);
  const stateOf = (id: string) => {
    if (!v) return null;
    if (v.planned.some((s) => s.id === id)) return "v1" as const;
    return "wait" as const;
  };

  const rail = (
    <RailCard>
      <div>
        <SectionTitle>{t("in.scenario")}</SectionTitle>
        <ScenarioPicker prefix="s" value={sc.id} options={SINGLE_SCENARIOS} onChange={(id) => loadSingle(id)} />
        <div className="mt-3">
          <ExpectCard
            note={tk(`sc.s.${sc.id}.n`, sc.note)}
            steps={sc.steps?.map((s, i) => ({ label: stepLabel(s.action, t), done: s.done(st), run: () => runSingleStep(i) }))}
            check={check}
            view={v}
            fresh={fresh}
            onReload={() => loadSingle(sc.id)}
          />
        </div>
      </div>
      <div data-tour="limits">
        <SectionTitle>{t("in.limits")}</SectionTitle>
        <div className="grid grid-cols-2 gap-2.5">
          <NumberField big label={t("in.capacity")} unit={t("u.kg")} path="limits.capacity_kg" value={st.limits.capacity_kg} errors={rt.errors} onChange={(x) => setLimit("single", "capacity_kg", x)} />
          <NumberField big label={t("in.time")} unit={t("u.min")} path="limits.time_limit_min" value={st.limits.time_limit_min} errors={rt.errors} onChange={(x) => setLimit("single", "time_limit_min", x)} />
        </div>
      </div>
      <div>
        <SectionTitle aside={t("in.sites", { n: st.sites.length })}>{t("in.containers")}</SectionTitle>
        <SitesTable tab="single" rows={st.sites} errors={rt.errors} stateOf={stateOf} />
      </div>
      <CollectedList tab="single" rows={st.completed} />
      <ErrorList errors={rt.errors} ctx={{ sites: st.sites, completed: st.completed }} />
    </RailCard>
  );

  const main = (
    <>
      <StaleNotice tab="single" />
      {v ? (
        <div className={cn("space-y-4 transition-opacity duration-300", !fresh && "opacity-60")}>
          <Hero v={v} />
          <Progress v={v} disabled={!fresh} />
          <CalcDetails v={v} />
          <Details id="single-log" title={t("log.title")}>
            <OperationLog tab="single" />
          </Details>
        </div>
      ) : (
        <EmptyState>{rt.errors.length ? t("calc.fixFirst") : rt.offline ? t("err.offline") : t("calc.first")}</EmptyState>
      )}
    </>
  );

  return <PlanningLayout rail={rail} main={main} map={<MapSlot model={model} />} />;
}

function Headline({ v }: { v: SV }) {
  const t = useT();
  const urgent = (id: string) => !!v.byId[id]?.urgent;
  const planned = v.planned.map((s) => s.id);
  const done = v.completedIds;
  const H = "text-[clamp(24px,2.4vw,32px)] leading-[1.25] font-semibold tracking-[-0.025em]";
  if (v.blocked) {
    const lims = v.excess.map((e) => t(e.limit === "weight" ? "lim.weight" : "lim.time")).join(` ${t("and")} `);
    return (
      <>
        <h1 className={cn(H, "text-urgent")}>{t("res.blocked", { limits: lims })}</h1>
        <p className="mt-2 text-[14px] text-muted">{t("res.blockedSub", { ids: done.join(", ") })}</p>
      </>
    );
  }
  if (!planned.length && !done.length) {
    return (
      <>
        <h1 className={H}>{t("res.noTrip")}</h1>
        <p className="mt-2 max-w-prose text-[14px] text-muted">{v.reason}</p>
      </>
    );
  }
  if (!planned.length) {
    return (
      <>
        <h1 className={H}>
          <StopSentence lead={t("res.runComplete")} ids={done} kind="done" urgent={urgent} end={t("res.collectedEnd")} />
        </h1>
        <p className="mt-2 text-[14px] text-muted">{t("res.nothingElse")}</p>
      </>
    );
  }
  return (
    <>
      <h1 className={H}>
        <StopSentence lead={done.length ? t("res.nextSend") : t("res.send")} ids={planned} kind="v1" urgent={urgent} />
      </h1>
      {done.length > 0 && (
        <p className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[13.5px] text-muted">
          {t("res.alreadyCollected")}:
          {done.map((id) => (
            <SiteToken key={id} id={id} kind="done" size="sm" urgent={urgent(id)} />
          ))}
          <span className="num">· {t("res.kept", { kg: fmt(v.limits.kg - v.remAfterDone.kg), min: fmt(v.limits.min - v.remAfterDone.min) })}</span>
        </p>
      )}
    </>
  );
}

const segs = (v: SV, key: "load_kg" | "round_trip_min"): Segment[] => [
  ...v.completed.map((s) => ({ id: s.id, value: Number(s[key]), kind: "done" as const })),
  ...v.planned.map((s) => ({ id: s.id, value: Number(s[key]), kind: "v1" as const })),
];

function Hero({ v }: { v: SV }) {
  const t = useT();
  const detailed = useStore((s) => s.detailed);
  const waiting = [...v.deferred].sort((a, b) => Number(b.urgent) - Number(a.urgent));
  const leftKg = v.limits.kg - v.weight;
  const leftMin = v.limits.min - v.time;
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Pill tone={v.mode === "replan" ? "warn" : "v1"}>{v.mode === "replan" ? t("res.replanned") : t("res.dispatch")}</Pill>
        </div>
        <SpeakButton build={(tt) => singleSentence(v, tt)} />
      </div>
      <div data-tour="headline">
        <Headline v={v} />
      </div>
      <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3" data-tour="numbers">
        <Kpi label={t("kpi.urgent")} value={v.urgent} of={t("kpi.of", { n: v.urgentTotal })}>
          {/* which urgent sites: in the run (colour) or waiting (outline) */}
          <div className="flex min-h-6 flex-wrap items-center gap-1">
            {Object.values(v.byId)
              .filter((s) => s.urgent)
              .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
              .map((s) => (
                <SiteToken key={s.id} id={s.id} size="sm" kind={v.completedIds.includes(s.id) ? "done" : v.runIds.includes(s.id) ? "v1" : "wait"} />
              ))}
          </div>
        </Kpi>
        <Kpi label={t("kpi.load")} value={v.weight} unit={t("u.kg")} of={`/ ${fmt(v.limits.kg)}`} over={v.weight > v.limits.kg}>
          <Meter labels limit={v.limits.kg} segments={segs(v, "load_kg")} />
          <div className={cn("num mt-1.5 text-[11.5px]", leftKg < 0 ? "text-urgent" : "text-muted")}>
            {leftKg < 0 ? t("kpi.over", { v: fmt(-leftKg), u: t("u.kg") }) : t("kpi.left", { v: fmt(leftKg), u: t("u.kg") })}
          </div>
        </Kpi>
        <Kpi label={t("kpi.time")} value={v.time} unit={t("u.min")} of={`/ ${fmt(v.limits.min)}`} over={v.time > v.limits.min}>
          <Meter labels limit={v.limits.min} segments={segs(v, "round_trip_min")} />
          <div className={cn("num mt-1.5 text-[11.5px]", leftMin < 0 ? "text-urgent" : "text-muted")}>
            {leftMin < 0 ? t("kpi.over", { v: fmt(-leftMin), u: t("u.min") }) : t("kpi.left", { v: fmt(leftMin), u: t("u.min") })}
          </div>
        </Kpi>
      </div>
      <div className="mt-6">
        <SectionTitle aside={waiting.length ? String(waiting.length) : undefined}>{t("wait.title")}</SectionTitle>
        {waiting.length ? (
          <ul className="divide-y rounded-md shadow-[inset_0_0_0_1px_var(--line)]">
            <AnimatePresence initial={false}>
              {waiting.map((d) => (
                <WaitingRow key={d.id} d={d} v={v} detailed={detailed} />
              ))}
            </AnimatePresence>
          </ul>
        ) : (
          <p className="flex items-center gap-2 rounded-md bg-v1-soft px-3 py-2.5 text-[13.5px] font-medium text-v1-strong">
            <CircleCheck className="size-4" /> {t("wait.all")}
          </p>
        )}
        {v.mode === "replan" && waiting.length > 0 && (
          <p className="num mt-2 text-[12px] text-muted">{t("wait.against", { kg: fmt(v.remAfterDone.kg), min: fmt(v.remAfterDone.min) })}</p>
        )}
      </div>
    </section>
  );
}

function WaitingRow({ d, v, detailed }: { d: Deferred; v: SV; detailed: boolean }) {
  const t = useT();
  const site = v.byId[d.id];
  const lines = explanation(d.explanation, d.id);
  // The excess to draw: on its own (or after collected sites), else the blocking view, else plan + site.
  const gaps = d.alone_exceeds.length ? d.alone_exceeds : d.blocking_excess.length ? d.blocking_excess : d.exceeds_if_added;
  return (
    <motion.li layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="px-3 py-2.5" data-tour={`wait-${d.id}`}>
      <div className="flex items-center gap-3">
        <SiteToken id={d.id} kind="wait" urgent={d.urgent} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13.5px] font-semibold">{site?.name || d.id}</div>
          <div className={cn("text-[12.5px] leading-snug", d.urgent ? "text-ink-2" : "text-muted")}>
            {waitReason(d, v.mode === "replan")} <span className="num text-faint">· {needs(site)}</span>
          </div>
          <LimitGap ex={gaps} className="mt-1.5" />
        </div>
        <WhyButton id={d.id} title={t("why.title", { id: `${d.id}${site?.name ? ` · ${site.name}` : ""}` })} lines={lines} />
      </div>
      <AnimatePresence initial={false}>
        {detailed && (
          <motion.ol initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mt-2 ml-10 space-y-1 overflow-hidden border-l-2 pl-3 text-[12.5px] text-muted">
            {lines.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </motion.ol>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

function Progress({ v, disabled }: { v: SV; disabled: boolean }) {
  const t = useT();
  const st = useStore((s) => s.single);
  const stops = v.runIds.map((id) => {
    const s = v.byId[id];
    const i = findRow(st.completed, id);
    return {
      id,
      name: s?.name || id,
      load: Number(s?.load_kg ?? 0),
      time: Number(s?.round_trip_min ?? 0),
      urgent: !!s?.urgent,
      collected: v.completedIds.includes(id),
      k: i >= 0 ? st.completed[i].k : undefined,
    };
  });
  return (
    <section className="card p-5" data-tour="progress">
      <div className="mb-3">
        <h2 className="text-[14.5px] font-semibold">{t("prog.title")}</h2>
        <p className="text-[12.5px] text-muted">{t("prog.sub")}</p>
      </div>
      <AnimatePresence>
        {v.blocked && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-3 overflow-hidden">
            <Banner tone="error" icon={<OctagonAlert className="text-urgent" />}>
              <b>{t("prog.blocked")}</b>
              <ul className="num mt-1 space-y-0.5">
                {v.excess.map((e) => (
                  <li key={e.limit}>
                    {t("prog.excess", {
                      lim: t(e.limit === "weight" ? "lim.Weight" : "lim.Time"),
                      needed: fmt(e.needed),
                      allowed: fmt(e.allowed),
                      excess: fmt(e.excess),
                      u: t(e.limit === "weight" ? "u.kg" : "u.min"),
                    })}
                  </li>
                ))}
              </ul>
            </Banner>
          </motion.div>
        )}
      </AnimatePresence>
      <RunLane kind="v1" stops={stops} disabled={disabled} onCollect={(id) => collect("single", id)} onUndo={(k) => undoCollect("single", k)} />
    </section>
  );
}

function CalcDetails({ v }: { v: SV }) {
  const t = useT();
  const rt = useStore((s) => s.rt.single);
  const hover = useStore((s) => s.hover);
  const rows = [...v.completed.map((s) => ({ ...s, kind: "done" as const })), ...v.planned.map((s) => ({ ...s, kind: "v1" as const }))];
  const ghostSite = hover && v.deferred.some((d) => d.id === hover) ? v.byId[hover] : null;
  const kgTerms = rows.map((s) => Number(s.load_kg));
  const minTerms = rows.map((s) => Number(s.round_trip_min));
  let cumKg = 0;
  let cumMin = 0;
  const summary = rows.length ? `${kgTerms.map(fmt).join(" + ")} = ${fmt(v.weight)} ${t("u.kg")} · ${minTerms.map(fmt).join(" + ")} = ${fmt(v.time)} ${t("u.min")}` : t("det.empty");
  return (
    <Details id="calc-details" title={t("det.title")} summary={<span className="num">{summary}</span>}>
      <div className="space-y-5">
        <div>
          <SectionTitle aside={<span className="num">{t("det.at", { time: hhmm(rt.last!.at) })}</span>}>{t("det.from")}</SectionTitle>
          <div className="flex flex-wrap gap-1.5 text-[12.5px]">
            <Pill>{t("det.weightLimit")} <b className="num">{fmt(v.limits.kg)} {t("u.kg")}</b></Pill>
            <Pill>{t("det.timeLimit")} <b className="num">{fmt(v.limits.min)} {t("u.min")}</b></Pill>
            <Pill>{t("det.sites", { n: v.sitesIn.length })} <b className="num">{v.sitesIn.map((s) => s.id).join(", ")}</b></Pill>
            {v.completed.length > 0 && (
              <Pill tone="v1">
                {t("det.collected")} <b className="num">{v.completed.map((x) => `${x.id} (${fmt(x.load_kg)} ${t("u.kg")}, ${fmt(x.round_trip_min)} ${t("u.min")})`).join(", ")}</b>
              </Pill>
            )}
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {(["load_kg", "round_trip_min"] as const).map((key) => {
            const limit = key === "load_kg" ? v.limits.kg : v.limits.min;
            const used = key === "load_kg" ? v.weight : v.time;
            const u = t(key === "load_kg" ? "u.kg" : "u.min");
            const ghost = ghostSite ? { id: ghostSite.id, value: Number(ghostSite[key]) } : null;
            const withGhost = used + (ghost?.value ?? 0);
            return (
              <div key={key}>
                <div className="mb-1.5 flex justify-between text-[12px]">
                  <span className="text-muted">{t(key === "load_kg" ? "lim.Weight" : "lim.Time")}</span>
                  <span className={cn("num", ghost && withGhost > limit && "font-medium text-urgent")}>
                    {ghost
                      ? `${t("det.with", { id: ghost.id, v: fmt(withGhost), u })} · ${withGhost > limit ? t("det.overBy", { v: fmt(withGhost - limit), u }) : t("det.fits")}`
                      : t("det.used", { used: fmt(used), limit: fmt(limit), u })}
                  </span>
                </div>
                <Meter limit={limit} segments={segs(v, key)} ghost={ghost} />
              </div>
            );
          })}
        </div>
        <p className="-mt-2 text-[12px] text-faint">{t("det.hover")}</p>
        <div className="space-y-1.5">
          <Formula label={t("det.totalWeight")} terms={kgTerms} total={v.weight} unit={t("u.kg")} limit={v.limits.kg} />
          <Formula label={t("det.totalTime")} terms={minTerms} total={v.time} unit={t("u.min")} limit={v.limits.min} />
        </div>
        {rows.length > 0 && (
          <div className="scroll-thin overflow-x-auto rounded-md shadow-[inset_0_0_0_1px_var(--line)]">
            <table className="w-full min-w-[560px] text-[13px]">
              <thead className="text-left text-[11.5px] text-muted">
                <tr className="border-b">
                  <th className="px-3 py-2 font-medium">{t("det.stop")}</th>
                  <th className="px-3 py-2 font-medium">{t("det.site")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("det.fill")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("det.load")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("det.trip")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("det.cumKg")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("det.cumMin")}</th>
                </tr>
              </thead>
              <tbody className="num">
                {rows.map((s, i) => {
                  cumKg += Number(s.load_kg);
                  cumMin += Number(s.round_trip_min);
                  return (
                    <tr key={s.id} className={cn("border-b last:border-0 transition-colors", hover === s.id && "bg-v1-soft")}>
                      <td className="px-3 py-2 text-muted">{i + 1}</td>
                      <td className="px-3 py-2 font-sans">
                        <span className="flex items-center gap-2">
                          <SiteToken id={s.id} kind={s.kind} size="sm" urgent={s.urgent} />
                          {s.name || s.id}
                          <span className="text-[11.5px] text-faint">{s.material}</span>
                        </span>
                      </td>
                      <td className={cn("px-3 py-2 text-right", s.urgent && "font-semibold text-urgent")}>{fmt(s.fill_pct)} %</td>
                      <td className="px-3 py-2 text-right">{fmt(s.load_kg)}</td>
                      <td className="px-3 py-2 text-right">{fmt(s.round_trip_min)}</td>
                      <td className="px-3 py-2 text-right font-semibold">{fmt(cumKg)} {t("u.kg")}</td>
                      <td className="px-3 py-2 text-right font-semibold">{fmt(cumMin)} {t("u.min")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {v.baseline && v.comparison && (
          <div className="flex flex-wrap items-center gap-3 rounded-md bg-surface-2 px-3.5 py-3 text-[13px]">
            <span className="min-w-0 flex-1">
              <b className="font-semibold">{t("det.baseline")}:</b>{" "}
              <span className="num">
                {v.baseline.selected.join("+") || "—"} · {v.baseline.urgent_count} {t("fleet.urgentTag")} · {fmt(v.baseline.total_weight)} {t("u.kg")} · {fmt(v.baseline.total_time)} {t("u.min")}
              </span>
              {" — "}
              {v.comparison.equal
                ? t("det.same")
                : t("det.gain", { u: `${v.comparison.urgent_gain >= 0 ? "+" : ""}${v.comparison.urgent_gain}`, kg: `${Number(v.comparison.weight_gain) >= 0 ? "+" : ""}${fmt(v.comparison.weight_gain)}` })}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                loadCompare("from-single");
                setTab("compare");
              }}
            >
              <ArrowRightLeft /> {t("det.compareThese")}
            </Button>
          </div>
        )}
      </div>
    </Details>
  );
}
