import { CircleCheck, Truck } from "lucide-react";
import { useMemo } from "react";
import { Banner, Chip, LoadBar, Panel, SiteChip, type Segment } from "@/components/bits";
import { DepotMap, type MapSite } from "@/components/DepotMap";
import { SpeakButton } from "@/components/SpeakButton";
import { CollectedList, ErrorList, ExpectBox, NumberField, ScenarioSelect, Section, SitesEditor, StaleBanner } from "@/components/inputs";
import { CalculatedFrom, Details, Formula, OperationLog, RunLane, Stat, StopSentence, WhyButton } from "@/components/results";
import { findRow, fmt, joinIds, stripLead, UNIT } from "@/lib/model";
import { fleetSentence } from "@/lib/speech";
import { fleetCheck, fleetScenarios } from "@/lib/scenarios";
import { applyBreakdown, collect, loadFleet, setVehicle, undoCollect, useStore } from "@/lib/store";
import type { FleetPlan, FleetRun, Unserved } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { FleetView as FV } from "@/lib/views";

const kindOf = (vehicle: string, i: number) => (i === 0 || vehicle === "V1" ? ("run" as const) : ("v2" as const));

function VehicleTag({ id, index }: { id: string; index: number }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-white",
        index === 0 ? "bg-run" : "bg-v2",
      )}
    >
      <Truck className="size-3.5" />
      {id}
    </span>
  );
}

export function FleetView() {
  const st = useStore((s) => s.fleet);
  const rt = useStore((s) => s.rt.fleet);
  const defaults = useStore((s) => s.defaults);
  const detailed = useStore((s) => s.detailed);
  const list = useMemo(() => fleetScenarios(defaults), [defaults]);
  const sc = list.find((x) => x.id === st.scenario);
  const { check, why } = useMemo(() => fleetCheck(st, list), [st, list]);
  const ctx = { sites: st.sites, vehicles: st.vehicles, completed: st.completed };
  const v = rt.last?.view ?? null;
  const fresh = !!v && !rt.errors.length && !rt.offline;
  const stateOf = (id: string) => {
    if (!v) return null;
    const i = v.joint.runs.findIndex((r) => r.planned.includes(id));
    if (i >= 0) return kindOf(v.joint.runs[i].vehicle, i);
    if (v.joint.unserved.some((u) => u.id === id)) return "wait" as const;
    return null;
  };

  return (
    <div className={cn("grid gap-5", detailed ? "lg:grid-cols-[440px_minmax(0,1fr)]" : "lg:grid-cols-[360px_minmax(0,1fr)]")}>
      <aside className="order-2 min-w-0 lg:order-1">
        <Panel title="Shift inputs" bodyClass="space-y-5">
          <Section title="Scenario">
            {list.length > 0 && sc && (
              <ScenarioSelect id="fleet-scenario" value={sc.id} options={list} onChange={(id) => loadFleet(id)} />
            )}
            {sc && (
              <ExpectBox
                note={sc.note}
                steps={sc.steps?.map((s) => ({ label: s.label, done: s.done(st), run: applyBreakdown }))}
                check={check}
                why={why}
                view={v}
                fresh={fresh}
                onReload={() => loadFleet(sc.id)}
              />
            )}
          </Section>
          <Section title="Vehicles" aside={<span className="text-xs text-muted-foreground">both leave the depot together</span>}>
            <div className="space-y-2.5" data-tour="vehicles">
              {st.vehicles.map((veh, i) => (
                <div key={i} className="grid grid-cols-[52px_1fr_1fr] items-end gap-2">
                  <div className="pb-2">
                    <VehicleTag id={veh.id} index={i} />
                  </div>
                  <NumberField label="Capacity" unit="kg" path={`vehicles[${i}].capacity_kg`} value={veh.capacity_kg} errors={rt.errors} onChange={(x) => setVehicle(i, "capacity_kg", x)} />
                  <NumberField label="Time" unit="min" path={`vehicles[${i}].time_limit_min`} value={veh.time_limit_min} errors={rt.errors} onChange={(x) => setVehicle(i, "time_limit_min", x)} />
                </div>
              ))}
            </div>
          </Section>
          <Section title="Containers" aside={<span className="text-xs text-muted-foreground">{st.sites.length} sites</span>}>
            <SitesEditor tab="fleet" rows={st.sites} errors={rt.errors} stateOf={stateOf} />
          </Section>
          <CollectedList tab="fleet" rows={st.completed} errors={rt.errors} />
          <ErrorList errors={rt.errors} ctx={ctx} />
          <p className="text-xs text-muted-foreground">
            Each selected site is collected in full by one vehicle. Joint planning checks every skip / V1 / V2 assignment.
          </p>
        </Panel>
      </aside>

      <div className="order-1 min-w-0 space-y-4 lg:order-2">
        <StaleBanner tab="fleet" ctx={ctx} />
        {v ? (
          <>
            <Hero v={v} />
            <Progress v={v} />
            <JointVsSequential v={v} />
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

function VehicleLine({ run, index, v }: { run: FleetRun; index: number; v: FV }) {
  const urgent = (id: string) => !!v.byId[id]?.urgent;
  const kind = kindOf(run.vehicle, index);
  const tag = <VehicleTag id={run.vehicle} index={index} />;
  let body;
  if (run.blocked) {
    body = <>no new trips: already over its {run.excess.map((e) => e.limit).join(" and ")} limit.</>;
  } else if (run.planned.length) {
    body = <StopSentence lead={run.completed.length ? "next goes to" : "goes to"} ids={run.planned} kind={kind} urgent={urgent} />;
  } else if (run.completed.length) {
    body = <>is done: nothing else fits after {joinIds(run.completed, ", ")}.</>;
  } else {
    body = <>stays at the depot: no site fits.</>;
  }
  return (
    <div className="flex items-start gap-3">
      <span className="mt-1.5 shrink-0">{tag}</span>
      <div className="min-w-0">
        <p className="text-[24px] leading-[1.35] font-semibold tracking-[-0.02em]">{body}</p>
        {run.completed.length > 0 && (
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            Already collected:
            {run.completed.map((id) => (
              <SiteChip key={id} id={id} kind="done" size="sm" urgent={urgent(id)} />
            ))}
          </p>
        )}
      </div>
    </div>
  );
}

function unservedReason(u: Unserved): string {
  if (u.no_vehicle_can_serve) return `${u.urgent ? "urgent, but " : ""}no vehicle can serve it on its own`;
  const lims = new Set(u.if_added.flatMap(([, ex]) => ex.map((e) => e.limit)));
  const what = lims.has("weight") && lims.has("time") ? "room or time" : lims.has("weight") ? "room" : "time";
  return `${u.urgent ? "urgent, but " : "not urgent, "}neither vehicle has enough ${what} left`;
}

function whyLines(u: Unserved) {
  const [head, ...rest] = u.explanation;
  const lines = rest.map((line) => {
    const m = /^(?:Adding \S+ to (\S+)|(\S+) is blocked)/.exec(line);
    return { label: m ? (m[1] || m[2]) : "Also", text: line };
  });
  if (!/is not served:$/.test(head)) lines.unshift({ label: "Overall", text: stripLead(head, u.id) });
  return lines;
}

function Hero({ v }: { v: FV }) {
  const detailed = useStore((s) => s.detailed);
  const capacity = v.joint.runs.reduce((a, r) => a + Number(r.capacity_kg), 0);
  const unserved = [...v.joint.unserved].sort((a, b) => Number(b.urgent) - Number(a.urgent));
  const mapSites: MapSite[] = [];
  v.joint.runs.forEach((r, i) => {
    r.sites.forEach((id, j) => {
      const s = v.byId[id];
      if (!s) return;
      mapSites.push({ ...s, state: r.completed.includes(id) ? "done" : kindOf(r.vehicle, i), order: j + 1, vehicle: r.vehicle });
    });
  });
  for (const u of v.joint.unserved) if (v.byId[u.id]) mapSites.push({ ...v.byId[u.id], state: "wait" });
  return (
    <section className="grid overflow-hidden rounded-lg border bg-card lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
      <div className="min-w-0 p-6">
        <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{v.completed.length ? "Re-planned after collected sites" : "Joint dispatch plan"}</p>
          <SpeakButton tab="fleet" text={fleetSentence(v)} />
        </div>
        <div className="space-y-2.5" data-tour="headline">
          {v.joint.runs.map((r, i) => (
            <VehicleLine key={r.vehicle} run={r} index={i} v={v} />
          ))}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2.5" data-tour="numbers">
          <Stat label="Urgent collected" value={v.urgent} of={`of ${v.urgentTotal}`} />
          <Stat label="Weight" value={v.weight} of={`/ ${fmt(capacity)} kg`} />
          <Stat label="Total trip time" value={v.time} unit="min" />
          <Stat label="Not served" value={v.joint.unserved.length} unit={v.joint.unserved.length === 1 ? "site" : "sites"} />
        </div>
        <div className="mt-5">
          {unserved.length ? (
            <ul className="divide-y border-y">
              {unserved.map((u) => {
                const site = v.byId[u.id];
                const lines = whyLines(u);
                return (
                  <li key={u.id} className="py-2.5">
                    <div className="flex items-center gap-3">
                      <SiteChip id={u.id} kind={u.urgent ? "miss" : "wait"} />
                      <p className="min-w-0 flex-1 text-sm">
                        <b className="font-semibold">{site?.name || u.id}</b> waits: <span className="text-muted-foreground">{unservedReason(u)}</span>
                        {site && <span className="text-muted-foreground"> (needs {fmt(site.load_kg)} kg, {fmt(site.round_trip_min)} min)</span>}
                      </p>
                      <WhyButton id={u.id} title={`Why ${u.id}${site?.name ? ` (${site.name})` : ""} is not served`} lines={lines} />
                    </div>
                    {detailed && (
                      <div className="mt-2 ml-9 space-y-1 border-l-2 pl-3 text-[13px] text-muted-foreground">
                        {lines.map((l) => (
                          <p key={l.label + l.text}>{l.text}</p>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <CircleCheck className="size-4 text-run-strong" /> Every site is served.
            </p>
          )}
        </div>
      </div>
      <div className="min-w-0 border-t p-5 lg:border-t-0 lg:border-l" data-tour="map">
        <div className="mb-1 flex items-baseline justify-between text-sm">
          <span className="font-semibold">Depot map</span>
          <span className="text-xs text-muted-foreground">line length = round trip</span>
        </div>
        <DepotMap sites={mapSites} fleet />
      </div>
    </section>
  );
}

function Progress({ v }: { v: FV }) {
  const st = useStore((s) => s.fleet);
  const rt = useStore((s) => s.rt.fleet);
  return (
    <Panel title="Run progress" meta="Mark a stop when that vehicle has collected it; both runs are re-planned" tour="progress">
      <div className="space-y-3">
        {v.joint.runs.map((r, i) => {
          const stops = r.sites.map((id) => {
            const s = v.byId[id];
            const j = findRow(st.completed, id);
            return {
              id,
              load: Number(s?.load_kg ?? 0),
              time: Number(s?.round_trip_min ?? 0),
              urgent: !!s?.urgent,
              collected: r.completed.includes(id),
              k: j >= 0 ? st.completed[j].k : undefined,
            };
          });
          return (
            <div key={r.vehicle} className="space-y-2">
              {r.blocked && (
                <Banner tone="error">
                  <b>{r.vehicle}: new trips are blocked.</b>{" "}
                  {r.excess.map((e) => `${e.limit === "weight" ? "Weight" : "Time"} ${fmt(e.needed)} > ${fmt(e.allowed)} ${UNIT[e.limit]} (excess ${fmt(e.excess)})`).join("; ")}.
                </Banner>
              )}
              <RunLane
                label={
                  <span className="w-14">
                    <VehicleTag id={r.vehicle} index={i} />
                  </span>
                }
                kind={kindOf(r.vehicle, i)}
                stops={stops}
                disabled={rt.errors.length > 0 || rt.offline}
                onCollect={(id) => collect("fleet", id, r.vehicle)}
                onUndo={(k) => undoCollect("fleet", k)}
                blocked={r.blocked ? "new trips blocked" : "no sites for this vehicle"}
              />
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function signed(n: number, unit: string) {
  const x = Number(n);
  if (x === 0) return `±0 ${unit}`;
  return `${x > 0 ? "+" : "−"}${fmt(Math.abs(x))} ${unit}`;
}

function PlanColumn({ title, sub, plan, mark, tone, v }: { title: string; sub: string; plan: FleetPlan; mark: Set<string>; tone: "key" | "extra"; v: FV }) {
  return (
    <div className="rounded-md border p-4">
      <div className="mb-3">
        <div className="font-semibold">{title}</div>
        <div className="text-xs text-muted-foreground">{sub}</div>
      </div>
      <div className="space-y-2">
        {plan.runs.map((r, i) => (
          <div key={r.vehicle} className="flex items-center gap-2 text-sm">
            <VehicleTag id={r.vehicle} index={i} />
            <span className="flex min-w-0 flex-1 flex-wrap gap-1">
              {r.sites.length ? (
                r.sites.map((id) => (
                  <span
                    key={id}
                    className={cn(
                      "rounded-full p-0.5",
                      mark.has(id) && (tone === "key" ? "bg-run-soft ring-2 ring-run" : "bg-warn-soft ring-2 ring-warn"),
                    )}
                    title={mark.has(id) ? (tone === "key" ? `${id}: only the joint plan serves it` : `${id}: served instead`) : undefined}
                  >
                    <SiteChip id={id} kind={r.completed.includes(id) ? "done" : kindOf(r.vehicle, i)} urgent={!!v.byId[id]?.urgent} />
                  </span>
                ))
              ) : (
                <span className="text-muted-foreground">no sites</span>
              )}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {fmt(r.load_kg)} kg, {fmt(r.time_min)} min
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 border-t pt-2 text-sm font-medium tabular-nums">
        {plan.urgent_count} urgent, {fmt(plan.total_weight)} kg, {fmt(plan.total_time)} min
      </div>
      {mark.size > 0 && (
        <p className={cn("mt-1 text-xs font-medium", tone === "key" ? "text-run-strong" : "text-warn")}>
          {tone === "key" ? "Only this plan serves " : "Serves instead: "}
          {[...mark].map((id) => `${id}${v.byId[id]?.urgent ? " (urgent)" : ""}`).join(", ")}
        </p>
      )}
    </div>
  );
}

function JointVsSequential({ v }: { v: FV }) {
  const d = v.comparison.sequential_vs_joint;
  const missed = new Set(d.missed);
  const extra = new Set(d.extra);
  const same = Number(d.urgent) === 0 && Number(d.weight) === 0 && Number(d.time) === 0;
  const names = (ids: string[]) => ids.map((id) => `${id}${v.byId[id]?.urgent ? " (urgent)" : ""}`).join(", ");
  const verdict = same
    ? "Sequential planning matches the joint plan on this shift."
    : `Sequential planning loses ${[
        d.urgent < 0 ? `${Math.abs(d.urgent)} urgent site${Math.abs(d.urgent) === 1 ? "" : "s"}` : "",
        Number(d.weight) < 0 ? `${fmt(Math.abs(d.weight))} kg` : "",
      ]
        .filter(Boolean)
        .join(" and ") || "time"}: it misses ${names(d.missed)}.`;
  return (
    <Details
      title="Compare with sequential planning"
      summary={verdict}
      defaultOpen={!same}
      id="joint-vs-sequential"
    >
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Sequential: V2 takes its best run first, then V1 plans from what is left. Joint: both vehicles are planned together.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <PlanColumn title="Joint plan (mode C)" sub="both vehicles planned together" plan={v.joint} mark={missed} tone="key" v={v} />
          <PlanColumn title="Sequential (mode B)" sub="V2 first, then V1" plan={v.sequential} mark={extra} tone="extra" v={v} />
        </div>
        {same ? (
          <Banner tone="info">
            <span className="flex items-center gap-1.5">
              <CircleCheck className="size-4 text-run-strong" />
              Sequential planning matches the joint plan here. Load an own example to see a shift where it loses.
            </span>
          </Banner>
        ) : (
          <Banner tone="warn">
            <b>
              Sequential vs joint: {d.urgent > 0 ? "+" : d.urgent < 0 ? "−" : "±"}
              {Math.abs(d.urgent)} urgent, {signed(d.weight, "kg")}, {signed(d.time, "min")}.
            </b>{" "}
            The site that made the difference: <b>{names(d.missed)}</b>, served only by the joint plan (ringed in green)
            {d.extra.length ? `; sequential serves ${names(d.extra)} instead (ringed in amber)` : ""}.
          </Banner>
        )}
        <p className="text-sm text-muted-foreground">
          ID order (mode A), each site to the first vehicle with room: {joinIds(v.idOrder.runs[0]?.sites)} / {joinIds(v.idOrder.runs[1]?.sites)}.{" "}
          {v.comparison.summary[1] ?? ""}
        </p>
      </div>
    </Details>
  );
}

function CalcDetails({ v }: { v: FV }) {
  const rt = useStore((s) => s.rt.fleet);
  const hover = useStore((s) => s.hover);
  const ghostSite = hover && v.joint.unserved.some((u) => u.id === hover) ? v.byId[hover] : null;
  const summary = v.joint.runs.map((r) => `${r.vehicle} ${fmt(r.load_kg)} kg, ${fmt(r.time_min)} min`).join("; ");
  return (
    <Details title="Calculation details" summary={summary} id="fleet-calc-details">
      <div className="space-y-5">
        <CalculatedFrom at={rt.last!.at}>
          {v.vehicles.map((x) => (
            <Chip key={x.id}>
              {x.id} <b>{fmt(x.capacity_kg)} kg, {fmt(x.time_limit_min)} min</b>
            </Chip>
          ))}
          <Chip>
            <b>{v.sitesIn.length}</b> sites {v.sitesIn.map((s) => s.id).join(", ")}
          </Chip>
          {v.completed.length > 0 && (
            <Chip tone="done">
              Collected <b>{v.completed.map((c) => `${c.vehicle}: ${c.id}`).join(", ")}</b>
            </Chip>
          )}
        </CalculatedFrom>
        <div className="grid gap-4 lg:grid-cols-2">
          {v.joint.runs.map((r, i) => {
            const rows = r.sites.map((id) => v.byId[id]).filter(Boolean);
            const seg = (key: "load_kg" | "round_trip_min"): Segment[] =>
              rows.map((s) => ({ id: s.id, value: Number(s[key]), kind: r.completed.includes(s.id) ? "done" : kindOf(r.vehicle, i) }));
            return (
              <div key={r.vehicle} className="space-y-3 rounded-md border p-4">
                <div className="flex items-center gap-2">
                  <VehicleTag id={r.vehicle} index={i} />
                  <span className="text-sm text-muted-foreground">
                    {fmt(r.capacity_kg)} kg, {fmt(r.time_limit_min)} min
                  </span>
                  <span className="ml-auto text-sm font-medium">{joinIds(r.sites)}</span>
                </div>
                {(["load_kg", "round_trip_min"] as const).map((key) => {
                  const limit = Number(key === "load_kg" ? r.capacity_kg : r.time_limit_min);
                  const used = Number(key === "load_kg" ? r.load_kg : r.time_min);
                  const unit = key === "load_kg" ? "kg" : "min";
                  const ghost = ghostSite ? { id: ghostSite.id, value: Number(ghostSite[key]) } : null;
                  const withGhost = used + (ghost?.value ?? 0);
                  return (
                    <div key={key}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-muted-foreground">{key === "load_kg" ? "Weight" : "Time"}</span>
                        <span className={cn(ghost && withGhost > limit && "font-medium text-urgent")}>
                          {ghost ? `With ${ghost.id}: ${fmt(withGhost)} ${unit}${withGhost > limit ? `, ${fmt(withGhost - limit)} ${unit} over` : ", fits"}` : `${fmt(used)} of ${fmt(limit)} ${unit}`}
                        </span>
                      </div>
                      <LoadBar limit={limit} segments={seg(key)} ghost={ghost} unit={unit} />
                    </div>
                  );
                })}
                <div className="space-y-1">
                  <Formula label="Load" terms={rows.map((s) => Number(s.load_kg))} total={Number(r.load_kg)} unit="kg" limit={Number(r.capacity_kg)} />
                  <Formula label="Time" terms={rows.map((s) => Number(s.round_trip_min))} total={Number(r.time_min)} unit="min" limit={Number(r.time_limit_min)} />
                </div>
              </div>
            );
          })}
        </div>
        <div className="space-y-1">
          <Formula label="Fleet weight" terms={v.joint.runs.map((r) => Number(r.load_kg))} total={v.weight} unit="kg" limit={v.joint.runs.reduce((a, r) => a + Number(r.capacity_kg), 0)} />
          <p className="text-xs text-muted-foreground">
            Total trip time {v.joint.runs.map((r) => `${r.vehicle} ${fmt(r.time_min)}`).join(" + ")} = {fmt(v.time)} min. Point at a site that is not served to see it added to both vehicles’ bars.
          </p>
        </div>
      </div>
    </Details>
  );
}
