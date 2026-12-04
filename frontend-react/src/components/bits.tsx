// Small shared pieces: site chips, panels, numbers, bars, banners.
import NumberFlow from "@number-flow/react";
import { AlertTriangle, Ban, CircleAlert, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { fmt } from "@/lib/model";
import { setHover, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export type ChipKind = "run" | "v2" | "done" | "wait" | "miss" | "plain";

/** A site's ID as a round token, the same vocabulary as the map's nodes. */
export function SiteChip({ id, kind = "plain", urgent = false, size = "md", className }: {
  id: string;
  kind?: ChipKind;
  urgent?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const hover = useStore((s) => s.hover);
  const lit = hover === id;
  return (
    <span
      onMouseEnter={() => setHover(id)}
      onMouseLeave={() => setHover(null)}
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full font-semibold leading-none transition-shadow",
        size === "sm" ? "size-5 text-[11px]" : "size-6 text-xs",
        kind === "run" && "bg-run text-white",
        kind === "v2" && "bg-v2 text-white",
        kind === "done" && "bg-done text-white",
        kind === "wait" && "bg-secondary text-foreground",
        kind === "miss" && "bg-urgent-soft text-urgent",
        kind === "plain" && "border border-input bg-card text-foreground",
        urgent && kind !== "miss" && "ring-2 ring-urgent ring-offset-1 ring-offset-card",
        lit && "outline-2 outline-offset-2 outline-foreground/60",
        className,
      )}
      aria-label={`Site ${id}${urgent ? " (urgent)" : ""}`}
    >
      {id}
    </span>
  );
}

export function Panel({ title, meta, actions, children, className, bodyClass, tour }: {
  title?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  tour?: string; // target name for presenter mode
}) {
  return (
    <section className={cn("rounded-lg border bg-card", className)} data-tour={tour}>
      {(title || actions) && (
        <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 pt-4">
          {title && <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>}
          {meta && <span className="text-xs text-muted-foreground">{meta}</span>}
          {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn("px-5 pt-3 pb-5", bodyClass)}>{children}</div>
    </section>
  );
}

/** Animated number (NumberFlow respects prefers-reduced-motion). */
export function Num({ value, className }: { value: number; className?: string }) {
  return <NumberFlow value={Number(value) || 0} className={cn("tabular-nums", className)} format={{ maximumFractionDigits: 2 }} />;
}

export interface Segment {
  id: string;
  value: number;
  kind: "done" | "run" | "v2";
}

/** One segment per site, the limit as a tick, overflow hatched red, optional "what if" ghost. */
export function LoadBar({ limit, segments, ghost, unit, thin = false, labels = true }: {
  limit: number;
  segments: Segment[];
  ghost?: { id: string; value: number } | null;
  unit: string;
  thin?: boolean;
  labels?: boolean;
}) {
  const used = segments.reduce((a, s) => a + s.value, 0);
  const total = used + (ghost ? ghost.value : 0);
  const scale = Math.max(limit, total) || 1;
  const pct = (v: number) => `${(v / scale) * 100}%`;
  let x = 0;
  return (
    <div className="relative">
      <div className={cn("relative overflow-hidden rounded-[4px] bg-secondary", thin ? "h-1.5" : "h-6")}>
        {segments.map((s) => {
          const left = x;
          x += s.value;
          return (
            <div
              key={s.id}
              title={`${s.id}: ${fmt(s.value)} ${unit}${s.kind === "done" ? " (collected)" : ""}`}
              className={cn(
                "absolute inset-y-0 grid place-items-center border-r border-card text-[11px] font-semibold text-white transition-[left,width] duration-500",
                s.kind === "done" ? "bg-done" : s.kind === "v2" ? "bg-v2" : "bg-run",
              )}
              style={{ left: pct(left), width: pct(s.value) }}
              onMouseEnter={() => setHover(s.id)}
              onMouseLeave={() => setHover(null)}
            >
              {!thin && labels ? s.id : null}
            </div>
          );
        })}
        {ghost && (
          <div
            className="absolute inset-y-0 grid place-items-center border border-dashed border-foreground/40 bg-card/60 text-[11px] font-semibold text-foreground/70"
            style={{ left: pct(used), width: pct(ghost.value) }}
            title={`If ${ghost.id} were added: +${fmt(ghost.value)} ${unit}`}
          >
            {!thin ? ghost.id : null}
          </div>
        )}
        {total > limit && (
          <div
            className="absolute inset-y-0 bg-[repeating-linear-gradient(135deg,var(--urgent)_0_3px,transparent_3px_6px)] opacity-70"
            style={{ left: pct(limit), width: pct(total - limit) }}
          />
        )}
      </div>
      {limit < scale && (
        <div className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-foreground" style={{ left: pct(limit) }} aria-hidden />
      )}
    </div>
  );
}

export function Banner({ tone, icon, children }: { tone: "error" | "warn" | "info"; icon?: ReactNode; children: ReactNode }) {
  const Icon = tone === "error" ? Ban : tone === "warn" ? AlertTriangle : CircleAlert;
  return (
    <div
      role={tone === "info" ? "status" : "alert"}
      className={cn(
        "flex gap-3 rounded-lg border px-4 py-3 text-sm",
        tone === "error" && "border-urgent/30 bg-urgent-soft text-[#7f1d1d]",
        tone === "warn" && "border-warn/30 bg-warn-soft text-[#78350f]",
        tone === "info" && "border-border bg-secondary text-foreground",
      )}
    >
      <span className="mt-0.5 shrink-0">{icon ?? <Icon className="size-4" />}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function LockedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-foreground">
      <Lock className="size-3" />
      Collected
    </span>
  );
}

export function UrgentTag() {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-urgent">
      <CircleAlert className="size-3.5" />
      Urgent
    </span>
  );
}

/** Two short labelled numbers in a row, e.g. for "Calculated from". */
export function Chip({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "done" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs",
        tone === "done" ? "border-done/20 bg-secondary" : "bg-card",
      )}
    >
      {children}
    </span>
  );
}
