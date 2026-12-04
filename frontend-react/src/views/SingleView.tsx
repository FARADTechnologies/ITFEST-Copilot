import { ArrowRightLeft, CircleCheck } from "lucide-react";
import { useMemo } from "react";
import { Banner, Chip, LoadBar, Panel, SiteChip, type Segment } from "@/components/bits";
import { DepotMap, type MapSite } from "@/components/DepotMap";
import { SpeakButton } from "@/components/SpeakButton";
import { CollectedList, ErrorList, ExpectBox, NumberField, ScenarioSelect, Section, SitesEditor, StaleBanner } from "@/components/inputs";
import {
  CalculatedFrom,
  Details,
  Formula,
  OperationLog,
  RunLane,
  Stat,
  StopSentence,
  WhyButton,
} from "@/components/results";
import { Button } from "@/components/ui/button";
import { findRow, fmt, joinIds, stripLead, UNIT } from "@/lib/model";
import { singleSentence } from "@/lib/speech";
import { SINGLE_SCENARIOS, singleCheck, singleScenario } from "@/lib/scenarios";
import {
  collect,
  loadCompare,
  loadSingle,
  runSingleStep,
  setLimit,
  setTab,
  undoCollect,
  useStore,
} from "@/lib/store";
import type { Deferred, Excess } from "@/lib/types";
import { cn } from "@/lib/utils";
import { shortReason, type SingleView as SV } from "@/lib/views";

export function explanationLines(lines: string[], id: string) {
  return lines.map((line, i) => {
    const text = i === 0 ? stripLead(line, id) : line;
    if (/^Best plan containing/.test(line)) return { label: "Best plan that includes it", text, tone: "alt" as const };
    if (/^Even with only the urgent/.test(line)) return { label: "Even with only the urgent sites of the plan", text };
    if (/cannot be served|on its own/.test(line)) return { label: "On its own", text };
    if (/^Adding \S+ to (V\d|\S+) /.test(line)) return { label: line.split(" would")[0], text: line };
    return { label: i === 0 ? "If added to this run" : "Also", text };
  });
}

export function excessText(e: Excess) {
  const u = UNIT[e.limit];
  return `${e.limit === "weight" ? "Weight" : "Time"}: ${fmt(e.needed)} ${u} already used, limit ${fmt(e.allowed)} ${u}, excess ${fmt(e.excess)} ${u}`;
}

export function SingleView() {
  const st = useStore((s) => s.single);
  const rt = useStore((s) => s.rt.single);
  const detailed = useStore((s) => s.detailed);
  const sc = singleScenario(st.scenario);
  const { check, why } = useMemo(() => singleCheck(st), [st]);
  const ctx = { sites: st.sites, completed: st.completed };
  const v = rt.last?.view ?? null;
  const fresh = !!v && !rt.errors.length && !rt.offline;
  const stateOf = (id: string) => {
    if (!v) return null;
    if (v.planned.some((s) => s.id === id)) return "run" as const;
    if (v.deferred.some((d) => d.id === id)) return "wait" as const;
    return null;
  };

  return (
    <div className={cn("grid gap-5", detailed ? "lg:grid-cols-[440px_minmax(0,1fr)]" : "lg:grid-cols-[360px_minmax(0,1fr)]")}>
      <aside className="order-2 min-w-0 lg:order-1">
        <Panel title="Shift inputs" bodyClass="space-y-5">
          <Section title="Scenario">
            <ScenarioSelect id="single-scenario" value={sc.id} options={SINGLE_SCENARIOS} onChange={(id) => loadSingle(id)} />
            <ExpectBox
              note={sc.note}
              steps={sc.steps?.map((s, i) => ({ label: s.label, done: s.done(st), run: () => runSingleStep(i) }))}
              check={check}
              why={why}
              view={v}
              fresh={fresh}
              onReload={() => loadSingle(sc.id)}
            />
          </Section>
          <div className="grid grid-cols-2 gap-3" data-tour="limits">
            <NumberField label="Truck capacity" unit="kg" path="limits.capacity_kg" value={st.limits.capacity_kg} errors={rt.errors} onChange={(x) => setLimit("single", "capacity_kg", x)} big />
            <NumberField label="Time available" unit="min" path="limits.time_limit_min" value={st.limits.time_limit_min} errors={rt.errors} onChange={(x) => setLimit("single", "time_limit_min", x)} big />
          </div>
          <Section title="Containers" aside={<span className="text-xs text-muted-foreground">{st.sites.length} sites</span>}>
            <SitesEditor tab="single" rows={st.sites} errors={rt.errors} stateOf={stateOf} />
          </Section>
          <CollectedList tab="single" rows={st.completed} errors={rt.errors} />
          <ErrorList errors={rt.errors} ctx={ctx} />
        </Panel>
      </aside>

      <div className={cn("order-1 min-w-0 space-y-4 lg:order-2", (rt.errors.length > 0 || rt.offline) && v && "[&_.stale-dim]:opacity-60")}>
        <StaleBanner tab="single" ctx={ctx} />
        {v ? (
          <>
            <Hero v={v} />
            <Progress v={v} />
            <CalcDetails v={v} />
            <OperationLog />
          </>
        ) : (
          <Panel>
            <p className="py-10 text-center text-sm text-muted-foreground">
              {rt.errors.length ? `Fix ${rt.errors[0].field}: ${rt.errors[0].message}` : rt.offline ? "The planner is not reachable." : "Calculating the first plan…"}
            </p>
          </Panel>
        )}
      </div>
    </div>
  );
}

function Headline({ v }: { v: SV }) {
  const urgent = (id: string) => !!v.byId[id]?.urgent;
  const planned = v.planned.map((s) => s.id);
  const done = v.completedIds;
  if (v.blocked) {
    const lims = v.excess.map((e) => e.limit).join(" and ");
    return (
      <>
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">No new trips: the truck is over its {lims} limit.</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {joinIds(done, ", ")} {done.length === 1 ? "stays" : "stay"} in the run; unload at the depot before taking more.
        </p>
      </>
    );
  }
  if (!planned.length && !done.length) {
    return (
      <>
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">No trip fits.</h1>
        <p className="mt-1.5 max-w-prose text-sm text-muted-foreground">{v.reason}</p>
      </>
    );
  }
  if (!planned.length) {
    return (
      <>
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">
          <StopSentence lead="Run complete:" ids={done} kind="done" urgent={urgent} end=" collected." />
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{v.reason ?? "Nothing else fits in what is left. Unload at the depot."}</p>
      </>
    );
  }
  return (
    <>
      <h1 className="text-[30px] leading-[1.25] font-semibold tracking-[-0.02em]">
        <StopSentence lead={done.length ? "Next, send the truck to" : "Send the truck to"} ids={planned} urgent={urgent} />
      </h1>
      {done.length > 0 && (
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          Already collected:
          {done.map((id) => (
            <SiteChip key={id} id={id} kind="done" size="sm" urgent={urgent(id)} />
          ))}
          <span>
            ({fmt(v.limits.kg - v.remAfterDone.kg)} kg, {fmt(v.limits.min - v.remAfterDone.min)} min kept in the run)
          </span>
        </p>
      )}
    </>
  );
}

function runSegments(v: SV, key: "load_kg" | "round_trip_min"): Segment[] {
  return [
    ...v.completed.map((s) => ({ id: s.id, value: Number(s[key]), kind: "done" as const })),
    ...v.planned.map((s) => ({ id: s.id, value: Number(s[key]), kind: "run" as const })),
  ];
}

function Hero({ v }: { v: SV }) {
  const detailed = useStore((s) => s.detailed);
  const waiting = [...v.deferred].sort((a, b) => Number(b.urgent) - Number(a.urgent));
  const mapSites: MapSite[] = [
    ...v.completed.map((s) => ({ ...s, state: "done" as const, order: v.runIds.indexOf(s.id) + 1 })),
    ...v.planned.map((s) => ({ ...s, state: "run" as const, order: v.runIds.indexOf(s.id) + 1 })),
    ...v.sitesIn.filter((s) => !v.planned.some((p) => p.id === s.id)).map((s) => ({ ...s, state: "wait" as const })),
  ];
  return (
    <section className="stale-dim grid overflow-hidden rounded-lg border bg-card transition-opacity lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
      <div className="min-w-0 p-6">
        <div className="mb-2 flex min-h-8 items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{v.mode === "replan" ? "Re-planned after collected sites" : "Dispatch plan"}</p>
          <SpeakButton tab="single" text={singleSentence(v)} />
        </div>
        <div data-tour="headline">
          <Headline v={v} />
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2.5" data-tour="numbers">
          <Stat label="Urgent collected" value={v.urgent} of={`of ${v.urgentTotal}`} />
          <Stat label="Load" value={v.weight} of={`/ ${fmt(v.limits.kg)} kg`} over={v.weight > v.limits.kg}>
            <LoadBar thin limit={v.limits.kg} segments={runSegments(v, "load_kg")} unit="kg" />
          </Stat>
          <Stat label="Time" value={v.time} of={`/ ${fmt(v.limits.min)} min`} over={v.time > v.limits.min}>
            <LoadBar thin limit={v.limits.min} segments={runSegments(v, "round_trip_min")} unit="min" />
          </Stat>
        </div>
        <div className="mt-5">
          {waiting.length ? (
            <ul className="divide-y border-y">
              {waiting.map((d) => (
                <WaitingRow key={d.id} d={d} v={v} detailed={detailed} />
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <CircleCheck className="size-4 text-run-strong" /> Every site is in the plan.
            </p>
          )}
          {v.mode === "replan" && waiting.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Checked against what is left after the collected sites: {fmt(v.remAfterDone.kg)} kg and {fmt(v.remAfterDone.min)} min.
            </p>
          )}
        </div>
      </div>
      <div className="min-w-0 border-t p-5 lg:border-t-0 lg:border-l" data-tour="map">
        <div className="mb-1 flex items-baseline justify-between text-sm">
          <span className="font-semibold">Depot map</span>
          <span className="text-xs text-muted-foreground">line length = round trip</span>
        </div>
        <DepotMap sites={mapSites} timeLimit={v.limits.min} />
      </div>
    </section>
  );
}

function WaitingRow({ d, v, detailed }: { d: Deferred; v: SV; detailed: boolean }) {
  const site = v.byId[d.id];
  const lines = explanationLines(d.explanation, d.id);
  return (
    <li className="py-2.5" data-tour={`wait-${d.id}`}>
      <div className="flex items-center gap-3">
        <SiteChip id={d.id} kind={d.urgent ? "miss" : "wait"} />
        <p className="min-w-0 flex-1 text-sm">
          <b className="font-semibold">{site?.name || d.id}</b> waits: <span className="text-muted-foreground">{shortReason(d, v.byId)}</span>
        </p>
        <WhyButton id={d.id} title={`Why ${d.id}${site?.name ? ` (${site.name})` : ""} waits`} lines={lines} />
      </div>
      {detailed && (
        <div className="mt-2 ml-9 space-y-1 border-l-2 pl-3 text-[13px] text-muted-foreground">
          {lines.map((l) => (
            <p key={l.label}>{l.text}</p>
          ))}
          {d.blocking_limits.length > 0 && (
            <p>
              Blocking limit:{" "}
              {d.blocking_limits.map((l) => (
                <span key={l} className="mr-1 rounded bg-warn-soft px-1.5 py-0.5 text-xs font-medium text-warn">
                  {l}
                </span>
              ))}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function Progress({ v }: { v: SV }) {
  const st = useStore((s) => s.single);
  const rt = useStore((s) => s.rt.single);
  const stops = v.runIds.map((id) => {
    const s = v.byId[id];
    const i = findRow(st.completed, id);
    return {
      id,
      load: Number(s?.load_kg ?? 0),
      time: Number(s?.round_trip_min ?? 0),
      urgent: !!s?.urgent,
      collected: v.completedIds.includes(id),
      k: i >= 0 ? st.completed[i].k : undefined,
    };
  });
  return (
    <Panel title="Run progress" meta="Mark a stop when the truck has collected it; the rest is re-planned" className="stale-dim" tour="progress">
      <div className="space-y-3">
        {v.blocked && (
          <Banner tone="error">
            <b>New trips are blocked.</b> {v.reason}
            <ul className="mt-1 list-disc pl-4">
              {v.excess.map((e) => (
                <li key={e.limit}>{excessText(e)}</li>
              ))}
            </ul>
          </Banner>
        )}
        <RunLane
          kind="run"
          stops={stops}
          disabled={rt.errors.length > 0 || rt.offline}
          onCollect={(id) => collect("single", id)}
          onUndo={(k) => undoCollect("single", k)}
          blocked={v.reason ?? undefined}
        />
      </div>
    </Panel>
  );
}

function CalcDetails({ v }: { v: SV }) {
  const rt = useStore((s) => s.rt.single);
  const hover = useStore((s) => s.hover);
  const input = (rt.last!.data as { input: { sites: { id: string }[]; serviced?: { id: string; load_kg: number; round_trip_min: number }[] } }).input;
  const rows = [
    ...v.completed.map((s) => ({ ...s, kind: "done" as const })),
    ...v.planned.map((s) => ({ ...s, kind: "run" as const })),
  ];
  const ghostSite = hover && v.deferred.some((d) => d.id === hover) ? v.byId[hover] : null;
  let cumKg = 0;
  let cumMin = 0;
  const kgTerms = rows.map((s) => Number(s.load_kg));
  const minTerms = rows.map((s) => Number(s.round_trip_min));
  const summary = rows.length
    ? `${kgTerms.map(fmt).join(" + ")} = ${fmt(v.weight)} kg, ${minTerms.map(fmt).join(" + ")} = ${fmt(v.time)} min`
    : "empty plan: totals 0 kg and 0 min";
  return (
    <Details title="Calculation details" summary={summary} id="calc-details">
      <div className="space-y-5">
        <CalculatedFrom at={rt.last!.at}>
          <Chip>
            Weight limit <b>{fmt(v.limits.kg)} kg</b>
          </Chip>
          <Chip>
            Time limit <b>{fmt(v.limits.min)} min</b>
          </Chip>
          <Chip>
            <b>{input.sites.length}</b> sites {input.sites.map((s) => s.id).join(", ")}
          </Chip>
          {input.serviced && input.serviced.length > 0 && (
            <Chip tone="done">
              Collected <b>{input.serviced.map((x) => `${x.id} (${fmt(x.load_kg)} kg, ${fmt(x.round_trip_min)} min)`).join(", ")}</b>
            </Chip>
          )}
        </CalculatedFrom>

        <div className="grid gap-4 md:grid-cols-2">
          {(["load_kg", "round_trip_min"] as const).map((key) => {
            const limit = key === "load_kg" ? v.limits.kg : v.limits.min;
            const used = key === "load_kg" ? v.weight : v.time;
            const unit = key === "load_kg" ? "kg" : "min";
            const ghost = ghostSite ? { id: ghostSite.id, value: Number(ghostSite[key]) } : null;
            const withGhost = used + (ghost?.value ?? 0);
            return (
              <div key={key}>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="text-muted-foreground">{key === "load_kg" ? "Weight" : "Time"}</span>
                  <span className={cn(withGhost > limit && ghost && "font-medium text-urgent")}>
                    {ghost
                      ? `With ${ghost.id}: ${fmt(withGhost)} ${unit}${withGhost > limit ? `, ${fmt(withGhost - limit)} ${unit} over` : ", fits"}`
                      : `${fmt(used)} of ${fmt(limit)} ${unit}, ${fmt(Math.max(0, limit - used))} ${unit} left`}
                  </span>
                </div>
                <LoadBar limit={limit} segments={runSegments(v, key)} ghost={ghost} unit={unit} />
              </div>
            );
          })}
        </div>
        <p className="-mt-2 text-xs text-muted-foreground">Point at a waiting site to see it added to the bars.</p>

        <div className="space-y-1.5">
          <Formula label="Total weight" terms={kgTerms} total={v.weight} unit="kg" limit={v.limits.kg} />
          <Formula label="Total time" terms={minTerms} total={v.time} unit="min" limit={v.limits.min} />
        </div>

        {rows.length > 0 && (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead className="bg-secondary/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Stop</th>
                  <th className="px-3 py-2 font-medium">Site</th>
                  <th className="px-3 py-2 text-right font-medium">Fill</th>
                  <th className="px-3 py-2 text-right font-medium">Load</th>
                  <th className="px-3 py-2 text-right font-medium">Round trip</th>
                  <th className="px-3 py-2 text-right font-medium">Weight so far</th>
                  <th className="px-3 py-2 text-right font-medium">Time so far</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s, i) => {
                  cumKg += Number(s.load_kg);
                  cumMin += Number(s.round_trip_min);
                  return (
                    <tr key={s.id} className={cn("border-t", hover === s.id && "bg-run-soft/60")}>
                      <td className="px-3 py-2 tabular-nums">{i + 1}</td>
                      <td className="px-3 py-2">
                        <span className="flex items-center gap-2">
                          <SiteChip id={s.id} kind={s.kind} size="sm" />
                          {s.name || s.id}
                          <span className="text-xs text-muted-foreground">{s.material}</span>
                          {s.kind === "done" && <span className="text-xs text-muted-foreground">collected</span>}
                        </span>
                      </td>
                      <td className={cn("px-3 py-2 text-right tabular-nums", s.urgent && "font-semibold text-urgent")}>{fmt(s.fill_pct)} %</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmt(s.load_kg)} kg</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmt(s.round_trip_min)} min</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmt(cumKg)} kg</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmt(cumMin)} min</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {v.baseline && v.comparison && (
          <div className="flex flex-wrap items-center gap-3 rounded-md bg-secondary/60 px-3 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              Simple baseline (ID order): {joinIds(v.baseline.selected)}, {v.baseline.urgent_count} urgent, {fmt(v.baseline.total_weight)} kg,{" "}
              {fmt(v.baseline.total_time)} min.{" "}
              {v.comparison.equal
                ? "Same result as the planner."
                : `The planner serves ${v.comparison.urgent_gain >= 0 ? "+" : ""}${v.comparison.urgent_gain} urgent, ${Number(v.comparison.weight_gain) >= 0 ? "+" : ""}${fmt(v.comparison.weight_gain)} kg.`}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                loadCompare("from-single");
                setTab("compare");
              }}
            >
              <ArrowRightLeft /> Compare these inputs
            </Button>
          </div>
        )}
      </div>
    </Details>
  );
}
