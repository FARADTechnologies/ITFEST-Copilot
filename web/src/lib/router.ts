// Page-by-page navigation on the URL hash (#/one-vehicle …). The backend serves one
// index.html at "/", so hash routes need no server change; the store's `tab` stays the
// single source of truth that presenter mode and the command menu already drive.
import { useEffect } from "react";
import { getState, setTab, useStore } from "./store";
import type { TabId } from "./types";

export const ROUTES: { tab: TabId; path: string }[] = [
  { tab: "single", path: "/one-vehicle" },
  { tab: "fleet", path: "/two-vehicles" },
  { tab: "compare", path: "/compare" },
  { tab: "checks", path: "/checks" },
];

const pathOf = (tab: TabId) => ROUTES.find((r) => r.tab === tab)?.path ?? "/one-vehicle";
const tabOf = (hash: string) => ROUTES.find((r) => r.path === hash.replace(/^#/, ""))?.tab ?? null;

export const hrefOf = (tab: TabId) => `#${pathOf(tab)}`;

export function navigate(tab: TabId) {
  setTab(tab);
}

let started = false;
let starting = false;
/** Hash → tab on load and on back/forward; tab → hash whenever the store changes it.
 *  `ready` is the store's boot (which restores the last open tab): the address the user
 *  opened wins over that saved tab, so the hash is applied only after boot finishes. */
export async function startRouter(ready: Promise<unknown>) {
  if (starting) return;
  starting = true;
  const fromHash = tabOf(location.hash);
  if (fromHash) setTab(fromHash);
  await ready;
  started = true;
  if (fromHash) setTab(fromHash);
  history.replaceState(null, "", hrefOf(getState().tab));
  window.addEventListener("hashchange", () => {
    const tab = tabOf(location.hash);
    if (tab && tab !== getState().tab) setTab(tab);
  });
}

/** Keeps the address bar in step with the open page. */
export function useHashSync() {
  const tab = useStore((s) => s.tab);
  useEffect(() => {
    if (started && location.hash !== hrefOf(tab)) history.pushState(null, "", hrefOf(tab));
  }, [tab]);
}
