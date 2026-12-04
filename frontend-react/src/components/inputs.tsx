// Shift inputs shared by the tabs: scenario picker, limits, containers table, collected list,
// expected-result check, field errors and the "showing last valid result" banner.
import { Check, CircleAlert, CircleCheck, FlaskConical, Info, Lock, Plus, RotateCcw, Undo2, X } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { errorsFor, fmt, hhmm, humanField, isUrgentText, type NamingContext } from "@/lib/model";
import type { Check as CheckDef } from "@/lib/scenarios";
import { addSite, editSite, removeSite, setHover, undoCollect, useStore } from "@/lib/store";
import type { CalcTab, FieldErr, SiteRow } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Banner } from "./bits";

export function Section({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        {aside}
      </div>
      {children}
    </div>
  );
}

export interface ScenarioOption {
  id: string;
  group: string;
  label: string;
}

export function ScenarioSelect({ value, options, onChange, id }: {
  value: string;
  options: ScenarioOption[];
  onChange: (id: string) => void;
  id: string;
}) {
  const groups: { name: string; items: ScenarioOption[] }[] = [];
  for (const o of options) {
    let g = groups.find((x) => x.name === o.group);
    if (!g) groups.push((g = { name: o.group, items: [] }));
    g.items.push(o);
  }
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="h-9 w-full bg-card" aria-label="Scenario">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" className="max-w-[min(90vw,26rem)]">
        {groups.map((g) => (
          <SelectGroup key={g.name}>
            <SelectLabel>{g.name}</SelectLabel>
            {g.items.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A number with its unit inside the box; red with the API's message when invalid. */
export function NumberField({ label, unit, path, value, errors, onChange, big = false }: {
  label: string;
  unit: string;
  path: string;
  value: string;
  errors: FieldErr[];
  onChange: (v: string) => void;
  big?: boolean;
}) {
  const mine = errorsFor(errors, path);
  const bad = mine.length > 0;
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      <span
        className={cn(
          "flex items-center rounded-md border bg-card pr-2.5 transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25",
          bad && "border-urgent bg-urgent-soft focus-within:border-urgent focus-within:ring-urgent/20",
        )}
      >
        <input
          data-path={path}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={bad || undefined}
          aria-label={`${label} (${unit})`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            "w-full min-w-0 bg-transparent px-2.5 outline-none tabular-nums",
            big ? "h-10 text-lg font-semibold" : "h-9 text-sm",
          )}
        />
        <span className="text-xs text-muted-foreground">{unit}</span>
      </span>
      {bad && <span className="mt-1 block text-xs text-urgent">{mine[0].message}</span>}
    </label>
  );
}

const COLS: { key: keyof SiteRow; label: string; num?: boolean; cls: string }[] = [
  { key: "id", label: "ID", cls: "w-10" },
  { key: "name", label: "Site", cls: "" },
  { key: "fill_pct", label: "Fill %", num: true, cls: "w-[52px]" },
  { key: "load_kg", label: "kg", num: true, cls: "w-11" },
  { key: "round_trip_min", label: "min", num: true, cls: "w-11" },
];

const DETAIL_COLS: { key: keyof SiteRow; label: string; num?: boolean; cls: string }[] = [
  { key: "id", label: "ID", cls: "w-10" },
  { key: "name", label: "Site", cls: "" },
  { key: "material", label: "Material", cls: "w-[76px]" },
  { key: "fill_pct", label: "Fill %", num: true, cls: "w-[52px]" },
  { key: "load_kg", label: "kg", num: true, cls: "w-11" },
  { key: "round_trip_min", label: "min", num: true, cls: "w-11" },
];

/** Editable containers table. Every cell is an input; red cells carry the API's message. */
export function SitesEditor({ tab, rows, errors, stateOf }: {
  tab: CalcTab;
  rows: SiteRow[];
  errors: FieldErr[];
  stateOf?: (id: string) => "run" | "v2" | "done" | "wait" | null;
}) {
  const detailed = useStore((s) => s.detailed);
  const hover = useStore((s) => s.hover);
  const wrap = useRef<HTMLDivElement>(null);
  const cols = detailed ? DETAIL_COLS : COLS;
  const add = () => {
    const k = addSite(tab);
    requestAnimationFrame(() => wrap.current?.querySelector<HTMLInputElement>(`[data-k="${k}"] input[data-field="name"]`)?.focus());
  };
  return (
    <div ref={wrap}>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr className="border-b bg-secondary/60 text-left text-xs text-muted-foreground">
              {cols.map((c) => (
                <th key={c.key} className={cn("px-2 py-1.5 font-medium", c.cls, c.num && "text-right")}>
                  {c.label}
                </th>
              ))}
              <th className="w-7" aria-label="Remove" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const urgent = isUrgentText(r.fill_pct);
              const id = r.id.trim().toUpperCase();
              const st = stateOf?.(r.id.trim()) ?? null;
              return (
                <tr
                  key={r.k}
                  data-k={r.k}
                  onMouseEnter={() => setHover(r.id.trim() || null)}
                  onMouseLeave={() => setHover(null)}
                  className={cn(
                    "group border-b last:border-b-0 transition-colors",
                    hover && hover.toUpperCase() === id && "bg-run-soft/70",
                  )}
                >
                  {cols.map((c) => {
                    const path = `sites[${i}].${c.key}`;
                    const bad = errorsFor(errors, path).length > 0;
                    const msg = errorsFor(errors, path)[0]?.message;
                    return (
                      <td key={c.key} className={cn("p-0", bad && "bg-urgent-soft")}>
                        <div className="relative flex items-center">
                          {c.key === "id" && st && (
                            <span
                              aria-hidden
                              className={cn(
                                "absolute left-1 size-1.5 rounded-full",
                                st === "run" && "bg-run",
                                st === "v2" && "bg-v2",
                                st === "wait" && "bg-waiting",
                              )}
                            />
                          )}
                          <input
                            data-path={path}
                            data-field={c.key}
                            value={r[c.key] as string}
                            title={msg}
                            aria-invalid={bad || undefined}
                            aria-label={`${c.label}, row ${i + 1}`}
                            inputMode={c.num ? "decimal" : undefined}
                            autoComplete="off"
                            list={c.key === "material" ? "materials" : undefined}
                            onChange={(e) => editSite(tab, r.k, c.key, e.target.value)}
                            className={cn(
                              "h-8 w-full min-w-0 bg-transparent px-2 outline-none focus:bg-card focus:ring-2 focus:ring-ring/40 focus:ring-inset",
                              c.num && "text-right tabular-nums",
                              c.key === "id" && "pl-3.5 font-semibold",
                              c.key === "fill_pct" && urgent && "font-semibold text-urgent",
                              bad && "text-urgent",
                            )}
                          />
                        </div>
                      </td>
                    );
                  })}
                  <td className="p-0 text-center">
                    <button
                      type="button"
                      onClick={() => removeSite(tab, r.k)}
                      className="grid size-7 place-items-center rounded text-muted-foreground opacity-40 hover:bg-secondary hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100"
                      aria-label={`Remove site ${r.id}`}
                      title="Remove site"
                    >
                      <X className="size-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <datalist id="materials">
        <option value="Paper" />
        <option value="Plastic" />
        <option value="Glass" />
        <option value="Metal" />
        <option value="Mixed" />
      </datalist>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-urgent">Red fill</span> = urgent (85 % or more). Edit any cell; the plan updates as you type.
        </p>
        <Button variant="ghost" size="sm" onClick={add} className="shrink-0 text-primary hover:text-primary">
          <Plus /> Add site
        </Button>
      </div>
    </div>
  );
}

/** Collected sites: locked, their load and time stay in the run; Undo puts them back. */
export function CollectedList({ tab, rows, errors }: { tab: "single" | "fleet"; rows: SiteRow[]; errors: FieldErr[] }) {
  if (!rows.length) return null;
  const kg = rows.reduce((a, c) => a + (Number(c.load_kg) || 0), 0);
  const min = rows.reduce((a, c) => a + (Number(c.round_trip_min) || 0), 0);
  const root = tab === "fleet" ? "completed" : "serviced";
  return (
    <Section
      title="Collected"
      aside={<span className="text-xs text-muted-foreground">locked: {fmt(kg)} kg and {fmt(min)} min stay in the run</span>}
    >
      <ul className="divide-y rounded-md border">
        {rows.map((c, i) => {
          const bad = errorsFor(errors, `${root}[${i}]`).length > 0;
          return (
            <li key={c.k} className={cn("flex items-center gap-2 px-2.5 py-1.5 text-sm", bad && "bg-urgent-soft")}>
              <Lock className="size-3.5 text-muted-foreground" />
              {c.vehicle && <span className="rounded bg-secondary px-1.5 text-xs font-medium">{c.vehicle}</span>}
              <span className="font-semibold">{c.id}</span>
              <span className="truncate text-muted-foreground">{c.name || ""}</span>
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                {c.load_kg} kg, {c.round_trip_min} min
              </span>
              <Button variant="ghost" size="xs" onClick={() => undoCollect(tab, c.k)} title={`Put ${c.id} back into the sites table`}>
                <Undo2 /> Undo
              </Button>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

export interface StepView {
  label: string;
  done: boolean;
  run: () => void;
}

/** The scenario's note, its steps (J4, breakdown) and whether the result matches the guide. */
export function ExpectBox<V>({ note, steps, check, why, view, fresh, onReload }: {
  note: string;
  steps?: StepView[];
  check: CheckDef<V> | null;
  why: string;
  view: V | null;
  fresh: boolean;
  onReload?: () => void;
}) {
  const next = steps?.findIndex((s) => !s.done) ?? -1;
  let state: "pass" | "fail" | "idle" = "idle";
  if (check && view && fresh) state = check.pass(view) ? "pass" : "fail";
  const what = check?.source === "Built to show" ? "what the example is built to show" : "the case guide";
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{note}</p>
      {steps && steps.length > 0 && (
        <ol className="space-y-1">
          {steps.map((s, i) => (
            <li key={s.label} className="flex items-center gap-2 text-sm">
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full border text-[11px] font-semibold",
                  s.done && "border-run bg-run text-white",
                  i === next && "border-foreground",
                )}
              >
                {s.done ? <Check className="size-3" /> : i + 1}
              </span>
              <span className={cn("flex-1", s.done && "text-muted-foreground line-through decoration-muted-foreground/40")}>{s.label}</span>
              {i === next && (
                <Button size="xs" variant="outline" onClick={s.run}>
                  Apply
                </Button>
              )}
            </li>
          ))}
        </ol>
      )}
      {check ? (
        <div
          className={cn(
            "flex gap-2 rounded-md border px-3 py-2 text-sm",
            state === "pass" && "border-run/30 bg-run-soft",
            state === "fail" && "border-urgent/30 bg-urgent-soft",
          )}
        >
          {state === "pass" ? (
            <CircleCheck className="mt-0.5 size-4 shrink-0 text-run-strong" />
          ) : state === "fail" ? (
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-urgent" />
          ) : (
            <FlaskConical className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          )}
          <div>
            {state !== "idle" && (
              <b className={state === "pass" ? "text-run-strong" : "text-urgent"}>
                {state === "pass" ? `Matches ${what}. ` : `Differs from ${what}. `}
              </b>
              )}
            <span className="text-foreground/80">
              {check.source === "Built to show" ? "Built to show: " : "Expected: "}
              {check.text}
            </span>
          </div>
        </div>
      ) : why ? (
        <div className="flex gap-2 rounded-md border px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span className="flex-1">{why}</span>
          {onReload && (
            <Button size="xs" variant="outline" className="shrink-0 self-start" onClick={onReload}>
              <RotateCcw /> Reload
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}

function focusField(field: string) {
  let path = field;
  let el: HTMLInputElement | null = null;
  while (path && !el) {
    el =
      document.querySelector<HTMLInputElement>(`[data-path="${CSS.escape(path)}"]`) ??
      document.querySelector<HTMLInputElement>(`[data-path^="${CSS.escape(path)}."]`);
    const up = path.replace(/(\.\w+|\[\d+\])$/, "");
    path = up === path ? "" : up;
  }
  el?.focus();
  el?.select?.();
}

export function ErrorList({ errors, ctx }: { errors: FieldErr[]; ctx: NamingContext }) {
  if (!errors.length) return null;
  return (
    <div role="alert" className="rounded-md border border-urgent/30 bg-urgent-soft px-3 py-2 text-sm">
      <p className="mb-1 flex items-center gap-1.5 font-semibold text-[#7f1d1d]">
        <CircleAlert className="size-4" />
        Fix {errors.length === 1 ? "this field" : `these ${errors.length} fields`} to recalculate
      </p>
      <ul className="space-y-1">
        {errors.map((e) => (
          <li key={`${e.field}|${e.message}`} className="text-[#7f1d1d]">
            <button type="button" className="font-medium underline underline-offset-2" onClick={() => focusField(e.field)}>
              {humanField(ctx, e.field)}
            </button>{" "}
            <span className="text-[#7f1d1d]/80">{e.message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Above a result that no longer matches the inputs. */
export function StaleBanner({ tab, ctx }: { tab: CalcTab; ctx: NamingContext }) {
  const rt = useStore((s) => s.rt[tab]);
  if (rt.offline) {
    return (
      <Banner tone="error">
        <b>The planner is not reachable.</b> {rt.last ? `Showing the last valid result (${hhmm(rt.last.at)}). ` : ""}
        Start it with <code className="rounded bg-card px-1">python run.py</code>, then change any value.
      </Banner>
    );
  }
  if (!rt.errors.length || !rt.last) return null;
  const more = rt.errors.length > 1 ? ` and ${rt.errors.length - 1} more` : "";
  return (
    <Banner tone="warn">
      <b>
        Showing last valid result ({hhmm(rt.last.at)}) — fix: {humanField(ctx, rt.errors[0].field)}
        {more}
      </b>
      <div className="text-[13px]">{rt.errors[0].message}</div>
    </Banner>
  );
}
