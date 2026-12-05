import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
const KEY = "farad.collection-planner.theme";
const listeners = new Set<() => void>();

function initial(): Theme {
  return "light"; // FARAD: light theme only
}

let theme: Theme = initial();
document.documentElement.classList.toggle("dark", theme === "dark");

export function setTheme(next: Theme) {
  if (next === theme) return;
  theme = next;
  const root = document.documentElement;
  root.classList.add("theme-switching");
  root.classList.toggle("dark", next === "dark");
  window.setTimeout(() => root.classList.remove("theme-switching"), 260);
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* storage disabled */
  }
  listeners.forEach((fn) => fn());
}

export const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");

export function useTheme(): Theme {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => theme,
  );
}
