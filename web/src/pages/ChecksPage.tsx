import { ArrowUpRight, CheckCircle2, CircleDashed, RefreshCw, Terminal, WifiOff, XCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { Button, Num, Pill } from "@/components/ui";
import { tk, tx, useT } from "@/i18n";
import { clock } from "@/lib/model";
import { CHECK_GROUPS, runChecks, useChecks, type CheckLoad, type CheckRow } from "@/lib/checks";
import { loadFleet, loadSingle, setTab, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

function openScenario(load: CheckLoad) {
  if (load.tab === "single") loadSingle(load.scenario);
  else loadFleet(load.scenario);
  setTab(load.tab);
}

export function ChecksPage() {
  const t = useT();
  const { rows, running, at } = useChecks();
  const detailed = useStore((s) => s.detailed);
  const passed = rows.filter((r) => r.pass).length;
  const total = rows.length;
  useEffect(() => {
    if (!at && !running) void runChecks();
  }, [at, running]);
  const R = 34;
  const C = 2 * Math.PI * R;
  const all = passed === total && !running && !!at;

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-12">
      <section className="card flex flex-wrap items-center gap-6 p-6" data-tour="checks-summary">
        <div className="relative size-[88px] shrink-0">
          <svg viewBox="0 0 80 80" className="size-full -rotate-90">
            <circle cx={40} cy={40} r={R} fill="none" stroke="var(--surface-3)" strokeWidth={7} />
            <motion.circle
              cx={40}
              cy={40}
              r={R}
              fill="none"
              stroke={all ? "var(--v1)" : passed < total && at && !running ? "var(--urgent)" : "var(--faint)"}
              strokeWidth={7}
              strokeLinecap="round"
              strokeDasharray={C}
              initial={{ strokeDashoffset: C }}
              animate={{ strokeDashoffset: C * (1 - passed / Math.max(total, 1)) }}
              transition={{ type: "spring", stiffness: 70, damping: 18 }}
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="num text-[19px] font-semibold">
              <Num value={passed} />
              <span className="text-faint">/{total}</span>
            </span>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-[clamp(22px,2.2vw,28px)] font-semibold tracking-[-0.02em]">{t("chk.match", { p: passed, n: total })}</h1>
          <p className="mt-1 max-w-xl text-[13.5px] text-muted">{t("chk.sub")}</p>
          {at && <p className="num mt-1.5 text-[12px] text-faint">{t("chk.last", { time: clock(at) })}</p>}
        </div>
        <Button variant="primary" onClick={() => void runChecks()} disabled={running}>
          <RefreshCw className={cn(running && "animate-spin")} />
          {running ? t("chk.running") : t("chk.run")}
        </Button>
      </section>

      {CHECK_GROUPS.map((g) => {
        const list = rows.filter((r) => r.group === g);
        if (!list.length) return null;
        return (
          <section key={g}>
            <div className="mb-2 flex items-baseline gap-2 px-1">
              <h2 className="eyebrow">{tk(`chk.g.${g}`, g)}</h2>
              <span className="num text-[11.5px] text-faint">
                {list.filter((r) => r.pass).length}/{list.length}
              </span>
            </div>
            <ul className="card divide-y overflow-hidden">
              {list.map((r, i) => (
                <CheckLine key={r.id} r={r} detailed={detailed} index={i} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function CheckLine({ r, detailed, index }: { r: CheckRow; detailed: boolean; index: number }) {
  const t = useT();
  return (
    <motion.li initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.03 }} className="grid grid-cols-[28px_minmax(0,1fr)] gap-3 px-5 py-4 sm:grid-cols-[28px_minmax(0,1fr)_auto]">
      <Status r={r} />
      <div className="min-w-0">
        <div className="text-[14px] font-semibold">{tx(r.name)}</div>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          <div className="rounded-md bg-surface-2/70 px-3 py-2 dark:bg-surface-2">
            <div className="eyebrow mb-0.5">{t("chk.expected")}</div>
            <div className="text-[12.5px] leading-relaxed text-ink-2">{tx(r.expected)}</div>
          </div>
          <div className={cn("rounded-md px-3 py-2", r.status === "pass" ? "bg-v1-soft" : r.status === "not-run" ? "bg-surface-2/70 dark:bg-surface-2" : "bg-urgent-soft")}>
            <div className="eyebrow mb-0.5">{t("chk.actual")}</div>
            <AnimatePresence mode="wait">
              <motion.div key={r.actual || "pending"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="num text-[12px] leading-relaxed text-ink">
                {r.actual || <span className="shimmer inline-block h-3 w-40 rounded" />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
        {detailed && (
          <div className="mt-2 space-y-1 text-[12px] text-muted">
            <div>
              <span className="font-medium text-ink-2">{t("chk.request")}:</span> <span className="num">{r.request}</span>
            </div>
            {r.detail.map((d, i) => (
              <div key={i}>{d}</div>
            ))}
          </div>
        )}
      </div>
      <div className="col-start-2 flex items-start sm:col-start-3">
        {r.load ? (
          <Button size="sm" variant="outline" onClick={() => openScenario(r.load!)}>
            {t("chk.open")} <ArrowUpRight />
          </Button>
        ) : r.command ? (
          <Pill className="num">
            <Terminal className="size-3" /> {r.command}
          </Pill>
        ) : null}
      </div>
    </motion.li>
  );
}

function Status({ r }: { r: CheckRow }) {
  const t = useT();
  const cls = "size-6";
  let icon;
  if (r.running) icon = <CircleDashed className={cn(cls, "animate-spin text-faint [animation-duration:2s]")} />;
  else if (r.status === "pass") icon = <CheckCircle2 className={cn(cls, "text-v1")} />;
  else if (r.offline) icon = <WifiOff className={cn(cls, "text-warn")} />;
  else if (r.status === "not-run") icon = <CircleDashed className={cn(cls, "text-faint")} />;
  else icon = <XCircle className={cn(cls, "text-urgent")} />;
  const label = r.status === "pass" ? t("chk.pass") : r.status === "fail" ? t("chk.fail") : r.status === "error" ? t("chk.error") : t("chk.notRun");
  return (
    <span className="pt-0.5" title={label} aria-label={label}>
      <AnimatePresence mode="wait">
        <motion.span key={`${r.status}-${r.running}`} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 24 }} className="inline-flex">
          {icon}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
