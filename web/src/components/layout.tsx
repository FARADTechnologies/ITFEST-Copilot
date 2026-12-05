// Three-column page frame: inputs rail · decision & explanation · map slot.
// ≥1280 px: three columns, both side columns sticky with their own scroll.
// 1024–1279 px: rail + main, the map moves above the explanation in the main column.
// <1024 px: one column — answer first, then map, then inputs.
import type { ReactNode } from "react";
import { useT } from "@/i18n";
import { cn } from "@/lib/utils";

export function PlanningLayout({ rail, main, map }: { rail: ReactNode; main: ReactNode; map: ReactNode }) {
  const t = useT();
  return (
    <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_minmax(340px,400px)] 2xl:grid-cols-[360px_minmax(0,1fr)_440px]">
      <aside
        aria-label={t("in.inputs")}
        className="order-3 min-w-0 lg:order-1 lg:row-span-2 xl:row-span-1 lg:sticky lg:top-[76px] lg:max-h-[calc(100dvh-92px)] lg:self-start lg:overflow-y-auto scroll-thin lg:pr-1 lg:pb-4"
      >
        {rail}
      </aside>
      <div className="order-2 min-w-0 lg:order-2 lg:col-start-2 xl:order-3 xl:col-start-3 xl:sticky xl:top-[76px] xl:self-start">{map}</div>
      <main className="order-1 min-w-0 space-y-4 pb-28 lg:order-3 lg:pb-10 lg:col-start-2 xl:order-2 xl:row-start-1">{main}</main>
    </div>
  );
}

export function RailCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("card space-y-5 p-4", className)}>{children}</div>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="card flex min-h-64 flex-col items-center justify-center gap-3 p-10 text-center text-[14px] text-muted">
      <div className="shimmer h-2 w-40 rounded-full" />
      {children}
    </div>
  );
}
