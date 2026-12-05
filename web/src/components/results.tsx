// Result building blocks: the headline sentence, run progress lanes, Read aloud and the
// operation log.
import { Check, Trash2, Undo2, Volume2, VolumeX, Warehouse } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { useLang, useT, type Key, type Vars } from "@/i18n";
import { clock, fmt } from "@/lib/model";
import { pickVoice, speak } from "@/lib/speech";
import { clearLog, setHover, useStore } from "@/lib/store";
import type { CalcTab } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SiteToken, type TokenKind } from "./bits";
import { Button } from "./ui";

/** "Send the truck to (A) → (B)" with the stops as live tokens. */
export function StopSentence({ lead, ids, kind, urgent, end }: { lead: string; ids: string[]; kind: TokenKind; urgent: (id: string) => boolean; end?: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1.5">
      <span>{lead}</span>
      {ids.map((id, i) => (
        <Fragment key={id}>
          {i > 0 && <span className="text-faint">→</span>}
          <motion.span initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 22, delay: i * 0.06 }} className="inline-flex">
            <SiteToken id={id} kind={kind} urgent={urgent(id)} size="lg" />
          </motion.span>
        </Fragment>
      ))}
      {end && <span>{end}</span>}
    </span>
  );
}

// ---------------------------------------------------------------- run progress

export interface Stop {
  id: string;
  name: string;
  load: number;
  time: number;
  urgent: boolean;
  collected: boolean;
  k?: string; // row key of the collected row (for Undo)
}

export function RunLane({ stops, kind, onCollect, onUndo, disabled, label }: {
  stops: Stop[];
  kind: "v1" | "v2";
  onCollect: (id: string) => void;
  onUndo: (k: string) => void;
  disabled?: boolean;
  label?: ReactNode;
}) {
  const t = useT();
  return (
    <div>
      {label && <div className="mb-2">{label}</div>}
      <div className="scroll-thin -mx-1 overflow-x-auto px-1 pb-1">
        <ol className="flex min-w-max items-stretch gap-2">
          <DepotPin label={t("prog.depot")} />
          {stops.length === 0 && <li className="flex items-center px-3 text-[13px] text-muted">{t("prog.empty")}</li>}
          <AnimatePresence initial={false}>
            {stops.map((s, i) => (
              <motion.li
                key={s.id}
                layout
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: "spring", stiffness: 300, damping: 28 }}
                className="flex items-stretch gap-2"
                onMouseEnter={() => setHover(s.id)}
                onMouseLeave={() => setHover(null)}
              >
                <Connector done={s.collected} tone={kind} />
                <div
                  className={cn(
                    "flex w-[170px] flex-col rounded-md p-2.5 shadow-[inset_0_0_0_1px_var(--line)] transition-colors",
                    s.collected ? "bg-surface-2/80 dark:bg-surface-2" : "bg-surface",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <SiteToken id={s.id} kind={s.collected ? "done" : kind} urgent={s.urgent} />
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold">{s.name}</div>
                      <div className="num text-[11.5px] text-muted">
                        {fmt(s.load)} {t("u.kg")} · {fmt(s.time)} {t("u.min")}
                      </div>
                    </div>
                    <span className="num ml-auto self-start text-[10.5px] text-faint">{i + 1}</span>
                  </div>
                  <div className="mt-2.5">
                    {s.collected ? (
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-v1-strong">
                          <Check className="size-3.5" strokeWidth={2.5} /> {t("prog.collected")}
                        </span>
                        {s.k && (
                          <button onClick={() => onUndo(s.k!)} className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px] text-muted hover:bg-surface-3 hover:text-ink">
                            <Undo2 className="size-3" /> {t("prog.undo")}
                          </button>
                        )}
                      </div>
                    ) : (
                      <Button size="xs" variant="outline" className="w-full" disabled={disabled} onClick={() => onCollect(s.id)}>
                        <Check /> {t("prog.collect")}
                      </Button>
                    )}
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
          {stops.length > 0 && (
            <>
              <Connector done={stops.every((s) => s.collected)} tone={kind} />
              <DepotPin label={t("prog.back")} />
            </>
          )}
        </ol>
      </div>
    </div>
  );
}

function DepotPin({ label }: { label: string }) {
  return (
    <li className="flex w-16 shrink-0 flex-col items-center justify-center gap-1 text-center">
      <span className="inline-flex size-8 items-center justify-center rounded-[9px] bg-ink text-bg">
        <Warehouse className="size-4" strokeWidth={1.75} />
      </span>
      <span className="text-[10.5px] leading-tight text-muted">{label}</span>
    </li>
  );
}

function Connector({ done, tone }: { done: boolean; tone: "v1" | "v2" }) {
  return (
    <span className="flex w-6 shrink-0 items-center" aria-hidden>
      <span className="relative h-[2px] w-full overflow-hidden rounded-full bg-surface-3">
        <motion.span
          className={cn("absolute inset-y-0 left-0", done ? "bg-done" : tone === "v2" ? "bg-v2" : "bg-v1")}
          initial={{ width: 0 }}
          animate={{ width: "100%" }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      </span>
    </span>
  );
}

// ---------------------------------------------------------------- read aloud

type Build = (tt: (key: Key, vars?: Vars) => string) => string;

export function SpeakButton({ build }: { build: Build }) {
  const t = useT();
  const lang = useLang();
  const [ready, setReady] = useState(() => !!pickVoice(lang));
  const [talking, setTalking] = useState(false);
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const update = () => setReady(!!pickVoice(lang));
    update();
    speechSynthesis.addEventListener("voiceschanged", update);
    return () => speechSynthesis.removeEventListener("voiceschanged", update);
  }, [lang]);
  useEffect(() => () => {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }, []);
  if (!ready) return null;
  return (
    <Button
      size="sm"
      variant={talking ? "primary" : "outline"}
      onClick={() => {
        if (talking) {
          speechSynthesis.cancel();
          setTalking(false);
          return;
        }
        if (speak(build, lang, () => setTalking(false))) setTalking(true);
      }}
    >
      {talking ? <VolumeX /> : <Volume2 />}
      {talking ? t("speak.stop") : t("speak.read")}
      {talking && (
        <span className="ml-0.5 flex h-3 items-end gap-[2px]">
          {[0, 1, 2].map((i) => (
            <motion.span key={i} className="w-[2px] rounded-full bg-current" animate={{ height: [3, 11, 3] }} transition={{ duration: 0.7, repeat: Infinity, delay: i * 0.15 }} />
          ))}
        </span>
      )}
    </Button>
  );
}

// ---------------------------------------------------------------- operation log

export function OperationLog({ tab }: { tab: CalcTab }) {
  const t = useT();
  const log = useStore((s) => s.log);
  const rows = log.filter((e) => e.tab === tab).slice(0, 60);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12.5px] text-muted">{t("log.sub")}</span>
        {log.length > 0 && (
          <Button size="xs" variant="ghost" onClick={clearLog}>
            <Trash2 /> {t("log.clear")}
          </Button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-[13px] text-muted">{t("log.empty")}</p>
      ) : (
        <ol className="scroll-thin max-h-80 space-y-0 overflow-y-auto rounded-md shadow-[inset_0_0_0_1px_var(--line)]">
          {rows.map((e, i) => (
            <li key={`${e.at}-${i}`} className="grid grid-cols-[64px_minmax(0,1fr)] gap-3 border-b px-3 py-2 text-[12.5px] last:border-0">
              <span className="num pt-px text-[11px] text-faint">{clock(e.at)}</span>
              <div className="min-w-0">
                <div className={cn("font-medium", e.kind === "invalid" && "text-urgent")}>
                  {e.title}
                  {e.kind === "invalid" && <span className="ml-1.5 rounded bg-urgent-soft px-1 text-[10.5px]">{t("log.invalid")}</span>}
                </div>
                {e.details.length > 0 && <div className="mt-0.5 text-muted">{e.details.join(" · ")}</div>}
                {e.note && <div className="mt-0.5 text-muted">{e.note}</div>}
                {e.after && (
                  <div className="num mt-1 text-[11.5px] text-ink-2">
                    {e.before ? `${e.before.plan} → ` : ""}
                    <b className="font-semibold">{e.after.plan}</b> · {e.after.urgent} ⚑ · {fmt(e.after.weight)} {t("u.kg")} · {fmt(e.after.time)} {t("u.min")}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
