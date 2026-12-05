import { CircleCheck, OctagonAlert, Siren, Truck, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo } from "react";
import { Banner, Details, Formula, Kpi, Meter, SiteToken, WhyButton, type Segment } from "@/components/bits";
import { CollectedList, ErrorList, ExpectCard, NumberField, ScenarioPicker, SitesTable, StaleNotice, stepLabel } from "@/components/inputs";
import { EmptyState, PlanningLayout, RailCard } from "@/components/layout";
import { OperationLog, RunLane, SpeakButton, StopSentence } from "@/components/results";
import { Button, Num, Pill, SectionTitle } from "@/components/ui";
import { tk, useT } from "@/i18n";
import { findRow, fmt, hhmm } from "@/lib/model";
import { explanation, needs, unservedReason } from "@/lib/reasons";
import { fleetCheck, fleetScenarios } from "@/lib/scenarios";
import { fleetSentence } from "@/lib/speech";
import { applyBreakdown, collect, loadFleet, setVehicle, undoCollect, useStore } from "@/lib/store";
import type { FleetPlan, FleetRun } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { FleetView as FV } from "@/lib/views";
import { MapSlot } from "@/map/MapSlot";
import { fleetMap } from "@/map/models";

const toneOf = (i: number) => (i === 0 ? ("v1" as const) : ("v2" as const));

export function VehicleTag({ id, index, size = "md" }: { id: string; index: number; size?: "sm" | "md" }) {
  return (
    <span className={cn("num inline-flex items-center gap-1 rounded-[7px] font-semibold text-white", index === 0 ? "bg-v1" : "bg-v2", size === "sm" ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-1 text-[12px]")}>
      <Truck className={size === "sm" ? "size-3" : "size-3.5"} strokeWidth={2} />
      {id}
    </span>
  );
}

export function FleetPage() {
  const t = useT();
  const st = useStore((s) => s.fleet);
  const rt = useStore((s) => s.rt.fleet);
  const defaults = useStore((s) => s.defaults);
  const list = useMemo(() => fleetScenarios(defaults), [defaults]);
  const sc = list.find((x) => x.id === st.scenario);
  const check = useMemo(() => fleetCheck(st, list), [st, list]);
  const v = rt.last?.view ?? null;
  const fresh = !!v && !rt.errors.length && !rt.offline;
  // the breakdown's vehicles: limits now below the scenario's own (the map shows them as broken down)
  const broken = useMemo(
    () => (sc ? st.vehicles.filter((x) => { const o = sc.shift.vehicles.find((y) => y.id === x.id); return !!o && (Number(x.time_limit_min) < o.time_limit_min || Number(x.capacity_kg) < o.capacity_kg); }).map((x) => x.id) : []),
    [sc, st.vehicles],
  );
  const model = useMemo(() => (v ? fleetMap(v, broken) : null), [v, broken]);
  const stateOf = (id: string) => {
    if (!v) return null;
    const i = v.joint.runs.findIndex((r) => r.planned.includes(id));
    return i >= 0 ? toneOf(i) : ("wait" as const);
  };
  const canBreak = !!sc?.steps?.length && !sc.steps[0].done(st);

  const rail = (
    <RailCard>
      <div>
        <SectionTitle>{t("in.scenario")}</SectionTitle>
        {sc && <ScenarioPicker prefix="f" value={sc.id} options={list} onChange={(id) => loadFleet(id)} />}
        {sc && (
          <div className="mt-3">
            <ExpectCard
              note={tk(`sc.f.${sc.id}.n`, sc.note)}
              steps={sc.steps?.map((s) => ({ label: stepLabel(s.action, t), done: s.done(st), run: applyBreakdown }))}
              check={check}
              view={v}
              fresh={fresh}
              onReload={() => loadFleet(sc.id)}
            />
          </div>
        )}
      </div>
      <div data-tour="vehicles">
        <SectionTitle aside={t("in.vehiclesNote")}>{t("in.vehicles")}</SectionTitle>
        <div className="space-y-2.5">
          {st.vehicles.map((veh, i) => (
            <div key={i} className={cn("rounded-md p-2.5 shadow-[inset_0_0_0_1px_var(--line)]", i === 0 ? "bg-v1-soft/50" : "bg-v2-soft/50")}>
              <div className="mb-1.5">
                <VehicleTag id={veh.id} index={i} size="sm" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <NumberField accent={toneOf(i)} label={t("in.capacity")} unit={t("u.kg")} path={`vehicles[${i}].capacity_kg`} value={veh.capacity_kg} errors={rt.errors} onChange={(x) => setVehicle(i, "capacity_kg", x)} />
                <NumberField accent={toneOf(i)} label={t("in.time")} unit={t("u.min")} path={`vehicles[${i}].time_limit_min`} value={veh.time_limit_min} errors={rt.errors} onChange={(x) => setVehicle(i, "time_limit_min", x)} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <SectionTitle aside={t("in.sites", { n: st.sites.length })}>{t("in.containers")}</SectionTitle>
        <SitesTable tab="fleet" rows={st.sites} errors={rt.errors} stateOf={stateOf} />
      </div>
      <CollectedList tab="fleet" rows={st.completed} />
      <ErrorList errors={rt.errors} ctx={{ sites: st.sites, vehicles: st.vehicles, completed: st.completed }} />
    </RailCard>
  );

  const main = (
    <>
      <StaleNotice tab="fleet" />
      {v ? (
        <div className={cn("space-y-4 transition-opacity duration-300", !fresh && "opacity-60")}>
          <Hero v={v} canBreak={canBreak} />
          <Progress v={v} disabled={!fresh} />
          <JointVsSequential v={v} />
          <CalcDetails v={v} />
          <Details id="fleet-log" title={t("log.title")}>
            <OperationLog tab="fleet" />
          </Details>
        </div>
      ) : (
        <EmptyState>{rt.errors.length ? t("calc.fixFirst") : rt.offline ? t("err.offline") : t("calc.first")}</EmptyState>
      )}
    </>
  );

  return <PlanningLayout rail={rail} main={main} map={<MapSlot model={model} fleet />} />;
}

function VehicleLine({ run, index, v }: { run: FleetRun; index: number; v: FV }) {
  const t = useT();
  const urgent = (id: string) => !!v.byId[id]?.urgent;
  const kind = toneOf(index);
  let body;
  if (run.blocked) {
    body = <span className="text-urgent">{t("fleet.blocked", { limits: run.excess.map((e) => t(e.limit === "weight" ? "lim.weight" : "lim.time")).join(` ${t("and")} `) })}</span>;
  } else if (run.planned.length) {
    body = <StopSentence lead={run.completed.length ? t("fleet.nextGoesTo") : t("fleet.goesTo")} ids={run.planned} kind={kind} urgent={urgent} />;
  } else if (run.completed.length) {
    body = <span>{t("fleet.done", { ids: run.completed.join(", ") })}</span>;
  } else {
    body = <span className="text-muted">{t("fleet.stays")}</span>;
  }
  const cap = Number(run.capacity_kg);
  const lim = Number(run.time_limit_min);
  const seg = (key: "load_kg" | "round_trip_min"): Segment[] =>
    run.sites.map((id) => ({ id, value: Number(v.byId[id]?.[key] ?? 0), kind: run.completed.includes(id) ? "done" : kind }));
  return (
    <div className={cn("rounded-lg p-4", index === 0 ? "bg-v1-soft/60" : "bg-v2-soft/60")}>
      <div className="flex items-start gap-3">
        <span className="mt-1.5 shrink-0">
          <VehicleTag id={run.vehicle} index={index} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[clamp(19px,1.8vw,24px)] leading-[1.35] font-semibold tracking-[-0.02em]">{body}</p>
          {run.completed.length > 0 && (
            <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
              {t("res.alreadyCollected")}:
              {run.completed.map((id) => (
                <SiteToken key={id} id={id} kind="done" size="sm" urgent={urgent(id)} />
              ))}
            </p>
          )}
        </div>
      </div>
      <div className="mt-3.5 grid grid-cols-2 gap-3 pl-0 sm:pl-[60px]">
        <div>
          <div className="num mb-1 flex justify-between text-[11.5px] text-muted">
            <span>{t("kpi.load")}</span>
            <span className={cn(Number(run.load_kg) > cap && "text-urgent")}>
              <b className="font-semibold text-ink">{fmt(run.load_kg)}</b> / {fmt(cap)} {t("u.kg")}
            </span>
          </div>
          <Meter labels limit={cap} segments={seg("load_kg")} />
        </div>
        <div>
          <div className="num mb-1 flex justify-between text-[11.5px] text-muted">
            <span>{t("kpi.time")}</span>
            <span className={cn(Number(run.time_min) > lim && "text-urgent")}>
              <b className="font-semibold text-ink">{fmt(run.time_min)}</b> / {fmt(lim)} {t("u.min")}
            </span>
          </div>
          <Meter labels limit={lim} segments={seg("round_trip_min")} />
        </div>
      </div>
    </div>
  );
}

function Hero({ v, canBreak }: { v: FV; canBreak: boolean }) {
  const t = useT();
  const detailed = useStore((s) => s.detailed);
  const total = Object.keys(v.byId).length;
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2">
        <Pill tone={v.completed.length ? "warn" : "v1"}>{v.completed.length ? t("res.replanned") : t("res.dispatch")}</Pill>
        <div className="flex items-center gap-2">
          {canBreak && (
            <Button size="sm" variant="outline" onClick={applyBreakdown} className="text-warn">
              <Siren /> {t("fleet.breakdown")}
            </Button>
          )}
          <SpeakButton build={(tt) => fleetSentence(v, tt)} />
        </div>
      </div>
      <div className="space-y-2.5" data-tour="headline">
        {v.joint.runs.map((r, i) => (
          <motion.div key={r.vehicle} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
            <VehicleLine run={r} index={i} v={v} />
          </motion.div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3" data-tour="numbers">
        <Kpi label={t("kpi.fleetUrgent")} value={v.urgent} of={t("kpi.of", { n: v.urgentTotal })} />
        <Kpi label={t("kpi.fleetWeight")} value={v.weight} unit={t("u.kg")} of={t("kpi.served", { n: v.joint.served.length + v.completed.length, t: total })} />
        <Kpi label={t("kpi.fleetTime")} value={v.time} unit={t("u.min")} of={v.joint.runs.map((r) => `${r.vehicle} ${fmt(r.time_min)}`).join(" + ")} />
      </div>
      <div className="mt-6">
        <SectionTitle aside={v.joint.unserved.length ? String(v.joint.unserved.length) : undefined}>{t("fleet.notServed")}</SectionTitle>
        {v.joint.unserved.length ? (
          <ul className="divide-y rounded-md shadow-[inset_0_0_0_1px_var(--line)]">
            {v.joint.unserved.map((u) => {
              const site = v.byId[u.id];
              const lines = explanation(u.explanation, u.id);
              return (
                <li key={u.id} className="px-3 py-2.5">
                  <div className="flex items-center gap-3">
                    <SiteToken id={u.id} kind="wait" urgent={u.urgent} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold">{site?.name || u.id}</div>
                      <div className={cn("text-[12.5px] leading-snug", u.urgent ? "text-ink-2" : "text-muted")}>
                        {unservedReason(u)} <span className="num text-faint">· {needs(site)}</span>
                      </div>
                    </div>
                    <WhyButton id={u.id} title={t("why.notServed", { id: `${u.id}${site?.name ? ` · ${site.name}` : ""}` })} lines={lines} />
                  </div>
                  {detailed && (
                    <ol className="mt-2 ml-10 space-y-1 border-l-2 pl-3 text-[12.5px] text-muted">
                      {lines.map((l, i) => (
                        <li key={i}>{l}</li>
                      ))}
                    </ol>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="flex items-center gap-2 rounded-md bg-v1-soft px-3 py-2.5 text-[13.5px] font-medium text-v1-strong">
            <CircleCheck className="size-4" /> {t("fleet.allServed")}
          </p>
        )}
      </div>
    </section>
  );
}

function Progress({ v, disabled }: { v: FV; disabled: boolean }) {
  const t = useT();
  const st = useStore((s) => s.fleet);
  return (
    <section className="card p-5" data-tour="progress">
      <div className="mb-3">
        <h2 className="text-[14.5px] font-semibold">{t("prog.title")}</h2>
        <p className="text-[12.5px] text-muted">{t("prog.sub")}</p>
      </div>
      <div className="space-y-4">
        {v.joint.runs.map((r, i) => {
          const stops = r.sites.map((id) => {
            const s = v.byId[id];
            const ci = findRow(st.completed, id);
            return {
              id,
              name: s?.name || id,
              load: Number(s?.load_kg ?? 0),
              time: Number(s?.round_trip_min ?? 0),
              urgent: !!s?.urgent,
              collected: r.completed.includes(id),
              k: ci >= 0 ? st.completed[ci].k : undefined,
            };
          });
          return (
            <div key={r.vehicle}>
              <AnimatePresence>
                {r.blocked && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-2 overflow-hidden">
                    <Banner tone="error" icon={<OctagonAlert className="text-urgent" />}>
                      <b>
                        {r.vehicle}: {t("prog.blocked")}
                      </b>
                      <ul className="num mt-1">
                        {r.excess.map((e) => (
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
              <RunLane
                kind={toneOf(i)}
                stops={stops}
                disabled={disabled}
                label={<VehicleTag id={r.vehicle} index={i} size="sm" />}
                onCollect={(id) => collect("fleet", id, r.vehicle)}
                onUndo={(k) => undoCollect("fleet", k)}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}

const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : "±0");

function PlanColumn({ title, sub, plan, mark, tone, v }: { title: string; sub: string; plan: FleetPlan; mark: Set<string>; tone: "key" | "extra"; v: FV }) {
  const t = useT();
  return (
    <div className={cn("rounded-lg p-4 shadow-[inset_0_0_0_1px_var(--line)]", tone === "key" ? "bg-surface" : "bg-surface-2/60 dark:bg-surface-2")}>
      <div className="mb-3">
        <div className="text-[13.5px] font-semibold">{title}</div>
        <div className="text-[12px] text-muted">{sub}</div>
      </div>
      <div className="space-y-2.5">
        {plan.runs.map((r, i) => (
          <div key={r.vehicle} className="flex items-center gap-2.5">
            <VehicleTag id={r.vehicle} index={i} size="sm" />
            <span className="flex min-w-0 flex-1 flex-wrap gap-1.5">
              {r.sites.length ? (
                r.sites.map((id) => (
                  <span key={id} className={cn("rounded-full p-0.5", mark.has(id) && (tone === "key" ? "bg-v1-soft ring-2 ring-v1" : "bg-warn-soft ring-2 ring-warn"))}>
                    <SiteToken id={id} kind={r.completed.includes(id) ? "done" : toneOf(i)} urgent={!!v.byId[id]?.urgent} size="sm" />
                  </span>
                ))
              ) : (
                <span className="text-[12.5px] text-muted">{t("fleet.noSites")}</span>
              )}
            </span>
            <span className="num text-[11.5px] text-muted">
              {fmt(r.load_kg)} {t("u.kg")} · {fmt(r.time_min)} {t("u.min")}
            </span>
          </div>
        ))}
      </div>
      <div className="num mt-3 flex items-baseline gap-3 border-t pt-2.5 text-[13px]">
        <span className="font-semibold text-ink">{t("fleet.urgentN", { n: plan.urgent_count })}</span>
        <span className="font-semibold">{fmt(plan.total_weight)} {t("u.kg")}</span>
        <span className="text-muted">{fmt(plan.total_time)} {t("u.min")}</span>
      </div>
      {mark.size > 0 && (
        <p className={cn("mt-1.5 text-[12px] font-medium", tone === "key" ? "text-v1-strong" : "text-warn")}>
          {tone === "key" ? t("fleet.onlyJoint") : t("fleet.instead")}: {[...mark].join(", ")}
        </p>
      )}
    </div>
  );
}

function JointVsSequential({ v }: { v: FV }) {
  const t = useT();
  const d = v.comparison.sequential_vs_joint;
  const missed = new Set(d.missed);
  const extra = new Set(d.extra);
  const same = Number(d.urgent) === 0 && Number(d.weight) === 0 && Number(d.time) === 0;
  const what = [
    Number(d.urgent) < 0 ? t("fleet.losesUrgent", { n: Math.abs(d.urgent) }) : "",
    Number(d.weight) < 0 ? t("fleet.losesKg", { kg: fmt(Math.abs(d.weight)) }) : "",
  ].filter(Boolean).join(` ${t("and")} `) || t("fleet.losesTime");
  const verdict = same ? t("fleet.same") : t("fleet.loses", { what, ids: d.missed.join(", ") || "—" });
  return (
    <Details id="joint-vs-sequential" title={t("fleet.jvs")} summary={verdict} defaultOpen={!same}>
      <div className="space-y-4">
        <p className="text-[13px] text-muted">{t("fleet.jvsExplain")}</p>
        <div className="grid gap-3 md:grid-cols-2">
          <PlanColumn title={t("fleet.joint")} sub={t("fleet.jointSub")} plan={v.joint} mark={missed} tone="key" v={v} />
          <PlanColumn title={t("fleet.seq")} sub={t("fleet.seqSub")} plan={v.sequential} mark={extra} tone="extra" v={v} />
        </div>
        {same ? (
          <Banner tone="ok" icon={<CircleCheck className="text-v1" />}>
            {t("fleet.same")} {t("fleet.sameHint")}
          </Banner>
        ) : (
          <Banner tone="warn" icon={<TriangleAlert className="text-warn" />}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <b>{t("fleet.delta")}:</b>
              <span className="num inline-flex items-baseline gap-1 font-semibold text-urgent">
                <Num value={Number(d.urgent)} /> {t("fleet.urgentTag")}
              </span>
              <span className="num font-semibold">{signed(Number(d.weight))} {t("u.kg")}</span>
              <span className="num text-muted">{signed(Number(d.time))} {t("u.min")}</span>
            </div>
            <div className="mt-1">{verdict}</div>
          </Banner>
        )}
        <p className="text-[12.5px] text-muted">
          {t("fleet.idOrder")}:{" "}
          <span className="num font-medium text-ink-2">
            {v.idOrder.runs.map((r) => `${r.vehicle} ${r.sites.join("+") || "—"}`).join(" · ")}
          </span>{" "}
          · <span className="num">{v.idOrder.urgent_count} {t("fleet.urgentTag")}, {fmt(v.idOrder.total_weight)} {t("u.kg")}</span>
        </p>
      </div>
    </Details>
  );
}

function CalcDetails({ v }: { v: FV }) {
  const t = useT();
  const rt = useStore((s) => s.rt.fleet);
  const hover = useStore((s) => s.hover);
  const ghostSite = hover && v.joint.unserved.some((u) => u.id === hover) ? v.byId[hover] : null;
  const summary = v.joint.runs.map((r) => `${r.vehicle} ${fmt(r.load_kg)} ${t("u.kg")}, ${fmt(r.time_min)} ${t("u.min")}`).join(" · ");
  return (
    <Details id="fleet-calc-details" title={t("det.title")} summary={<span className="num">{summary}</span>}>
      <div className="space-y-5">
        <div>
          <SectionTitle aside={<span className="num">{t("det.at", { time: hhmm(rt.last!.at) })}</span>}>{t("det.from")}</SectionTitle>
          <div className="flex flex-wrap gap-1.5">
            {v.vehicles.map((x, i) => (
              <Pill key={x.id} tone={toneOf(i)}>
                {x.id} <b className="num">{fmt(x.capacity_kg)} {t("u.kg")}, {fmt(x.time_limit_min)} {t("u.min")}</b>
              </Pill>
            ))}
            <Pill>{t("det.sites", { n: v.sitesIn.length })} <b className="num">{v.sitesIn.map((s) => s.id).join(", ")}</b></Pill>
            {v.completed.length > 0 && (
              <Pill>
                {t("det.collected")} <b className="num">{v.completed.map((c) => `${c.vehicle}: ${c.id}`).join(", ")}</b>
              </Pill>
            )}
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {v.joint.runs.map((r, i) => {
            const rows = r.sites.map((id) => v.byId[id]).filter(Boolean);
            const seg = (key: "load_kg" | "round_trip_min"): Segment[] =>
              rows.map((s) => ({ id: s.id, value: Number(s[key]), kind: r.completed.includes(s.id) ? "done" : toneOf(i) }));
            return (
              <div key={r.vehicle} className="space-y-3 rounded-md p-4 shadow-[inset_0_0_0_1px_var(--line)]">
                <div className="flex items-center gap-2">
                  <VehicleTag id={r.vehicle} index={i} size="sm" />
                  <span className="num text-[12px] text-muted">
                    {fmt(r.capacity_kg)} {t("u.kg")}, {fmt(r.time_limit_min)} {t("u.min")}
                  </span>
                  <span className="num ml-auto text-[13px] font-semibold">{r.sites.join("+") || "—"}</span>
                </div>
                {(["load_kg", "round_trip_min"] as const).map((key) => {
                  const limit = Number(key === "load_kg" ? r.capacity_kg : r.time_limit_min);
                  const used = Number(key === "load_kg" ? r.load_kg : r.time_min);
                  const u = t(key === "load_kg" ? "u.kg" : "u.min");
                  const ghost = ghostSite ? { id: ghostSite.id, value: Number(ghostSite[key]) } : null;
                  const withGhost = used + (ghost?.value ?? 0);
                  return (
                    <div key={key}>
                      <div className="mb-1 flex justify-between text-[12px]">
                        <span className="text-muted">{t(key === "load_kg" ? "lim.Weight" : "lim.Time")}</span>
                        <span className={cn("num", ghost && withGhost > limit && "font-medium text-urgent")}>
                          {ghost
                            ? `${t("det.with", { id: ghost.id, v: fmt(withGhost), u })} · ${withGhost > limit ? t("det.overBy", { v: fmt(withGhost - limit), u }) : t("det.fits")}`
                            : t("det.used", { used: fmt(used), limit: fmt(limit), u })}
                        </span>
                      </div>
                      <Meter limit={limit} segments={seg(key)} ghost={ghost} />
                    </div>
                  );
                })}
                <div className="space-y-1">
                  <Formula label={t("kpi.load")} terms={rows.map((s) => Number(s.load_kg))} total={Number(r.load_kg)} unit={t("u.kg")} limit={Number(r.capacity_kg)} />
                  <Formula label={t("kpi.time")} terms={rows.map((s) => Number(s.round_trip_min))} total={Number(r.time_min)} unit={t("u.min")} limit={Number(r.time_limit_min)} />
                </div>
              </div>
            );
          })}
        </div>
        <Formula label={t("kpi.fleetWeight")} terms={v.joint.runs.map((r) => Number(r.load_kg))} total={v.weight} unit={t("u.kg")} limit={v.joint.runs.reduce((a, r) => a + Number(r.capacity_kg), 0)} />
        <p className="text-[12px] text-faint">{t("det.hover")}</p>
      </div>
    </Details>
  );
}
