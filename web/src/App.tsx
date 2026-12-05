import { ArrowRightLeft, Check, Command as CmdIcon, Ellipsis, ListChecks, PanelsTopLeft, Presentation, RotateCcw, Truck } from "lucide-react";
import { AskFarad, toggleAssistant, useAssistantOn } from "@/components/AskFarad";
import { MessageCircleQuestion } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion, MotionConfig } from "motion/react";
import { DropdownMenu, Tooltip } from "radix-ui";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Toaster } from "sonner";
import logoUrl from "@/assets/brand/logo-96.webp";
import { CommandMenu, showCommandMenu } from "@/components/CommandMenu";
import { Banner } from "@/components/bits";
import { Presenter } from "@/components/Presenter";
import { Button, Kbd, Switch, Tip } from "@/components/ui";
import { LANGS, setLang, useLang, useT } from "@/i18n";
import { runChecks, useChecksSummary } from "@/lib/checks";
import { startTour } from "@/lib/presenter";
import { hrefOf, startRouter, useHashSync } from "@/lib/router";
import { setSetupPage } from "@/lib/setup";
import { boot, resetAll, rowsTabOf, setDetailed, setTab, useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import type { TabId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ChecksPage } from "@/pages/ChecksPage";
import { ComparePage } from "@/pages/ComparePage";
import { FleetPage } from "@/pages/FleetPage";
import { OneVehiclePage } from "@/pages/OneVehiclePage";


const PAGES: { tab: TabId; icon: ReactNode; key: "nav.single" | "nav.fleet" | "nav.compare" | "nav.checks" }[] = [
  { tab: "single", icon: <Truck />, key: "nav.single" },
  { tab: "fleet", icon: <PanelsTopLeft />, key: "nav.fleet" },
  { tab: "compare", icon: <ArrowRightLeft />, key: "nav.compare" },
  { tab: "checks", icon: <ListChecks />, key: "nav.checks" },
];

export default function App() {
  const tab = useStore((s) => s.tab);
  const theme = useTheme();
  useLang();
  useHashSync();
  useLayoutEffect(() => setSetupPage(rowsTabOf(tab)), [tab]); // extra vehicles' routes are per page
  useEffect(() => {
    void startRouter(boot());
    void runChecks(); // the nav badge shows 12/12 from the first screen
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <Tooltip.Provider delayDuration={300}>
        <Header />
        <div className="mx-auto w-full max-w-[1680px] px-4 pt-5 pb-24 sm:px-6 lg:pr-20 lg:pb-0 min-[1840px]:pr-6">
          <DataFileErrors />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}>
              {tab === "single" && <OneVehiclePage />}
              {tab === "fleet" && <FleetPage />}
              {tab === "compare" && <ComparePage />}
              {tab === "checks" && <ChecksPage />}
            </motion.div>
          </AnimatePresence>
        </div>
        <CommandMenu />
        <Presenter />
        <AskFarad />
        <Toaster
          theme={theme}
          position="bottom-right"
          offset={{ bottom: 92, right: 84 }}
          mobileOffset={{ bottom: 84, right: 12, left: 12 }}
          closeButton
          duration={3500}
          toastOptions={{ classNames: { toast: "!rounded-lg !shadow-float !bg-surface !text-ink !border-0 !font-sans", description: "!text-muted", actionButton: "!bg-ink !text-bg" } }}
        />
      </Tooltip.Provider>
    </MotionConfig>
  );
}

function Logo() {
  // the team's Eco Copilot icon (assets/brand, cut from the team's render)
  return <img src={logoUrl} alt="" width={32} height={32} className="size-8 shrink-0 rounded-[9px]" draggable={false} />;
}

function Header() {
  const t = useT();
  const tab = useStore((s) => s.tab);
  const detailed = useStore((s) => s.detailed);
  const rt = useStore((s) => s.rt);
  const checks = useChecksSummary();
  const offline = rt.single.offline || rt.fleet.offline || rt.compare.offline;
  const busy = rt.single.busy || rt.fleet.busy || rt.compare.busy;
  return (
    <header className="sticky top-0 z-40 border-b bg-bg/80 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-[60px] w-full max-w-[1680px] items-center gap-3 px-4 sm:px-6">
        <a href={hrefOf("single")} className="flex min-w-0 items-center gap-2.5" onClick={() => setTab("single")}>
          <Logo />
          <div className="hidden min-w-0 leading-tight md:block">
            <div className="truncate text-[14px] font-semibold tracking-[-0.01em]">{t("app.title")}</div>
            <div className="truncate text-[11.5px] text-muted">{t("app.subtitle")} · {t("app.copilot")}</div>
          </div>
        </a>

        <LayoutGroup id="nav">
          <nav className="mx-auto hidden items-center gap-0.5 rounded-[11px] bg-surface-2 p-1 lg:flex" aria-label="Pages">
            {PAGES.map((p) => (
              <NavItem key={p.tab} tab={p.tab} active={tab === p.tab} icon={p.icon} label={t(p.key)} badge={p.tab === "checks" ? checks : null} />
            ))}
          </nav>
        </LayoutGroup>

        <div className="ml-auto flex items-center gap-1.5 lg:ml-0">
          <Tip content={offline ? t("err.offline") : busy ? t("hdr.busy") : t("hdr.online")}>
            <span className="hidden size-8 items-center justify-center sm:inline-flex" aria-label={offline ? t("hdr.offline") : t("hdr.online")}>
              <span className="relative flex size-2.5">
                {!offline && <span className={cn("absolute inline-flex size-full rounded-full bg-v1 opacity-60", busy ? "animate-ping" : "")} />}
                <span className={cn("relative inline-flex size-2.5 rounded-full", offline ? "bg-urgent" : "bg-v1")} />
              </span>
            </span>
          </Tip>
          <label className="hidden items-center gap-2 rounded-sm px-2 text-[13px] font-medium text-ink-2 sm:flex">
            <Switch checked={detailed} onChange={setDetailed} label={t("hdr.detailedLong")} />
            <span className="hidden 2xl:inline">{t("hdr.detailedLong")}</span>
            <span className="2xl:hidden">{t("hdr.detailed")}</span>
          </label>
          <Tip content={`${t("hdr.present")} · P`}>
            <Button variant="outline" size="sm" onClick={startTour}>
              <Presentation /> <span className="hidden sm:inline">{t("hdr.present")}</span>
            </Button>
          </Tip>
          <Tip content={t("hdr.resetLong")}>
            <Button variant="primary" size="sm" onClick={() => void resetAll()} aria-label={t("hdr.resetLong")}>
              <RotateCcw /> <span className="hidden md:inline">{t("hdr.reset")}</span>
            </Button>
          </Tip>
          <MoreMenu />
        </div>
      </div>
      {/* compact page bar below 1024 px */}
      <LayoutGroup id="nav-sm">
        <nav className="scroll-thin flex gap-1 overflow-x-auto border-t px-3 py-1.5 lg:hidden" aria-label="Pages">
          {PAGES.map((p) => (
            <NavItem key={p.tab} tab={p.tab} active={tab === p.tab} icon={p.icon} label={t(p.key)} badge={p.tab === "checks" ? checks : null} />
          ))}
        </nav>
      </LayoutGroup>
    </header>
  );
}

function NavItem({ tab, active, icon, label, badge }: { tab: TabId; active: boolean; icon: ReactNode; label: string; badge: { passed: number; total: number; running: boolean } | null }) {
  return (
    <a
      href={hrefOf(tab)}
      onClick={(e) => {
        e.preventDefault();
        setTab(tab);
      }}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium whitespace-nowrap transition-colors [&_svg]:size-[15px] [&_svg]:stroke-[1.75]",
        active ? "text-ink" : "text-muted hover:text-ink",
      )}
    >
      {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-[8px] bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.08),0_0_0_1px_var(--line)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
      <span className="relative z-10 inline-flex">{icon}</span>
      <span className="relative z-10">{label}</span>
      {badge && badge.total > 0 && (
        <span
          className={cn(
            "num relative z-10 rounded-full px-1.5 py-px text-[10.5px] font-semibold",
            badge.running ? "bg-surface-3 text-muted" : badge.passed === badge.total ? "bg-v1-soft text-v1-strong" : "bg-urgent-soft text-urgent",
          )}
        >
          {badge.passed}/{badge.total}
        </span>
      )}
    </a>
  );
}

/** The less-used controls in one menu: Jump to (Ctrl K still works), theme, language.
 *  The trigger shows the current language, so the language switch stays easy to find. */
function MoreMenu() {
  const t = useT();
  const lang = useLang();
  const assistantOn = useAssistantOn();
  const jump = useRef(false);
  const cur = LANGS.find((l) => l.id === lang)!;
  const item = "flex cursor-pointer items-center gap-3 rounded-sm px-2.5 py-2 text-[13.5px] outline-none data-[highlighted]:bg-surface-2";
  return (
    <DropdownMenu.Root>
      <Tip content={`${t("hdr.language")} · ${t("hdr.theme")} · ${t("hdr.search")}`}>
        <DropdownMenu.Trigger asChild>
          <Button variant="ghost" size="sm" aria-label={t("hdr.menu")} className="gap-1 px-2">
            <span className="num text-[11.5px] font-semibold text-muted">{cur.short}</span>
            <Ellipsis />
          </Button>
        </DropdownMenu.Trigger>
      </Tip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          // opening Jump to after the menu has closed keeps the focus in its search field
          onCloseAutoFocus={(e) => {
            if (!jump.current) return;
            jump.current = false;
            e.preventDefault();
            showCommandMenu();
          }}
          className="z-[70] min-w-56 rounded-lg bg-surface p-1.5 shadow-float data-[state=open]:animate-[pop-in_140ms_cubic-bezier(0.2,0.9,0.3,1.2)]"
        >
          <DropdownMenu.Item onSelect={() => (jump.current = true)} className={item}>
            <CmdIcon className="size-4 text-muted" /> <span className="flex-1">{t("hdr.search")}</span> <Kbd>Ctrl K</Kbd>
          </DropdownMenu.Item>
          <DropdownMenu.Item onSelect={() => void toggleAssistant()} className={item}>
            <MessageCircleQuestion className="size-4 text-muted" /> <span className="flex-1">Ask FARAD assistant</span> <span className="text-[11px] text-muted">{assistantOn ? "On" : "Off"}</span>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Label className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-faint">{t("hdr.language")}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={lang} onValueChange={(id) => setLang(id as typeof lang)}>
            {LANGS.map((l) => (
              <DropdownMenu.RadioItem key={l.id} value={l.id} className={item}>
                <span className="num w-6 text-[11px] font-semibold text-muted">{l.short}</span>
                <span className="flex-1">{l.name}</span>
                <DropdownMenu.ItemIndicator>
                  <Check className="size-4 text-v1" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** A data file the API could not read: file, line and column; the pages fall back to the case
 *  guide's starting data meanwhile. */
function DataFileErrors() {
  const t = useT();
  const errors = useStore((s) => s.dataErrors);
  if (!errors.length) return null;
  return (
    <Banner tone="error" className="mb-5">
      <p className="font-semibold">{t("data.error.title")}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {errors.map((e) => (
          <li key={e.field + e.message}>{e.message}</li>
        ))}
      </ul>
    </Banner>
  );
}
