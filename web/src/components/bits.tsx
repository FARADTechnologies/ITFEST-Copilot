// Domain building blocks shared by every page: site tokens, segmented meters, KPI tiles,
// the "Why?" popover, collapsible details and banners.
import { ChevronDown, CircleHelp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Popover } from "radix-ui";
import { useState, type ReactNode } from "react";
import { useT } from "@/i18n";
import { fmt } from "@/lib/model";
import { unpinWhy, usePresenter } from "@/lib/presenter";
import { setHover, useStore } from "@/lib/store";
import type { Excess } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Num } from "./ui";

export type TokenKind = "v1" | "v2" | "done" | "wait";

const TOKEN: Record<TokenKind, string> = {
  v1: "bg-v1 text-white",
  v2: "bg-v2 text-white",
  done: "bg-done text-bg",
  wait: "bg-surface-2 text-ink-2 shadow-[inset_0_0_0_1px_var(--line-2)]",
};

/** A site's letter: colour = who serves it, red ring = urgent. Pointing at it highlights it everywhere. */
export function SiteToken({ id, kind, urgent = false, size = "md", className }: { id: string; kind: TokenKind; urgent?: boolean; size?: "sm" | "md" | "lg"; className?: string }) {
  const hover = useStore((s) => s.hover);
  const on = hover === id;
  const dims = size === "sm" ? "size-5 text-[10.5px]" : size === "lg" ? "size-9 text-[15px]" : "size-7 text-[12.5px]";
  return (
    <span
      onMouseEnter={() => setHover(id)}
      onMouseLeave={() => setHover(null)}
      className={cn(
        "num relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold transition-transform duration-150",
        dims,
        TOKEN[kind],
        urgent && "ring-[1.5px] ring-urgent ring-offset-[1.5px] ring-offset-surface",
        on && "scale-110",
        className,
      )}
    >
      {id}
    </span>
  );
}

export interface Segment {
  id: string;
  value: number;
  kind: TokenKind;
}

/** Usage against a limit, one segment per site; a ghost shows a site that would be added. */
export function Meter({ limit, segments, ghost, thin = false, labels = false, className }: { limit: number; segments: Segment[]; ghost?: { id: string; value: number } | null; thin?: boolean; labels?: boolean; className?: string }) {
  const used = segments.reduce((a, s) => a + s.value, 0);
  const scale = Math.max(limit, used + (ghost?.value ?? 0), 1e-9);
  const pct = (v: number) => `${(v / scale) * 100}%`;
  const hover = useStore((s) => s.hover);
  const over = used > limit;
  return (
    <div className={cn("relative w-full overflow-hidden bg-surface-3/70", labels ? "h-6 rounded-md" : "rounded-full", !labels && (thin ? "h-1.5" : "h-3"), className)}>
      <div className="absolute inset-0 flex gap-[2px]">
        {segments.map((s) => (
          <motion.div
            key={s.id}
            layout
            initial={{ width: 0 }}
            animate={{ width: pct(s.value) }}
            transition={{ type: "spring", stiffness: 170, damping: 26 }}
            className={cn(
              "h-full transition-opacity",
              labels ? "@container flex min-w-0 items-center justify-center overflow-hidden first:rounded-l-md" : "first:rounded-l-full",
              s.kind === "v1" && "bg-v1",
              s.kind === "v2" && "bg-v2",
              s.kind === "done" && "bg-done",
              s.kind === "wait" && "bg-wait",
              hover && hover !== s.id && "opacity-55",
            )}
            onMouseEnter={() => setHover(s.id)}
            onMouseLeave={() => setHover(null)}
            title={labels ? `${s.id} ${fmt(s.value)}` : undefined}
          >
            {/* the ID once there is room for it, the value too when that fits (container queries) */}
            {labels && (
              <span className={cn("num hidden truncate px-1 text-[10.5px] font-semibold @min-[18px]:inline", s.kind === "wait" ? "text-ink-2" : s.kind === "done" ? "text-bg" : "text-white/95 dark:text-bg")}>
                {s.id}
                <span className="hidden @min-[40px]:inline"> {fmt(s.value)}</span>
              </span>
            )}
          </motion.div>
        ))}
        <AnimatePresence>
          {ghost && (
            <motion.div
              key="ghost"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: pct(ghost.value), opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              className={cn(
                "h-full rounded-r-full bg-[repeating-linear-gradient(135deg,var(--urgent)_0_4px,transparent_4px_8px)] shadow-[inset_0_0_0_1px_var(--urgent)]",
                used + ghost.value <= limit && "bg-[repeating-linear-gradient(135deg,var(--v1)_0_4px,transparent_4px_8px)] shadow-[inset_0_0_0_1px_var(--v1)]",
              )}
            />
          )}
        </AnimatePresence>
      </div>
      {(over || ghost) && <div className="absolute inset-y-0 w-[2px] bg-ink" style={{ left: pct(limit) }} />}
    </div>
  );
}

/** One headline number with its limit and meter. */
export function Kpi({ label, value, unit, of, over = false, children, tour }: {
  label: string;
  value: number;
  unit?: string;
  of?: string;
  over?: boolean;
  children?: ReactNode;
  tour?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-md bg-surface-2/70 px-3.5 pt-3 pb-3.5 dark:bg-surface-2" data-tour={tour}>
      <div className="truncate text-[12px] font-medium text-muted">{label}</div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <Num value={value} className={cn("text-[28px] leading-none font-semibold tracking-tight", over && "text-urgent")} />
        {unit && <span className="text-sm font-medium text-muted">{unit}</span>}
        {of && <span className="num text-[12.5px] text-faint">{of}</span>}
      </div>
      {children && <div className="mt-auto pt-3">{children}</div>}
    </div>
  );
}

/** The "Why?" button and its popover with the planner's own explanation lines. */
export function WhyButton({ id, title, lines, extra }: { id: string; title: string; lines: string[]; extra?: ReactNode }) {
  const t = useT();
  const pinned = usePresenter((p) => p.why === id);
  const [open, setOpen] = useState(false);
  const lang = document.documentElement.lang;
  return (
    <Popover.Root
      open={open || pinned}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o && pinned) unpinWhy();
      }}
    >
      <Popover.Trigger asChild>
        <button className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-medium text-ink-2 shadow-[inset_0_0_0_1px_var(--line-2)] transition-colors hover:bg-surface-2 hover:text-ink data-[state=open]:bg-ink data-[state=open]:text-bg">
          <CircleHelp className="size-3.5" />
          {t("why.btn")}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          data-tour="why-popover"
          className="z-[70] w-[min(400px,calc(100vw-24px))] origin-[var(--radix-popover-content-transform-origin)] rounded-lg bg-surface p-4 shadow-float data-[state=open]:animate-[pop-in_160ms_cubic-bezier(0.2,0.9,0.3,1.2)]"
        >
          <div className="mb-3 text-[15px] font-semibold">{title}</div>
          {extra}
          <div className="eyebrow mb-1.5">{t("why.api")}</div>
          <ol className="space-y-2">
            {lines.map((l, i) => (
              <li key={i} className="flex gap-2.5 text-[13px] leading-relaxed text-ink-2">
                <span className="num mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[10.5px] text-muted">{i + 1}</span>
                <span>{l}</span>
              </li>
            ))}
          </ol>
          {!lang.startsWith("en") && <p className="mt-3 text-[11.5px] text-faint">{t("why.apiNote")}</p>}
          <Popover.Arrow className="fill-surface" width={14} height={7} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Collapsible section; presenter mode can force it open by id. */
export function Details({ id, title, summary, children, defaultOpen = false, className }: { id: string; title: string; summary?: ReactNode; children: ReactNode; defaultOpen?: boolean; className?: string }) {
  const forced = usePresenter((p) => p.expand === id);
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = open || forced;
  return (
    <section id={id} className={cn("card overflow-hidden", className)}>
      <button onClick={() => setOpen(!isOpen)} aria-expanded={isOpen} className="flex w-full items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-surface-2/60">
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-semibold">{title}</div>
          {summary && <div className="mt-0.5 truncate text-[12.5px] text-muted">{summary}</div>}
        </div>
        <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform duration-200", isOpen && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <div className="border-t px-5 pt-4 pb-5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export function Banner({ tone, icon, children, className }: { tone: "error" | "warn" | "ok" | "info"; icon?: ReactNode; children: ReactNode; className?: string }) {
  const tones = {
    error: "bg-urgent-soft text-ink shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--urgent)_30%,transparent)]",
    warn: "bg-warn-soft text-ink shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--warn)_30%,transparent)]",
    ok: "bg-v1-soft text-ink shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--v1)_30%,transparent)]",
    info: "bg-surface-2 text-ink",
  };
  return (
    <div className={cn("flex gap-2.5 rounded-md px-3.5 py-3 text-[13px] leading-relaxed", tones[tone], className)}>
      {icon && <span className="mt-0.5 shrink-0 [&_svg]:size-4">{icon}</span>}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** "30 + 20 = 50 kg ≤ 50 kg" with the total in bold and red when over the limit. */
export function Formula({ label, terms, total, unit, limit }: { label: string; terms: number[]; total: number; unit: string; limit: number }) {
  const over = total > limit;
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
      <span className="w-28 shrink-0 text-muted">{label}</span>
      <span className="num text-ink-2">
        {terms.length ? terms.map(fmt).join(" + ") : "0"} = <b className={cn("font-semibold text-ink", over && "text-urgent")}>{fmt(total)} {unit}</b>{" "}
        <span className="text-faint">{over ? ">" : "≤"} {fmt(limit)} {unit}</span>
      </span>
    </div>
  );
}

/** Fill gauge for the containers table: red from 85 %. */
export function FillBar({ value }: { value: number }) {
  const v = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  const urgent = v >= 85;
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-surface-3">
      <motion.div
        className={cn("h-full rounded-full", urgent ? "bg-urgent" : "bg-faint")}
        initial={false}
        animate={{ width: `${v}%` }}
        transition={{ type: "spring", stiffness: 160, damping: 24 }}
      />
    </div>
  );
}

/** How far a waiting site misses a limit: the limit as a track, what the plan + site would need
 *  filled up to it, the excess hatched in red, "+25 kg" beside it. One gauge per blocking limit. */
/** How far a waiting site is over each limit: the part that fits, then the excess hatched. */
export function LimitGap({ ex, className }: { ex: Excess[]; className?: string }) {
  const t = useT();
  if (!ex.length) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1", className)}>
      {ex.map((e) => {
        const u = t(e.limit === "weight" ? "u.kg" : "u.min");
        const scale = Math.max(e.needed, e.allowed, 1e-9);
        const fit = (Math.min(e.needed, e.allowed) / scale) * 100;
        const over = (Math.max(e.needed - e.allowed, 0) / scale) * 100;
        return (
          <div key={e.limit} className="flex items-center gap-1.5" title={t("gap.title", { need: fmt(e.needed), allowed: fmt(e.allowed), u, over: fmt(e.excess) })}>
            <span className="text-[10.5px] font-medium text-faint">{t(e.limit === "weight" ? "lim.weight" : "lim.time")}</span>
            <span className="relative flex h-1.5 w-14 overflow-hidden rounded-full bg-surface-3">
              <span className="h-full bg-ink-2/45" style={{ width: `${fit}%` }} />
              <span className="h-full bg-[repeating-linear-gradient(135deg,var(--urgent)_0_3px,transparent_3px_5px)]" style={{ width: `${over}%` }} />
            </span>
            <span className="num text-[11px] font-semibold text-ink-2">+{fmt(e.excess)} {u}</span>
          </div>
        );
      })}
    </div>
  );
}
