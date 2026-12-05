// Tiny i18n: four dictionaries, a language store shared by React and plain modules
// (the store's toasts and the presenter captions use t() outside components).
import { useSyncExternalStore } from "react";
import { az } from "./az";
import { DATA } from "./data";
import { en, type Dict, type Key } from "./en";
import { kk } from "./kk";
import { tr } from "./tr";

export type Lang = "en" | "az" | "tr" | "kk";
export type { Key };

export const LANGS: { id: Lang; short: string; name: string; bcp47: string }[] = [
  { id: "kk", short: "KZ", name: "Қазақша", bcp47: "kk-KZ" },
  { id: "tr", short: "TR", name: "Türkçe", bcp47: "tr-TR" },
  { id: "az", short: "AZ", name: "Azərbaycanca", bcp47: "az-AZ" },
  { id: "en", short: "EN", name: "English", bcp47: "en-US" },
];

const DICTS: Record<Lang, Dict> = { en, az, tr, kk };
const KEY = "farad.collection-planner.lang";

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY) as Lang | null;
    if (saved && saved in DICTS) return saved;
  } catch {
    /* storage disabled */
  }
  return "en"; // FARAD: English by default; the switch in the menu changes it
}

let lang: Lang = initial();
const listeners = new Set<() => void>();

function applyDocLang() {
  document.documentElement.lang = LANGS.find((l) => l.id === lang)?.bcp47 ?? "en";
}
applyDocLang();

export const getLang = () => lang;

export function setLang(next: Lang) {
  if (next === lang) return;
  lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* storage disabled */
  }
  applyDocLang();
  listeners.forEach((fn) => fn());
}

export type Vars = Record<string, string | number>;

export function t(key: Key, vars?: Vars): string {
  return tIn(lang, key, vars);
}

/** t() in a given language (Read aloud falls back to English without a matching voice). */
export function tIn(l: Lang, key: Key, vars?: Vars): string {
  let s: string = DICTS[l][key] ?? en[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}

/** Fixed English texts from the logic layer (expected results, check names). */
export function tx(english: string): string {
  if (lang === "en") return english;
  return DATA[lang][english] ?? english;
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => lang,
  );
}

/** Re-renders on language change; returns the shared t(). */
export function useT() {
  useLang();
  return t;
}

export const unit = (u: "kg" | "min") => t(u === "kg" ? "u.kg" : "u.min");
export const limName = (l: "weight" | "time") => t(l === "weight" ? "lim.weight" : "lim.time");

/** A key built at run time (scenario ids); falls back when the dictionary lacks it. */
export function tk(key: string, fallback: string, vars?: Vars): string {
  return key in en ? t(key as Key, vars) : fallback;
}
