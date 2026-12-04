// Reads the current plan aloud. The server speaks the planner's own answer through its
// ElevenLabs proxy (the key never reaches the browser); without a key, or if the provider
// fails, the same sentence is read by the browser's built-in voice.
import { Loader2, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { speechBody, useStore } from "@/lib/store";

type Phase = "idle" | "loading" | "playing";

let current: HTMLAudioElement | null = null;

function stopAll() {
  current?.pause();
  current = null;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

export function SpeakButton({ tab }: { tab: "single" | "fleet" }) {
  const rt = useStore((s) => s.rt[tab]);
  const [phase, setPhase] = useState<Phase>("idle");
  const alive = useRef(true);
  useEffect(() => () => {
    alive.current = false;
    stopAll();
  }, []);
  const disabled = rt.errors.length > 0 || rt.offline || !rt.last;

  const browserVoice = (text: string, why: string) => {
    if (!("speechSynthesis" in window)) {
      toast.error("This browser cannot read aloud", { description: text });
      setPhase("idle");
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.onend = u.onerror = () => alive.current && setPhase("idle");
    window.speechSynthesis.speak(u);
    setPhase("playing");
    toast("Read with the browser voice", { description: why });
  };

  const speak = async () => {
    if (phase !== "idle") {
      stopAll();
      setPhase("idle");
      return;
    }
    stopAll();
    setPhase("loading");
    let res: Response;
    try {
      res = await fetch("/api/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(speechBody(tab)),
      });
    } catch {
      setPhase("idle");
      toast.error("The planner is not reachable");
      return;
    }
    if (res.ok) {
      const url = URL.createObjectURL(await res.blob());
      const audio = new Audio(url);
      current = audio;
      audio.onended = audio.onerror = () => {
        URL.revokeObjectURL(url);
        if (alive.current) setPhase("idle");
      };
      try {
        await audio.play();
        setPhase("playing");
      } catch {
        browserVoice(res.headers.get("X-Speech-Text") ?? "", "The browser blocked audio playback.");
      }
      return;
    }
    const data = await res.json().catch(() => null);
    if (data?.text) browserVoice(data.text, data.error ?? "");
    else {
      setPhase("idle");
      toast.error("Fix the inputs first", { description: data?.errors?.[0]?.message });
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => void speak()}
      disabled={disabled && phase === "idle"}
      title={disabled ? "Fix the inputs first" : "Read the instruction aloud for the driver"}
    >
      {phase === "loading" ? <Loader2 className="animate-spin" /> : phase === "playing" ? <Square /> : <Volume2 />}
      {phase === "playing" ? "Stop" : "Read aloud"}
    </Button>
  );
}
