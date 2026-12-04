// Presenter mode on screen: the "Present" button, the keys (P to start; → / Space / PageDown
// next, ← / PageUp back, Esc exit — what presentation clickers send), a spotlight that dims
// everything except the step's regions, and a caption bar with "Step n / N".
import { ChevronLeft, ChevronRight, Presentation, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useChecksSummary } from "@/lib/checks";
import { exitTour, nextStep, prevStep, startTour, STEPS, tourActive, usePresenter } from "@/lib/presenter";
import { useStore } from "@/lib/store";

const PAD = 10; // space around a spotlighted region
const CAPTION = 150; // caption bar and its margin

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const selector = (name: string) => (name.startsWith("#") ? name : `[data-tour="${name}"]`);

function measure(names: string[]): Rect[] {
  const out: Rect[] = [];
  for (const n of names) {
    const el = document.querySelector(selector(n));
    const r = el?.getBoundingClientRect();
    if (!r || !r.width || !r.height) continue;
    out.push({ x: r.left - PAD, y: r.top - PAD, w: r.width + 2 * PAD, h: r.height + 2 * PAD });
  }
  return out;
}

const same = (a: Rect[], b: Rect[]) =>
  a.length === b.length &&
  a.every((r, i) => Math.abs(r.x - b[i].x) < 0.5 && Math.abs(r.y - b[i].y) < 0.5 && Math.abs(r.w - b[i].w) < 0.5 && Math.abs(r.h - b[i].h) < 0.5);

/** Scroll so that all regions of the step sit between the header and the caption bar. */
function bringIntoView(names: string[]) {
  const rects = measure(names);
  if (!rects.length) return false;
  const top = Math.min(...rects.map((r) => r.y)) + scrollY;
  const bottom = Math.max(...rects.map((r) => r.y + r.h)) + scrollY;
  const header = document.querySelector("header")?.getBoundingClientRect().height ?? 64; // sticky, may wrap
  const room = innerHeight - header - CAPTION;
  const offset = bottom - top <= room ? header + (room - (bottom - top)) / 2 : header + 8;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  scrollTo({ top: Math.max(0, top - offset), behavior: reduce ? "auto" : "smooth" });
  return true;
}

function typing(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || !!el.closest('[role="listbox"],[role="menu"]');
}

export function PresentButton() {
  return (
    <Button variant="outline" size="sm" onClick={startTour} title="Guided tour of the main scenario for the pitch (key P)">
      <Presentation /> Present
    </Button>
  );
}

export function Presenter() {
  const active = usePresenter((p) => p.active);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!tourActive()) {
        if ((e.key === "p" || e.key === "P") && !typing(e.target)) {
          e.preventDefault();
          startTour();
        }
        return;
      }
      // While a field has focus, arrows and Space belong to the field; clickers send PageUp/PageDown.
      const inField = typing(e.target);
      let act: (() => void) | null = null;
      if (e.key === "PageDown" || (!inField && (e.key === "ArrowRight" || e.key === " "))) act = nextStep;
      else if (e.key === "PageUp" || (!inField && e.key === "ArrowLeft")) act = prevStep;
      else if (e.key === "Escape") act = exitTour;
      if (!act) return;
      e.preventDefault();
      e.stopPropagation();
      act();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  return active ? <Tour /> : null;
}

function Tour() {
  const index = usePresenter((p) => p.index);
  const step = STEPS[index];
  const state = useStore((s) => s);
  const checks = useChecksSummary();
  const caption = step.caption(state, checks);
  const [rects, setRects] = useState<Rect[]>([]);
  const last = useRef<Rect[]>([]);

  // Follow the regions every frame: results arrive from the API and layouts animate.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const r = measure(step.targets);
      if (!same(r, last.current)) {
        last.current = r;
        setRects(r);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [step]);

  // Scroll once per step, after the action's result has been drawn (retry until the region exists).
  useEffect(() => {
    let tries = 0;
    let t: ReturnType<typeof setTimeout>;
    const go = () => {
      if (!bringIntoView(step.targets) && ++tries < 10) t = setTimeout(go, 150);
    };
    t = setTimeout(go, 350);
    return () => clearTimeout(t);
  }, [step]);

  return (
    <>
      <svg className="pointer-events-none fixed inset-0 z-[45] size-full" aria-hidden>
        <defs>
          <mask id="tour-holes">
            <rect width="100%" height="100%" fill="white" />
            {rects.map((r, i) => (
              <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx={12} fill="black" />
            ))}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgb(23 23 23 / 0.55)" mask="url(#tour-holes)" />
        {rects.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx={12} fill="none" stroke="var(--run)" strokeWidth={2.5} />
        ))}
      </svg>
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4">
        <section
          aria-label="Presenter mode"
          aria-live="polite"
          className="pointer-events-auto flex w-full max-w-[900px] items-center gap-4 rounded-xl border bg-card px-5 py-3.5 shadow-[0_12px_40px_rgb(0_0_0/0.22)]"
        >
          <span className="shrink-0 rounded-md bg-run-soft px-2.5 py-1 text-sm font-semibold text-run-strong tabular-nums">
            Step {index + 1} / {STEPS.length}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[17px] leading-snug font-semibold">{caption.title}</div>
            <div className="text-[15px] leading-snug text-muted-foreground">{caption.text}</div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button variant="outline" size="icon-sm" onClick={prevStep} disabled={index === 0} aria-label="Previous step (←)">
              <ChevronLeft />
            </Button>
            <Button size="sm" onClick={nextStep} aria-label={index === STEPS.length - 1 ? "Finish the tour" : "Next step (→)"}>
              {index === STEPS.length - 1 ? "Finish" : "Next"} <ChevronRight />
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={exitTour} aria-label="Exit presenter mode (Esc)">
              <X />
            </Button>
          </div>
        </section>
      </div>
    </>
  );
}
