// Optional "Ask FARAD" assistant. Off by default; switched on in the small settings menu.
// It sends the question and the planner API's result for the open tab (the JSON already on
// screen) to /api/assistant/ask; the server holds the key. Without a key, or when the provider
// fails, the switch is disabled with "Assistant unavailable" and nothing else changes.
import { MessageCircleQuestion, Settings, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { useStore } from "@/lib/store";

const KEY = "farad.assistant-enabled";
const LABEL = "Answers are generated from the planner's results by Gemini";

interface Status {
  available: boolean;
  message?: string;
  reason?: string;
}

// --- tiny store: enabled flag (persisted) + server status
let enabled = localStorage.getItem(KEY) === "1";
let status: Status | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => (subs.add(f), () => subs.delete(f));

function setEnabled(on: boolean) {
  enabled = on;
  localStorage.setItem(KEY, on ? "1" : "0");
  emit();
}

function setStatus(s: Status) {
  status = s;
  if (!s.available && enabled) setEnabled(false);
  emit();
}

async function refreshStatus() {
  try {
    const r = await fetch("/api/assistant/status");
    setStatus(r.ok ? await r.json() : { available: false, reason: `http_${r.status}` });
  } catch {
    setStatus({ available: false, reason: "offline" });
  }
}

const useEnabled = () => useSyncExternalStore(subscribe, () => enabled);
const useStatus = () => useSyncExternalStore(subscribe, () => status);

export function SettingsMenu() {
  const on = useEnabled();
  const st = useStatus();
  useEffect(() => {
    void refreshStatus();
  }, []);
  const [notice, setNotice] = useState<string | null>(null);
  const available = !!st?.available;
  const toggle = async (want: boolean) => {
    setNotice(null);
    if (!want) return setEnabled(false);
    await refreshStatus();
    if (status?.available) return setEnabled(true);
    setNotice(unavailableText(status));
  };
  return (
    <Popover onOpenChange={(open) => (open ? void refreshStatus() : setNotice(null))}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Settings" title="Settings">
          <Settings />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 text-sm">
        <div className="mb-2 font-semibold">Settings</div>
        <label className="flex items-center justify-between gap-3">
          <span>
            Ask FARAD assistant
            <span className="block text-xs text-muted-foreground">{available ? LABEL : "Off. Optional; needs a Gemini key on the server."}</span>
          </span>
          <Switch checked={on && available} onCheckedChange={(v) => void toggle(v)} aria-label="Ask FARAD assistant" />
        </label>
        {notice && (
          <p role="status" className="mt-2 rounded-md bg-warn-soft px-2.5 py-2 text-xs text-warn">
            {notice}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

function unavailableText(s: Status | null) {
  if (!s || s.reason === "offline") return "Assistant unavailable: the planner server cannot be reached.";
  if (s.reason === "no_key") return "Assistant not configured: the server has no GEMINI_API_KEY. The planner works as before.";
  if (s.reason === "quota") return "Assistant unavailable: the Gemini quota is used up (HTTP 429). The planner works as before.";
  return `Assistant unavailable (${s.reason ?? "unknown"}). The planner works as before.`;
}

export function AssistantPanel() {
  const on = useEnabled();
  const st = useStatus();
  const tab = useStore((s) => s.tab);
  const context = useStore((s) => (s.tab === "checks" ? null : s.rt[s.tab].last?.data ?? null));
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!on || !st?.available) return null;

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
      const data = await r.json();
      if (r.ok && data.available) setAnswer(data.answer);
      else {
        setAnswer("Assistant unavailable");
        void refreshStatus();
      }
    } catch {
      setAnswer("Assistant unavailable");
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <Button className="fixed bottom-4 left-4 z-40 shadow-md" onClick={() => setOpen(true)}>
        <MessageCircleQuestion /> Ask FARAD
      </Button>
    );
  return (
    <section aria-label="Ask FARAD" className="fixed bottom-4 left-4 z-40 w-[380px] rounded-xl border bg-card p-4 shadow-[0_12px_40px_rgb(0_0_0/0.18)]">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-semibold">Ask FARAD</span>
        <Button variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label="Close">
          <X />
        </Button>
      </div>
      {!context ? (
        <p className="text-sm text-muted-foreground">Open One vehicle, Two vehicles or Compare: the assistant answers about that tab's plan.</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
          className="flex gap-2"
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={500}
            placeholder={tab === "fleet" ? "Why is a site not served?" : "Why does C wait?"}
            className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"
          />
          <Button type="submit" size="sm" disabled={busy || !q.trim()}>
            {busy ? "…" : "Ask"}
          </Button>
        </form>
      )}
      {answer && <p className="mt-3 text-sm leading-snug">{answer}</p>}
      <p className="mt-3 text-xs text-muted-foreground">{LABEL}. It sees only the planner's result for the current inputs.</p>
    </section>
  );
}
