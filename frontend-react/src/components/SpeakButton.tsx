// Reads the current instruction aloud with the browser's built-in speech synthesis only:
// no server endpoint, no external service. Only voices installed on the device are used
// (localService), so it also works offline. Without such a voice the button is not shown.
import { Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";

function synth(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

/** An installed English voice if there is one, else any installed voice, else null. */
function pickVoice(): SpeechSynthesisVoice | null {
  const local = synth()?.getVoices().filter((voice) => voice.localService) ?? [];
  return (
    local.find((voice) => /^en-US/i.test(voice.lang)) ??
    local.find((voice) => /^en\b/i.test(voice.lang)) ??
    local.find((voice) => voice.default) ??
    local[0] ??
    null
  );
}

/** Browsers load their voice list late, so follow "voiceschanged" as well. */
function useLocalVoice(): SpeechSynthesisVoice | null {
  const [voice, setVoice] = useState(pickVoice);
  useEffect(() => {
    const s = synth();
    if (!s) return;
    const update = () => setVoice(pickVoice());
    update();
    s.addEventListener("voiceschanged", update);
    return () => s.removeEventListener("voiceschanged", update);
  }, []);
  return voice;
}

export function SpeakButton({ tab, text }: { tab: "single" | "fleet"; text: string }) {
  const rt = useStore((s) => s.rt[tab]);
  const voice = useLocalVoice();
  const [speaking, setSpeaking] = useState(false);
  const turn = useRef(0); // ignores end events of an utterance that was already stopped
  const spoken = useRef(text);

  const stop = () => {
    turn.current += 1;
    synth()?.cancel();
    setSpeaking(false);
  };

  useEffect(() => () => void synth()?.cancel(), []);
  useEffect(() => {
    // The plan changed while it was being read: the old sentence is no longer the instruction.
    if (spoken.current !== text) {
      spoken.current = text;
      turn.current += 1;
      synth()?.cancel();
      setSpeaking(false);
    }
  }, [text]);

  if (!voice) return null;
  const disabled = rt.errors.length > 0 || rt.offline;

  const speak = () => {
    const s = synth();
    if (!s) return;
    if (speaking) return stop();
    s.cancel();
    const mine = ++turn.current;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.onend = u.onerror = () => {
      if (turn.current === mine) setSpeaking(false);
    };
    spoken.current = text;
    s.speak(u);
    setSpeaking(true);
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={speak}
      disabled={disabled && !speaking}
      aria-pressed={speaking}
      title={disabled ? "Fix the inputs first" : `Read the instruction aloud (${voice.name})`}
    >
      {speaking ? <Square /> : <Volume2 />}
      {speaking ? "Stop" : "Read aloud"}
    </Button>
  );
}
