// Compare tab: the planner's run next to the case guide's simple rule (the baseline) on the
// same shift. Both plans and the differences come from POST /api/plan; this view only
// explains them. The step-by-step baseline trace re-reads the API's input rows to show why
// the baseline took each site, and is shown only when it reproduces the API's baseline.
import NumberFlow from "@number-flow/react";
import { CircleCheck, Equal, Info } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { Chip, LoadBar, Num, Panel, SiteChip } from "@/components/bits";
import {
  ErrorList,
  ExpectBox,
  NumberField,
  ScenarioSelect,
  Section,
  SitesEditor,
  StaleBanner,
} from "@/components/inputs";
import { clock, fmt, humanField, joinIds, sameList, stripLead, type NamingContext } from "@/lib/model";
import { COMPARE_SCENARIOS, compareCheck, compareScenario } from "@/lib/scenarios";
import { loadCompare, setLimit, useStore } from "@/lib/store";
import type { Deferred, Plan, SiteOut } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { CompareView as CompareModel } from "@/lib/views";

export function CompareView() {
  const st = useStore((s) => s.compare);
  const rt = useStore((s) => s.rt.compare);
  const detailed = useStore((s) => s.detailed);
  const sc = compareScenario(st.scenario);
  const expect = useMemo(() => compareCheck(st), [st]);
  const ctx = useMemo<NamingContext>(() => ({ sites: st.sites, completed: [] }), [st.sites]);
  const stale = rt.errors.length > 0 || rt.offline;
  const last = rt.last;

  return (
    <div className={cn("grid items-start gap-5", detailed ? "lg:grid-cols-[440px_minmax(0,1fr)]" : "lg:grid-cols-[360px_minmax(0,1fr)]")}>
      <Panel title="Shift inputs" className="order-2 lg:order-1">
        <div className="space-y-5">
          <Section title="Scenario">
            <ScenarioSelect id="compare-scenario" value={sc.id} options={COMPARE_SCENARIOS} onChange={(id) => loadCompare(id)} />
            <ExpectBox note={sc.note} check={expect.check} why={expect.why} view={last?.view ?? null} fresh={!stale} onReload={() => loadCompare(sc.id)} />
          </Section>
          <Section title="Vehicle limits">
            <div className="grid grid-cols-2 gap-3">
              <NumberField
                label="Weight limit"
                unit="kg"
                path="limits.capacity_kg"
                value={st.limits.capacity_kg}
                errors={rt.errors}
                onChange={(v) => setLimit("compare", "capacity_kg", v)}
              />
              <NumberField
                label="Time limit"
                unit="min"
                path="limits.time_limit_min"
                value={st.limits.time_limit_min}
                errors={rt.errors}
                onChange={(v) => setLimit("compare", "time_limit_min", v)}
              />
            </div>
          </Section>
          <Section title="Containers" aside={<span className="text-xs text-muted-foreground">{st.sites.length} sites</span>}>
            <SitesEditor tab="compare" rows={st.sites} errors={rt.errors} />
          </Section>
          <ErrorList errors={rt.errors} ctx={ctx} />
          <p className="border-t pt-3 text-xs text-muted-foreground">
            The baseline is the case guide’s simple rule: visit sites in ID order and take the next one if both remaining
            limits allow it.
          </p>
        </div>
      </Panel>

      <div className="order-1 min-w-0 space-y-4 lg:order-2">
        <StaleBanner tab="compare" ctx={ctx} />
        {last ? (
          <Results v={last.view} at={last.at} detailed={detailed} stale={stale} />
        ) : rt.offline ? null : (
          <Panel>
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <Info className="size-5 text-muted-foreground" />
              <h3 className="font-semibold">{rt.errors.length ? "No valid result yet" : "Waiting for the first calculation"}</h3>
              <p className="max-w-md text-sm text-muted-foreground">
                {rt.errors.length
                  ? `Fix ${humanField(ctx, rt.errors[0].field)}: ${rt.errors[0].message}`
                  : "Results appear here as soon as the inputs are valid."}
              </p>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- results

function verdict(v: CompareModel): string {
  const c = v.comparison;
  const ug = Number(c.urgent_gain);
  const wg = Number(c.weight_gain);
  const td = Number(c.time_diff);
  if (c.equal) {
    return sameList(v.plan.selected, v.baseline.selected)
      ? "Both methods choose the same run."
      : "Both methods reach the same totals with different sites.";
  }
  if (ug > 0) return `The planner serves ${ug} more urgent site${ug === 1 ? "" : "s"} than the simple rule.`;
  if (ug === 0 && wg > 0) return `The planner collects ${fmt(wg)} kg more than the simple rule.`;
  if (ug === 0 && wg === 0 && td < 0) return `The planner needs ${fmt(-td)} min less for the same result.`;
  return "The planner and the simple rule choose different runs.";
}

function Results({ v, at, detailed, stale }: { v: CompareModel; at: string; detailed: boolean; stale: boolean }) {
  const { plan, baseline, comparison: c } = v;
  const onlyPlanner = plan.selected.filter((id) => !baseline.selected.includes(id));
  const onlyBaseline = baseline.selected.filter((id) => !plan.selected.includes(id));
  const ug = Number(c.urgent_gain);
  const wg = Number(c.weight_gain);
  const td = Number(c.time_diff);

  return (
    <div className={cn("space-y-4 transition-opacity", stale && "opacity-60")}>
      <section className="rounded-lg border bg-card px-5 py-4">
        <div className="flex gap-3">
          {c.equal ? (
            <Equal className="mt-1 size-5 shrink-0 text-muted-foreground" />
          ) : (
            <CircleCheck className="mt-1 size-5 shrink-0 text-run-strong" />
          )}
          <div className="min-w-0 space-y-1">
            <h2 className="text-lg font-semibold tracking-[-0.01em]">{verdict(v)}</h2>
            <p className="text-[13px] text-muted-foreground">{c.summary}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3 text-xs text-muted-foreground">
          <span>Calculated from</span>
          <Chip>
            Weight limit <b className="text-foreground">{fmt(v.limits.kg)} kg</b>
          </Chip>
          <Chip>
            Time limit <b className="text-foreground">{fmt(v.limits.min)} min</b>
          </Chip>
          <Chip>
            <b className="text-foreground">{v.sitesIn.length}</b> sites {v.sitesIn.map((s) => s.id).join(", ")}
          </Chip>
          <span className="ml-auto tabular-nums" title="Time of this calculation">
            {clock(at)}
          </span>
        </div>
      </section>

      {/* Planner value first; the API's difference to the baseline beside it ("+1 vs baseline", "same"). */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Delta
          label="Urgent sites"
          value={plan.urgent_count}
          unit="urgent"
          diff={ug}
          baseline={`${baseline.urgent_count} urgent`}
          good={ug > 0}
        />
        <Delta
          label="Weight collected"
          value={Number(plan.total_weight)}
          unit="kg"
          diff={wg}
          baseline={`${fmt(baseline.total_weight)} kg`}
          good={ug === 0 && wg > 0}
        />
        <Delta
          label="Trip time"
          value={Number(plan.total_time)}
          unit="min"
          diff={td}
          baseline={`${fmt(baseline.total_time)} min, limit ${fmt(v.limits.min)} min`}
          good={ug === 0 && wg === 0 && td < 0}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <MethodPanel
          title="Baseline"
          meta="simple rule: ID order, take a site if both limits allow"
          who="baseline"
          plan={baseline}
          v={v}
          only={onlyBaseline}
          detailed={detailed}
        >
          <BaselineTrace v={v} />
        </MethodPanel>
        <MethodPanel
          title="Planner"
          meta="exact search, urgent sites first"
          who="planner"
          plan={plan}
          v={v}
          only={onlyPlanner}
          detailed={detailed}
          explain
        >
          <p className="text-[13px] text-muted-foreground">
            Checks all 2<sup>{v.sitesIn.length}</sup> = {2 ** v.sitesIn.length} combinations of the {v.sitesIn.length} sites
            and ranks them: most urgent sites, then most weight, then shortest time, then alphabetically first IDs.
          </p>
        </MethodPanel>
      </div>
    </div>
  );
}

function Delta({ label, value, unit, diff, baseline, good = false }: {
  label: string;
  value: number; // the planner's value
  unit: string;
  diff: number; // planner − baseline, as the API computed it
  baseline: string;
  good?: boolean;
}) {
  const d = Number(diff) || 0;
  return (
    <div className="rounded-lg border bg-card px-4 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span
          className={cn(
            "rounded-full px-2 py-px text-xs font-medium whitespace-nowrap tabular-nums",
            d === 0 ? "bg-secondary text-muted-foreground" : good ? "bg-run-soft text-run-strong" : "bg-secondary text-foreground",
          )}
          title="Planner − baseline"
        >
          {d === 0 ? "same as baseline" : `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))} ${unit} vs baseline`}
        </span>
      </div>
      <div className="mt-0.5 flex items-baseline gap-1.5">
        <NumberFlow value={value || 0} format={{ maximumFractionDigits: 2 }} className="text-2xl font-semibold tabular-nums tracking-[-0.01em]" />
        <span className="text-xs text-muted-foreground">{unit} with the planner</span>
      </div>
      <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">Baseline: {baseline}</div>
    </div>
  );
}

function MethodPanel({ title, meta, who, plan, v, only, detailed, explain = false, children }: {
  title: string;
  meta: string;
  who: "planner" | "baseline";
  plan: Plan;
  v: CompareModel;
  only: string[];
  detailed: boolean;
  explain?: boolean;
  children: ReactNode;
}) {
  const sel = plan.selected.map((id) => v.byId[id]).filter((s): s is SiteOut => !!s);
  const urgentTotal = v.sitesIn.filter((s) => s.urgent).length;
  const urgentLeft = plan.deferred.filter((d) => d.urgent);
  const unique = new Set(only);

  return (
    <Panel title={title} meta={meta}>
      <div className="space-y-4">
        <div>
          <div className="flex min-h-8 flex-wrap items-center gap-x-1.5 gap-y-2 pb-1.5">
            {sel.length ? (
              sel.map((s) => (
                <span key={s.id} className="relative inline-flex flex-col items-center">
                  <SiteChip id={s.id} kind="run" urgent={s.urgent} />
                  {unique.has(s.id) && (
                    <span aria-hidden className="absolute -bottom-1.5 h-0.5 w-3.5 rounded-full bg-foreground/70" />
                  )}
                </span>
              ))
            ) : (
              <span className="text-sm text-muted-foreground">No sites</span>
            )}
          </div>
          {only.length > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              Underlined: only the {who} takes {joinIds(only, ", ")}.
            </p>
          )}
          {!sel.length && plan.reason && <p className="mt-1 text-xs text-muted-foreground">{plan.reason}</p>}
        </div>

        <dl className="grid grid-cols-3 gap-3 border-t pt-3">
          <Total label="Urgent" value={plan.urgent_count} of={`of ${urgentTotal}`} />
          <Total label="Weight" value={Number(plan.total_weight)} of={`of ${fmt(v.limits.kg)} kg`} />
          <Total label="Time" value={Number(plan.total_time)} of={`of ${fmt(v.limits.min)} min`} />
        </dl>

        {detailed && (
          <div className="space-y-3">
            <Bar label="Weight" used={Number(plan.total_weight)} limit={v.limits.kg} unit="kg">
              <LoadBar limit={v.limits.kg} unit="kg" segments={sel.map((s) => ({ id: s.id, value: Number(s.load_kg), kind: "run" }))} />
            </Bar>
            <Bar label="Time" used={Number(plan.total_time)} limit={v.limits.min} unit="min">
              <LoadBar limit={v.limits.min} unit="min" segments={sel.map((s) => ({ id: s.id, value: Number(s.round_trip_min), kind: "run" }))} />
            </Bar>
          </div>
        )}

        {/* planner: how it searches, then why urgent sites are left out; baseline: what it
            left out, then its step-by-step trace */}
        {detailed && explain && children}
        <UrgentLeft items={urgentLeft} explain={detailed && explain} />
        {detailed && !explain && children}
      </div>
    </Panel>
  );
}

function Total({ label, value, of }: { label: string; value: number; of: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-1">
        <Num value={value} className="text-lg font-semibold" />
        <span className="text-xs text-muted-foreground">{of}</span>
      </dd>
    </div>
  );
}

function Bar({ label, used, limit, unit, children }: {
  label: string;
  used: number;
  limit: number;
  unit: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span className="tabular-nums">
          <b className="font-semibold text-foreground">{fmt(used)}</b> of {fmt(limit)} {unit}
        </span>
      </div>
      {children}
    </div>
  );
}

/** Urgent sites this method leaves out; in detailed view the planner says why. */
function UrgentLeft({ items, explain }: { items: Deferred[]; explain: boolean }) {
  if (!items.length) return <p className="text-xs text-muted-foreground">Every urgent site is in this run.</p>;
  if (!explain) {
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <span>Urgent sites left out</span>
        {items.map((d) => (
          <SiteChip key={d.id} id={d.id} kind="miss" size="sm" />
        ))}
      </div>
    );
  }
  return (
    <Section title="Urgent sites left out">
      <ul className="space-y-1.5">
        {items.map((d) => (
          <li key={d.id} className="flex gap-2 text-[13px]">
            <SiteChip id={d.id} kind="miss" size="sm" className="mt-px" />
            <span className="min-w-0 text-foreground/85">{stripLead(d.explanation[0] ?? "", d.id)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ---------------------------------------------------------------- baseline trace

interface TraceStep {
  s: SiteOut;
  taken: boolean;
  text: string;
}

/** The baseline's decisions, one site at a time, from the same rows the API used. */
function baselineTrace(sites: SiteOut[], limits: { kg: number; min: number }): TraceStep[] {
  const ordered = [...sites].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const eps = 1e-9;
  let w = 0;
  let t = 0;
  return ordered.map((s) => {
    const nw = w + Number(s.load_kg);
    const nt = t + Number(s.round_trip_min);
    const okW = nw <= limits.kg + eps;
    const okT = nt <= limits.min + eps;
    if (okW && okT) {
      w = nw;
      t = nt;
      return { s, taken: true, text: `Taken: now ${fmt(w)} of ${fmt(limits.kg)} kg, ${fmt(t)} of ${fmt(limits.min)} min` };
    }
    const why = [
      okW ? "" : `weight ${fmt(nw)} > ${fmt(limits.kg)} kg`,
      okT ? "" : `time ${fmt(nt)} > ${fmt(limits.min)} min`,
    ]
      .filter(Boolean)
      .join(" and ");
    return { s, taken: false, text: `Skipped: ${why}` };
  });
}

function BaselineTrace({ v }: { v: CompareModel }) {
  const trace = baselineTrace(v.sitesIn, v.limits);
  const ok = sameList(
    trace.filter((x) => x.taken).map((x) => x.s.id),
    v.baseline.selected,
  );
  if (!ok || !trace.length) return null;
  return (
    <Section title="Step by step, in ID order">
      <ol className="divide-y rounded-md border text-[13px]">
        {trace.map((x) => (
          <li key={x.s.id} className={cn("flex items-center gap-2 px-2.5 py-1.5", !x.taken && "text-muted-foreground")}>
            <SiteChip id={x.s.id} kind={x.taken ? "run" : "wait"} urgent={x.s.urgent} size="sm" />
            <span className="w-[5.5rem] shrink-0 text-xs tabular-nums text-muted-foreground">
              {fmt(x.s.load_kg)} kg, {fmt(x.s.round_trip_min)} min
            </span>
            <span className="min-w-0">{x.text}</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}
