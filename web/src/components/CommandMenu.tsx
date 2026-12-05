// ⌘K / Ctrl+K: jump to a page, load a scenario or run an action without hunting for it.
import { Command } from "cmdk";
import { ArrowRightLeft, Languages, ListChecks, MoonStar, PanelsTopLeft, Presentation, RotateCcw, Siren, Truck } from "lucide-react";
import { Dialog } from "radix-ui";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LANGS, setLang, tk, useT } from "@/i18n";
import { runChecks } from "@/lib/checks";
import { startTour } from "@/lib/presenter";
import { fleetScenarios, SINGLE_SCENARIOS } from "@/lib/scenarios";
import { applyBreakdown, getState, loadFleet, loadSingle, resetAll, setDetailed, setTab, useStore } from "@/lib/store";
import { toggleTheme } from "@/lib/theme";
import type { TabId } from "@/lib/types";

let openMenu: (() => void) | null = null;
export const showCommandMenu = () => openMenu?.();

export function CommandMenu() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const defaults = useStore((s) => s.defaults);
  const fleetList = useMemo(() => fleetScenarios(defaults), [defaults]);

  useEffect(() => {
    openMenu = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      openMenu = null;
    };
  }, []);

  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  const go = (tab: TabId) => run(() => setTab(tab));

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/30 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_140ms_ease-out]" />
        <Dialog.Content className="fixed top-[14vh] left-1/2 z-[91] w-[min(600px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-xl bg-surface shadow-float data-[state=open]:animate-[pop-in_160ms_cubic-bezier(0.2,0.9,0.3,1.2)]">
          <Dialog.Title className="sr-only">{t("hdr.search")}</Dialog.Title>
          <Command label={t("hdr.search")} className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-faint [&_[cmdk-group-heading]]:uppercase">
            <Command.Input autoFocus placeholder={t("cmd.placeholder")} className="h-14 w-full border-b bg-transparent px-5 text-[15px] outline-none placeholder:text-faint" />
            <Command.List className="scroll-thin max-h-[min(420px,60vh)] overflow-y-auto p-2">
              <Command.Empty className="py-8 text-center text-[13px] text-muted">{t("cmd.empty")}</Command.Empty>
              <Command.Group heading={t("cmd.pages")}>
                <Item icon={<Truck />} onSelect={go("single")} hint={t("nav.single.sub")}>{t("nav.single")}</Item>
                <Item icon={<PanelsTopLeft />} onSelect={go("fleet")} hint={t("nav.fleet.sub")}>{t("nav.fleet")}</Item>
                <Item icon={<ArrowRightLeft />} onSelect={go("compare")} hint={t("nav.compare.sub")}>{t("nav.compare")}</Item>
                <Item icon={<ListChecks />} onSelect={go("checks")} hint={t("nav.checks.sub")}>{t("nav.checks")}</Item>
              </Command.Group>
              <Command.Group heading={t("cmd.single")}>
                {SINGLE_SCENARIOS.map((s) => (
                  <Item key={s.id} value={`single ${s.id} ${s.label}`} onSelect={run(() => { loadSingle(s.id); setTab("single"); })}>
                    {tk(`sc.s.${s.id}`, s.label)}
                  </Item>
                ))}
              </Command.Group>
              <Command.Group heading={t("cmd.fleet")}>
                {fleetList.map((s) => (
                  <Item key={s.id} value={`fleet ${s.id} ${s.label}`} onSelect={run(() => { loadFleet(s.id); setTab("fleet"); })}>
                    {tk(`sc.f.${s.id}`, s.label)}
                  </Item>
                ))}
              </Command.Group>
              <Command.Group heading={t("cmd.actions")}>
                <Item icon={<Presentation />} onSelect={run(startTour)} kbd="P">{t("cmd.present")}</Item>
                <Item icon={<ListChecks />} onSelect={run(() => { setTab("checks"); void runChecks(); })}>{t("cmd.runChecks")}</Item>
                <Item icon={<Siren />} onSelect={run(() => { if (getState().fleet.scenario !== "case") loadFleet("case"); setTab("fleet"); setTimeout(applyBreakdown, 50); })}>{t("cmd.breakdown")}</Item>
                <Item icon={<MoonStar />} onSelect={run(toggleTheme)}>{t("cmd.theme")}</Item>
                <Item icon={<PanelsTopLeft />} onSelect={run(() => setDetailed(!getState().detailed))}>{t("cmd.detailed")}</Item>
                <Item icon={<RotateCcw />} onSelect={run(() => void resetAll())}>{t("hdr.resetLong")}</Item>
              </Command.Group>
              <Command.Group heading={t("cmd.language")}>
                {LANGS.map((l) => (
                  <Item key={l.id} value={`lang ${l.id} ${l.name}`} icon={<Languages />} onSelect={run(() => setLang(l.id))} kbd={l.short}>
                    {l.name}
                  </Item>
                ))}
              </Command.Group>
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Item({ children, onSelect, icon, hint, kbd, value }: { children: ReactNode; onSelect: () => void; icon?: ReactNode; hint?: string; kbd?: string; value?: string }) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-[14px] data-[selected=true]:bg-surface-2 [&_svg]:size-4 [&_svg]:text-muted"
    >
      {icon ?? <span className="size-4" />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="hidden truncate text-[12px] text-faint sm:block">{hint}</span>}
      {kbd && <span className="num rounded bg-surface-2 px-1.5 py-0.5 text-[10.5px] text-muted">{kbd}</span>}
    </Command.Item>
  );
}
