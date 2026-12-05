// The inputs rail: scenario, expected-result card, limits / vehicles, containers table,
// collected sites and validation messages. Values stay text so the API names bad fields.
import { AlertTriangle, Check, CheckCircle2, ChevronDown, CircleDashed, Plus, RotateCcw, Undo2, WifiOff, X, XCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Select } from "radix-ui";
import { useRef } from "react";
import { tk, tx, useT } from "@/i18n";
import { errorsFor, hhmm, humanField, isUrgentText, toValue, type NamingContext } from "@/lib/model";
import type { CheckResult, StepAction } from "@/lib/scenarios";
import { addSite, editSite, removeSite, setHover, undoCollect, useStore } from "@/lib/store";
import type { CalcTab, FieldErr, SiteRow } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Banner, FillBar, type TokenKind } from "./bits";
import { Button, SectionTitle } from "./ui";

// ---------------------------------------------------------------- scenario

export interface ScenarioOption {
  id: string;
  group: string;
  label: string;
}

export function ScenarioPicker({ value, options, onChange, prefix }: { value: string; options: ScenarioOption[]; onChange: (id: string) => void; prefix: "s" | "f" | "c" }) {
  const t = useT();
  const groups = [...new Set(options.map((o) => o.group))];
  const label = (o: ScenarioOption) => tk(`sc.${prefix}.${o.id}`, o.label);
  const current = options.find((o) => o.id === value);
  return (
    <Select.Root value={value} onValueChange={onChange}>
      <Select.Trigger
        aria-label={t("in.scenario")}
        className="group flex h-11 w-full items-center gap-2 rounded-md bg-surface px-3 text-left text-[14px] font-medium shadow-[inset_0_0_0_1px_var(--line-2)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--faint)] data-[state=open]:shadow-[inset_0_0_0_1px_var(--v1),0_0_0_3px_var(--v1-soft)]"
      >
        <span className="min-w-0 flex-1 truncate">{current ? label(current) : ""}</span>
        <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-data-[state=open]:rotate-180" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Content position="popper" sideOffset={6} className="z-[70] max-h-[min(420px,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] min-w-72 overflow-hidden rounded-lg bg-surface p-1.5 shadow-float data-[state=open]:animate-[pop-in_150ms_cubic-bezier(0.2,0.9,0.3,1.2)]">
          <Select.Viewport>
            {groups.map((g) => (
              <Select.Group key={g}>
                <Select.Label className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-faint uppercase">{tk(`grp.${g}`, g)}</Select.Label>
                {options
                  .filter((o) => o.group === g)
                  .map((o) => (
                    <Select.Item
                      key={o.id}
                      value={o.id}
                      className="relative flex cursor-pointer items-center rounded-sm py-2 pr-8 pl-2.5 text-[13.5px] outline-none select-none data-[highlighted]:bg-surface-2 data-[state=checked]:font-semibold"
                    >
                      <Select.ItemText>{label(o)}</Select.ItemText>
                      <Select.ItemIndicator className="absolute right-2.5">
                        <Check className="size-4 text-v1" />
                      </Select.ItemIndicator>
                    </Select.Item>
                  ))}
              </Select.Group>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function stepLabel(a: StepAction, t: ReturnType<typeof useT>) {
  if (a.type === "collect") return t("step.collect", { id: a.id });
  if (a.type === "limit") return t(a.key === "time_limit_min" ? "step.time" : "step.weight", { v: a.value });
  return t("step.breakdown");
}

/** Scenario note, optional steps, and whether the result matches the case guide. */
export function ExpectCard<V>({ note, steps, check, view, fresh, onReload }: {
  note: string;
  steps?: { label: string; done: boolean; run: () => void }[];
  check: CheckResult<V>;
  view: V | null;
  fresh: boolean;
  onReload: () => void;
}) {
  const t = useT();
  const c = check.check;
  const pass = c && view && fresh ? c.pass(view) : null;
  return (
    <div className="space-y-3">
      <p className="text-[13px] leading-relaxed text-muted">{note}</p>
      {steps && steps.length > 0 && (
        <div>
          <div className="eyebrow mb-1.5">{t("in.steps")}</div>
          <ol className="space-y-1">
            {steps.map((s, i) => {
              const next = !s.done && steps.slice(0, i).every((x) => x.done);
              return (
                <li key={i}>
                  <button
                    onClick={s.run}
                    disabled={s.done}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-[13px] transition-colors",
                      s.done ? "text-muted" : "hover:bg-surface-2",
                      next && "bg-surface-2 font-medium text-ink",
                    )}
                  >
                    <span className={cn("num inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold", s.done ? "bg-v1 text-white" : "bg-surface-3 text-ink-2")}>
                      {s.done ? <Check className="size-3" strokeWidth={3} /> : i + 1}
                    </span>
                    <span className={cn(s.done && "line-through decoration-line-2")}>{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={`${c?.text ?? check.why}-${pass}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
          {c ? (
            <div
              className={cn(
                "rounded-md px-3 py-2.5",
                pass === true && "bg-v1-soft",
                pass === false && "bg-urgent-soft",
                pass === null && "bg-surface-2",
              )}
            >
              <div className={cn("flex items-center gap-1.5 text-[12.5px] font-semibold", pass === true && "text-v1-strong", pass === false && "text-urgent", pass === null && "text-muted")}>
                {pass === true ? <CheckCircle2 className="size-4" /> : pass === false ? <XCircle className="size-4" /> : <CircleDashed className="size-4 animate-spin [animation-duration:3s]" />}
                {pass === true ? t("exp.matches") : pass === false ? t("exp.mismatch") : t("exp.waiting")}
              </div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">
                <span className="text-muted">{(c as { source?: string }).source === "Built to show" ? t("exp.built") : t("exp.expects")}: </span>
                {tx(c.text)}
              </p>
            </div>
          ) : check.why ? (
            <div className="flex items-start gap-2 rounded-md bg-surface-2 px-3 py-2.5 text-[12.5px] text-muted">
              <span className="min-w-0 flex-1">{check.why.startsWith("Sites differ") ? t("exp.differs") : t("exp.changed")}</span>
              <button onClick={onReload} className="inline-flex shrink-0 items-center gap-1 font-medium text-ink hover:underline">
                <RotateCcw className="size-3.5" /> {t("in.reload")}
              </button>
            </div>
          ) : null}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------- numbers

export function NumberField({ label, unit, path, value, errors, onChange, accent, big = false }: {
  label: string;
  unit: string;
  path: string;
  value: string;
  errors: FieldErr[];
  onChange: (v: string) => void;
  accent?: "v1" | "v2";
  big?: boolean;
}) {
  const mine = errorsFor(errors, path);
  return (
    <label className="block min-w-0">
      <span className="mb-1 flex items-center gap-1.5 truncate text-[12px] font-medium text-muted">
        {accent && <span className={cn("size-1.5 rounded-full", accent === "v1" ? "bg-v1" : "bg-v2")} />}
        {label}
      </span>
      <span className="relative block">
        <input
          data-path={path}
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={mine.length > 0}
          title={mine[0]?.message}
          className={cn("field num pr-11", big ? "h-11 text-[17px] font-semibold" : "font-medium")}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[12px] text-faint">{unit}</span>
      </span>
    </label>
  );
}

// ---------------------------------------------------------------- containers

const tokenBg: Record<TokenKind, string> = {
  v1: "bg-v1 text-white",
  v2: "bg-v2 text-white",
  done: "bg-done text-bg",
  wait: "bg-surface-2 text-ink shadow-[inset_0_0_0_1px_var(--line-2)]",
};

// ID · name and material · fill · kg · min · remove: one line per site
const ROW = "grid grid-cols-[28px_minmax(0,1fr)_42px_38px_38px_20px] items-center gap-x-1";

export function SitesTable({ tab, rows, errors, stateOf }: { tab: CalcTab; rows: SiteRow[]; errors: FieldErr[]; stateOf: (id: string) => TokenKind | null }) {
  const t = useT();
  const hover = useStore((s) => s.hover);
  const listRef = useRef<HTMLUListElement>(null);
  const inv = (i: number, f: string) => errorsFor(errors, `sites[${i}].${f}`);
  const cell = (i: number, f: string) => ({ "aria-invalid": inv(i, f).length > 0, title: inv(i, f)[0]?.message, "data-path": `sites[${i}].${f}` });
  return (
    <div>
      {rows.length > 0 && (
        <div className={cn(ROW, "mb-1 px-2 text-[10.5px] font-medium whitespace-nowrap text-faint")}>
          <span />
          <span className="pl-1">{t("in.name")}</span>
          <span className="text-right">{t("in.col.fill")}</span>
          <span className="text-right" title={t("kpi.load")}>
            {t("u.kg")}
          </span>
          <span className="text-right" title={t("det.trip")}>
            {t("u.min")}
          </span>
          <span />
        </div>
      )}
      <ul ref={listRef} className="divide-y divide-line rounded-md shadow-[inset_0_0_0_1px_var(--line)]">
        <AnimatePresence initial={false}>
          {rows.map((r, i) => {
            const kind = stateOf(r.id.trim()) ?? "wait";
            const urgent = isUrgentText(r.fill_pct);
            const fill = toValue(r.fill_pct);
            return (
              <motion.li
                key={r.k}
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
                onMouseEnter={() => setHover(r.id.trim())}
                onMouseLeave={() => setHover(null)}
                className={cn(ROW, "group overflow-hidden px-2 py-1.5 transition-colors first:rounded-t-md last:rounded-b-md", hover === r.id.trim() && "bg-surface-2/60")}
              >
                <input
                  value={r.id}
                  onChange={(e) => editSite(tab, r.k, "id", e.target.value.toUpperCase())}
                  maxLength={4}
                  aria-label="ID"
                  {...cell(i, "id")}
                  className={cn(
                    "num size-7 shrink-0 rounded-full text-center text-[12px] font-semibold transition-colors outline-none focus:ring-2 focus:ring-v1 focus:ring-offset-1 focus:ring-offset-surface aria-[invalid=true]:bg-urgent aria-[invalid=true]:text-white",
                    tokenBg[kind],
                    urgent && "ring-[1.5px] ring-urgent ring-offset-[1.5px] ring-offset-surface",
                  )}
                />
                <div className="min-w-0">
                  <input
                    value={r.name}
                    onChange={(e) => editSite(tab, r.k, "name", e.target.value)}
                    placeholder={t("in.name")}
                    aria-label={t("in.name")}
                    {...cell(i, "name")}
                    className="field-bare h-6 !px-1 text-[13px] font-medium"
                  />
                  <input
                    value={r.material}
                    onChange={(e) => editSite(tab, r.k, "material", e.target.value)}
                    placeholder={t("in.material")}
                    aria-label={t("in.material")}
                    {...cell(i, "material")}
                    className="field-bare h-5 !px-1 text-[11.5px] text-muted"
                  />
                </div>
                <div className="relative min-w-0">
                  <NumCell label={t("in.col.fill")} value={r.fill_pct} strong={urgent} onChange={(v) => editSite(tab, r.k, "fill_pct", v)} attrs={cell(i, "fill_pct")} />
                  <span className="absolute inset-x-0.5 -bottom-1.5 block">
                    <FillBar value={typeof fill === "number" ? fill : 0} />
                  </span>
                </div>
                <NumCell label={t("kpi.load")} value={r.load_kg} onChange={(v) => editSite(tab, r.k, "load_kg", v)} attrs={cell(i, "load_kg")} />
                <NumCell label={t("det.trip")} value={r.round_trip_min} onChange={(v) => editSite(tab, r.k, "round_trip_min", v)} attrs={cell(i, "round_trip_min")} />
                <button
                  onClick={() => removeSite(tab, r.k)}
                  aria-label={t("in.remove", { id: r.id })}
                  className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-faint opacity-0 transition hover:bg-urgent-soft hover:text-urgent focus:opacity-100 group-hover:opacity-100 max-lg:opacity-100"
                >
                  <X className="size-3" />
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      <div className="mt-2 flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const k = addSite(tab);
            requestAnimationFrame(() => (listRef.current?.querySelector(`li:last-child input:nth-of-type(2)`) as HTMLInputElement | null)?.focus());
            void k;
          }}
        >
          <Plus /> {t("in.addSite")}
        </Button>
        <span className="flex items-center gap-1.5 text-[11.5px] text-faint">
          <span className="size-2 rounded-full ring-[1.5px] ring-urgent ring-offset-[1.5px] ring-offset-surface" /> {t("in.urgentHint")}
        </span>
      </div>
    </div>
  );
}

/** One number of a site row; units are in the column header. */
function NumCell({ label, value, onChange, strong, attrs }: { label: string; value: string; onChange: (v: string) => void; strong?: boolean; attrs: Record<string, unknown> }) {
  return (
    <input
      inputMode="decimal"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      {...attrs}
      className={cn("field-bare num h-7 bg-surface-2/70 px-1.5 text-right text-[12.5px] font-medium dark:bg-surface-2", strong && "font-semibold")}
    />
  );
}

export function CollectedList({ tab, rows }: { tab: "single" | "fleet"; rows: SiteRow[] }) {
  const t = useT();
  if (!rows.length) return null;
  return (
    <div>
      <SectionTitle>{t("in.collected")}</SectionTitle>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <motion.li layout key={r.k} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-2.5 rounded-md bg-surface-2/70 px-2 py-1.5 text-[13px] dark:bg-surface-2">
            <span className={cn("num inline-flex size-7 items-center justify-center rounded-full text-[12px] font-semibold", tokenBg.done, isUrgentText(r.fill_pct) && "ring-2 ring-urgent ring-offset-2 ring-offset-surface-2")}>{r.id}</span>
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium">{r.name || r.id}</span>
              {r.vehicle && <span className="text-muted"> · {t("in.collectedBy", { v: r.vehicle })}</span>}
            </span>
            <span className="num text-[12px] text-muted">
              {r.load_kg} {t("u.kg")} · {r.round_trip_min} {t("u.min")}
            </span>
            <Button variant="ghost" size="icon-sm" onClick={() => undoCollect(tab, r.k)} aria-label={t("in.undo")} title={t("in.undo")}>
              <Undo2 />
            </Button>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

function focusField(field: string) {
  const el = document.querySelector<HTMLInputElement>(`[data-path="${field}"]`);
  if (el) {
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.focus({ preventScroll: true });
  }
}

export function ErrorList({ errors, ctx }: { errors: FieldErr[]; ctx: NamingContext }) {
  const t = useT();
  if (!errors.length) return null;
  return (
    <Banner tone="error" icon={<AlertTriangle className="text-urgent" />}>
      <div className="font-semibold">{t("err.title")}</div>
      <ul className="mt-1 space-y-1">
        {errors.map((e, i) => (
          <li key={i}>
            <button onClick={() => focusField(e.field)} className="text-left hover:underline">
              <b className="font-medium">{humanField(ctx, e.field)}</b>
              <span className="text-ink-2"> — {e.message}</span>
            </button>
          </li>
        ))}
      </ul>
    </Banner>
  );
}

/** Shown above the results while they are the last valid ones (invalid input or offline). */
export function StaleNotice({ tab }: { tab: CalcTab }) {
  const t = useT();
  const rt = useStore((s) => s.rt[tab]);
  if (!rt.offline && !rt.errors.length) return null;
  return (
    <Banner tone={rt.offline ? "warn" : "error"} icon={rt.offline ? <WifiOff className="text-warn" /> : <AlertTriangle className="text-urgent" />}>
      {rt.offline ? t("err.offline") : t("err.title")}
      {rt.last && <span className="text-muted"> · {t("err.keep", { time: hhmm(rt.last.at) })}</span>}
    </Banner>
  );
}
