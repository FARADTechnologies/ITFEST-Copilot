// Result pieces shared by the one- and two-vehicle tabs.
import { ChevronDown, CircleHelp, History, Lock, Route, Undo2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { clock, fmt } from "@/lib/model";
import { unpinWhy, usePresenter } from "@/lib/presenter";
import { clearLog, setHover, useStore, type LogEntry, type Summary } from "@/lib/store";
import type { CalcTab } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Num, type ChipKind } from "./bits";

/** "Send the truck to (A), then (B)." with the stops as the map's tokens. */
export function StopSentence({ lead, ids, kind = "run", urgent, end = "." }: {
  lead: ReactNode;
  ids: string[];
  kind?: ChipKind;
  urgent: (id: string) => boolean;
  end?: string;
}) {
  return (
    <span>
      {lead}{" "}
      {ids.map((id, i) => (
        <span key={id} className="whitespace-nowrap">
          {i > 0 && (i === ids.length - 1 ? ", then " : ", ")}
          <HeadlineToken id={id} kind={kind} urgent={urgent(id)} />
          {i === ids.length - 1 ? end : ""}
        </span>
      ))}
    </span>
  );
}

function HeadlineToken({ id, kind, urgent }: { id: string; kind: ChipKind; urgent: boolean }) {
  const hover = useStore((s) => s.hover);
  return (
    <span
      onMouseEnter={() => setHover(id)}
      onMouseLeave={() => setHover(null)}
      className={cn(
        "mx-0.5 inline-grid size-[1.25em] translate-y-[-0.06em] place-items-center rounded-full align-middle text-[0.8em] font-semibold text-white transition-shadow",
        kind === "v2" ? "bg-v2" : kind === "done" ? "bg-done" : "bg-run",
        urgent && "ring-[3px] ring-urgent ring-offset-2 ring-offset-card",
        hover === id && "outline-2 outline-offset-4 outline-foreground/50",
      )}
      aria-label={`site ${id}${urgent ? ", urgent" : ""}`}
    >
      {id}
    </span>
  );
}

/** A key number: label, animated value, "of" part, optional thin bar under it. */
export function Stat({ label, value, of, unit, children, over = false, className }: {
  label: string;
  value: number;
  of?: ReactNode;
  unit?: string;
  children?: ReactNode;
  over?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 rounded-lg border bg-card px-4 py-3", className)}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 flex items-baseline gap-1.5">
        <Num value={value} className={cn("text-[26px] leading-none font-semibold tracking-tight", over && "text-urgent")} />
        {of !== undefined && <span className="text-sm text-muted-foreground">{of}</span>}
        {unit && of === undefined && <span className="text-sm text-muted-foreground">{unit}</span>}
      </div>
      {children && <div className="mt-2.5">{children}</div>}
    </div>
  );
}

/** "Why?" — the planner's own explanation lines, labelled. */
export function WhyButton({ id, lines, title }: { id: string; lines: { label: string; text: string; tone?: "alt" }[]; title: string }) {
  const [open, setOpen] = useState(false);
  const pinned = usePresenter((p) => p.active && p.why === id); // presenter mode opens it
  return (
    <Popover
      open={open || pinned}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o && pinned) unpinWhy();
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="xs" className="shrink-0" aria-label={`Why is ${id} not in the plan?`}>
          <CircleHelp /> Why?
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(92vw,26rem)] p-0"
        data-tour="why-popover"
        onOpenAutoFocus={pinned ? (e) => e.preventDefault() : undefined}
      >
        <div className="border-b px-4 py-2.5 text-sm font-semibold">{title}</div>
        <dl className="space-y-2.5 px-4 py-3 text-sm">
          {lines.map((l) => (
            <div key={l.label}>
              <dt className="text-xs text-muted-foreground">{l.label}</dt>
              <dd className={cn("mt-0.5", l.tone === "alt" && "flex gap-1.5")}>
                {l.tone === "alt" && <Route className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />}
                <span>{l.text}</span>
              </dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}

/** A collapsible block for details on demand; opens by itself in the detailed view. */
export function Details({ title, summary, children, defaultOpen = false, id }: {
  title: string;
  summary?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  id?: string;
}) {
  const detailed = useStore((s) => s.detailed);
  const [open, setOpen] = useState<boolean | null>(null);
  const pinned = usePresenter((p) => p.active && !!id && p.expand === id); // presenter mode opens it
  const isOpen = pinned || (open ?? (defaultOpen || detailed));
  return (
    <Collapsible open={isOpen} onOpenChange={setOpen} className="rounded-lg border bg-card" id={id}>
      <CollapsibleTrigger asChild>
        <button type="button" className="flex w-full items-center gap-3 rounded-lg px-5 py-3.5 text-left hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none">
          <span className="text-[15px] font-semibold">{title}</span>
          {summary && <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{summary}</span>}
          <span className="ml-auto flex items-center gap-1 text-sm text-muted-foreground">
            {isOpen ? "Hide" : "Show"}
            <ChevronDown className={cn("size-4 transition-transform", isOpen && "rotate-180")} />
          </span>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="border-t px-5 pt-4 pb-5">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export interface LaneStop {
  id: string;
  load: number;
  time: number;
  collected: boolean;
  urgent: boolean;
  k?: string; // row key of a collected site (for Undo)
}

/** Depot → stops → unload, with Mark collected on planned stops and Undo on collected ones. */
export function RunLane({ label, kind, stops, onCollect, onUndo, disabled, blocked }: {
  label?: ReactNode;
  kind: "run" | "v2";
  stops: LaneStop[];
  onCollect: (id: string) => void;
  onUndo: (k: string) => void;
  disabled: boolean;
  blocked?: ReactNode;
}) {
  const hover = useStore((s) => s.hover);
  const firstPlanned = stops.findIndex((s) => !s.collected);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {label}
      <span className="rounded-md bg-done px-2.5 py-1.5 text-sm font-semibold text-white">Depot</span>
      {stops.map((s, i) => (
        <div key={s.id} className="flex items-center gap-2">
          <Connector />
          <div
            onMouseEnter={() => setHover(s.id)}
            onMouseLeave={() => setHover(null)}
            className={cn(
              "flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm transition-colors",
              s.collected ? "bg-secondary" : i === firstPlanned ? (kind === "v2" ? "border-v2/40 bg-v2-soft" : "border-run/40 bg-run-soft") : "bg-card",
              hover === s.id && "ring-2 ring-foreground/15",
            )}
          >
            <span className="flex items-center gap-1.5 font-semibold">
              <span
                className={cn(
                  "grid size-[18px] place-items-center rounded-full border text-[10px] tabular-nums",
                  s.collected ? "border-done text-done" : kind === "v2" ? "border-v2 text-v2" : "border-run text-run-strong",
                )}
                aria-label={`stop ${i + 1}`}
              >
                {i + 1}
              </span>
              {s.id}
            </span>
            {s.urgent && <span className="size-1.5 rounded-full bg-urgent" aria-label="urgent" />}
            <span className="text-muted-foreground tabular-nums">
              {fmt(s.load)} kg, {fmt(s.time)} min
            </span>
            {s.collected ? (
              <>
                <span className="inline-flex items-center gap-1 text-xs font-medium">
                  <Lock className="size-3" /> Collected
                </span>
                {s.k && (
                  <Button variant="ghost" size="xs" onClick={() => onUndo(s.k!)} aria-label={`Undo collected ${s.id}`}>
                    <Undo2 /> Undo
                  </Button>
                )}
              </>
            ) : (
              <Button
                size="xs"
                variant={i === firstPlanned ? "default" : "outline"}
                className={cn(i === firstPlanned && kind === "v2" && "bg-v2 hover:bg-v2/90")}
                disabled={disabled}
                title={disabled ? "Fix the inputs first" : `Mark ${s.id} collected; the rest is re-planned`}
                onClick={() => onCollect(s.id)}
              >
                Mark collected
              </Button>
            )}
          </div>
        </div>
      ))}
      {stops.length === 0 && (
        <>
          <Connector />
          <span className="text-sm text-muted-foreground">{blocked ?? "no stops"}</span>
        </>
      )}
      <Connector />
      <span className="rounded-md bg-secondary px-2.5 py-1.5 text-sm font-medium">Unload</span>
    </div>
  );
}

function Connector() {
  return <span aria-hidden className="h-px w-4 bg-foreground/25" />;
}

// ---------------------------------------------------------------- operation log

const KIND: Record<LogEntry["kind"], [string, string]> = {
  input: ["Input", "bg-secondary"],
  calc: ["Recalculated", "bg-secondary"],
  serviced: ["Collected", "bg-run-soft text-run-strong"],
  scenario: ["Scenario", "bg-secondary"],
  invalid: ["Invalid", "bg-warn-soft text-warn"],
  reset: ["Reset", "bg-secondary"],
};
const TAB_NAMES: Record<CalcTab, string> = { single: "One vehicle", fleet: "Two vehicles", compare: "Compare" };

function Delta({ before, after, k, unit = "", wrap = false }: { before: Summary | null; after: Summary | null; k: keyof Summary; unit?: string; wrap?: boolean }) {
  const a = after ? after[k] : null;
  const b = before ? before[k] : null;
  if (after === null) return <span className="text-muted-foreground">{b === null || b === undefined ? "—" : `kept ${b}${unit}`}</span>;
  if (b === null || b === undefined || String(b) === String(a)) return <span>{`${a}${unit}`}</span>;
  return (
    <span className={wrap ? undefined : "whitespace-nowrap"}>
      <span className="text-muted-foreground line-through decoration-muted-foreground/40">{`${b}${unit}`}</span>
      <span className="px-1 text-muted-foreground">→</span>
      <b className="font-semibold">{`${a}${unit}`}</b>
    </span>
  );
}

export function OperationLog() {
  const log = useStore((s) => s.log);
  const last = log[0];
  const summary = last ? (
    <>
      last: {last.title}
      {last.before && last.after && last.before.plan !== last.after.plan ? `, plan ${last.before.plan} → ${last.after.plan}` : ""}
    </>
  ) : (
    "nothing yet"
  );
  return (
    <Details title="Operation log" summary={summary} id="operation-log">
      <div className="mb-3 flex items-center gap-3">
        <History className="size-4 text-muted-foreground" />
        <p className="flex-1 text-sm text-muted-foreground">
          Every input change, collected mark and recalculation, newest first, with the result before and after. Kept in this browser.
        </p>
        {log.length > 0 && (
          <Button variant="ghost" size="sm" onClick={clearLog}>
            Clear log
          </Button>
        )}
      </div>
      {log.length ? (
        <div className="max-h-[420px] overflow-auto rounded-md border">
          {/* Three columns so the change text has room: what happened, and the result before → after. */}
          <table className="w-full table-fixed border-collapse text-sm">
            <colgroup>
              <col className="w-[78px]" />
              <col />
              <col className="w-[44%]" />
            </colgroup>
            <thead className="sticky top-0 z-[1] bg-secondary text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">When</th>
                <th className="px-3 py-2 font-medium">Change</th>
                <th className="px-3 py-2 font-medium">Result: plan, urgent sites, weight, trip time</th>
              </tr>
            </thead>
            <tbody>
              {log.map((e, i) => (
                <tr key={`${e.at}-${i}`} className="border-t align-top">
                  <td className="px-3 py-2.5 whitespace-nowrap text-muted-foreground tabular-nums">{clock(e.at)}</td>
                  <td className="px-3 py-2.5">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{TAB_NAMES[e.tab] ?? e.tab}</span>
                      <span className={cn("rounded px-1.5 py-0.5 font-medium whitespace-nowrap text-foreground", KIND[e.kind]?.[1])}>{KIND[e.kind]?.[0] ?? e.kind}</span>
                    </div>
                    <div className="break-words">{e.title}</div>
                    {e.details.length > 0 && (
                      <ul className="mt-1 list-disc pl-4 text-xs text-muted-foreground">
                        {e.details.map((d) => (
                          <li key={d}>{d}</li>
                        ))}
                      </ul>
                    )}
                    {e.note && <div className="mt-1 text-xs text-warn">{e.note}</div>}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="break-words">
                      <Delta before={e.before} after={e.after} k="plan" wrap />
                    </div>
                    {e.after && (
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs tabular-nums">
                        <span>
                          <Delta before={e.before} after={e.after} k="urgent" /> urgent
                        </span>
                        <Delta before={e.before} after={e.after} k="weight" unit=" kg" />
                        <Delta before={e.before} after={e.after} k="time" unit=" min" />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          Nothing yet. Change a limit or a site and the change appears here with the result before and after.
        </p>
      )}
    </Details>
  );
}

/** The input a result was calculated from, as plain chips. */
export function CalculatedFrom({ at, children }: { at: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-muted-foreground">Calculated from</span>
      {children}
      <span className="ml-auto text-muted-foreground tabular-nums" title="Time of this calculation">
        {clock(at)}
      </span>
    </div>
  );
}

export function Formula({ label, terms, total, unit, limit }: { label: string; terms: number[]; total: number; unit: string; limit: number }) {
  const over = total - limit;
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
      <span className="w-24 shrink-0 text-muted-foreground">{label}</span>
      <span className="tabular-nums">
        {terms.length ? `${terms.map(fmt).join(" + ")} = ` : ""}
        <b className="font-semibold">
          {fmt(total)} {unit}
        </b>
      </span>
      <span className={cn("text-xs", over > 0 ? "font-medium text-urgent" : "text-muted-foreground")}>
        {over > 0 ? `${fmt(over)} ${unit} over the ${fmt(limit)} ${unit} limit` : `limit ${fmt(limit)} ${unit}, ${fmt(limit - total)} ${unit} left`}
      </span>
    </div>
  );
}
