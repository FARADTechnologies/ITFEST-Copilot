import { RotateCcw } from "lucide-react";
import { useEffect } from "react";
import { AssistantPanel, SettingsMenu } from "@/components/Assistant";
import { PresentButton, Presenter } from "@/components/Presenter";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { runChecks, useChecksSummary } from "@/lib/checks";
import { boot, resetAll, setDetailed, setTab, useStore } from "@/lib/store";
import type { TabId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ChecksView } from "@/views/ChecksView";
import { CompareView } from "@/views/CompareView";
import { FleetView } from "@/views/FleetView";
import { SingleView } from "@/views/SingleView";

const TABS: { id: TabId; label: string }[] = [
  { id: "single", label: "One vehicle" },
  { id: "fleet", label: "Two vehicles" },
  { id: "compare", label: "Compare" },
  { id: "checks", label: "Case checks" },
];

function Mark() {
  // The depot with three spokes: the app's own map, in miniature.
  return (
    <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
      <rect width="32" height="32" rx="8" fill="var(--run-strong)" />
      <path d="M16 16 8 9M16 16l9-3.5M16 16v9" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <circle cx="8" cy="9" r="2.4" fill="#fff" />
      <circle cx="25" cy="12.5" r="2.4" fill="#fff" />
      <circle cx="16" cy="25" r="2.4" fill="#fff" />
      <rect x="13" y="13" width="6" height="6" rx="1.6" fill="#fff" />
    </svg>
  );
}

function Connection() {
  const offline = useStore((s) => s.rt.single.offline || s.rt.fleet.offline);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" role="status" title={offline ? "Planner offline" : "Planner online"}>
      <span className={cn("size-2 rounded-full", offline ? "bg-urgent" : "bg-run")} />
      <span className={offline ? "" : "hidden 2xl:inline"}>{offline ? "Planner offline: start it with python run.py" : "Planner online"}</span>
    </span>
  );
}

function ChecksBadge() {
  const { passed, total, running } = useChecksSummary();
  if (!total) return null;
  const ok = passed === total;
  return (
    <span
      className={cn(
        "ml-1.5 rounded-full px-1.5 py-px text-[11px] font-semibold tabular-nums",
        running ? "bg-secondary text-muted-foreground" : ok ? "bg-run-soft text-run-strong" : "bg-urgent-soft text-urgent",
      )}
      aria-label={`${passed} of ${total} checks match`}
    >
      {passed}/{total}
    </span>
  );
}

export default function App() {
  const tab = useStore((s) => s.tab);
  const detailed = useStore((s) => s.detailed);
  useEffect(() => {
    void boot();
    void runChecks();
  }, []);

  return (
    <TooltipProvider delayDuration={200}>
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-2 px-5 py-2.5">
          <div className="flex items-center gap-2.5">
            <Mark />
            <div className="leading-tight">
              <div className="text-[15px] font-semibold tracking-[-0.01em]">Recycling Collection Planner</div>
              <div className="text-xs text-muted-foreground">Campus depot dispatch</div>
            </div>
          </div>
          <nav role="tablist" aria-label="Views" className="-mx-1 flex max-w-full items-center gap-1 overflow-x-auto px-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
                  tab === t.id ? "bg-run-soft text-run-strong" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                {t.label}
                {t.id === "checks" && <ChecksBadge />}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4">
            <Connection />
            <PresentButton />
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={detailed} onCheckedChange={setDetailed} aria-label="Detailed view" />
              Detailed view
            </label>
            <Button variant="outline" size="sm" onClick={() => void resetAll()}>
              <RotateCcw /> Reset to starting data
            </Button>
            <SettingsMenu />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-5 py-5">
        {tab === "single" && <SingleView />}
        {tab === "fleet" && <FleetView />}
        {tab === "compare" && <CompareView />}
        {tab === "checks" && <ChecksView />}
      </main>
      <footer className="mx-auto flex max-w-[1440px] flex-wrap gap-x-4 gap-y-1 px-5 pb-6 text-xs text-muted-foreground">
        <span>Team FARAD, GreenTech case. Every number comes from the planner API on this machine.</span>
        <a className="underline underline-offset-2" href="/classic">
          Classic view
        </a>
        <a className="underline underline-offset-2" href="/docs">
          API docs
        </a>
      </footer>
      <Toaster position="bottom-right" closeButton duration={3500} />
      <Presenter />
      <AssistantPanel />
    </TooltipProvider>
  );
}
