// Ask FARAD: optional assistant, OFF by default (switch in the header menu). When on, a button
// opens a small panel that sends the question and the planner API's result for the open tab to
// /api/assistant/ask. The key lives only on the server. Without a key, or when the provider
// fails, it says "Assistant unavailable" and switches itself off.
import { MessageCircleQuestion, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/store";

const KEY = "farad.assistant-enabled";
const LABEL = "Answers are generated from the planner's results by Gemini";

let enabled = false;
try {
  enabled = localStorage.getItem(KEY) === "1";
} catch {
  /* storage disabled */
}
const subs = new Set<() => void>();
const setEnabled = (on: boolean) => {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* storage disabled */
  }
  subs.forEach((f) => f());
};
export const useAssistantOn = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => enabled,
  );

function unavailable() {
  setEnabled(false);
  toast("Assistant unavailable");
}

/** The menu switch: turning it on first asks the server whether the assistant is configured. */
export async function toggleAssistant() {
  if (enabled) return setEnabled(false);
  try {
    const r = await fetch("/api/assistant/status");
    const s = r.ok ? await r.json() : null;
    if (s?.available) setEnabled(true);
    else unavailable();
  } catch {
    unavailable();
  }
}

export function AskFarad() {
  const on = true; // FARAD: the Ask FARAD button is always visible; without a key the panel says so
  const context = useStore((s) => (s.tab === "checks" ? null : (s.rt[s.tab].last?.data ?? null)));
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!on) return null;

  async function ask() {
    if (!q.trim() || !context) return;
    setBusy(true);
    setAnswer(null);
    try {
      const r = await fetch("/api/assistant/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, context }),
      });
      const data = await r.json().catch(() => null);
      if (r.ok && data?.available) setAnswer(data.answer);
      else setAnswer("Assistant unavailable: no Gemini key is configured on the server.");
    } catch {
      setAnswer("Assistant unavailable: the server cannot be reached.");
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-4 left-4 z-[60] inline-flex items-center gap-2 rounded-lg bg-ink px-3.5 py-2 text-[13px] font-semibold text-surface shadow-float"
      >
        <MessageCircleQuestion className="size-4" /> Ask FARAD
      </button>
    );
  return (
    <section aria-label="Ask FARAD" className="fixed bottom-4 left-4 z-[60] w-[360px] rounded-xl border border-line bg-surface p-4 text-[13px] shadow-float">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-semibold text-ink">Ask FARAD</span>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="text-muted hover:text-ink">
          <X className="size-4" />
        </button>
      </div>
      {!context ? (
        <p className="text-muted">Open One vehicle, Vehicles or Compare: the assistant answers about that tab's plan.</p>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={500}
            placeholder="Why does C wait?"
            className="h-9 min-w-0 flex-1 rounded-md border border-line bg-surface px-3 text-ink"
          />
          <button type="submit" disabled={busy || !q.trim()} className="rounded-md bg-ink px-3 font-semibold text-surface disabled:opacity-50">
            {busy ? "…" : "Ask"}
          </button>
        </form>
      )}
      {answer && <p className="mt-3 leading-snug text-ink">{answer}</p>}
      <p className="mt-3 text-[11px] text-muted">{LABEL}. It sees only the planner's result for the current inputs.</p>
    </section>
  );
}
