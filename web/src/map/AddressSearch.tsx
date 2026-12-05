// Offline address search for the street map: streets, house addresses and places from
// assets/street/addresses.json (OpenStreetMap), loaded on first focus so the street-map chunk
// stays small. Matching folds Latin and Cyrillic (Kazakh, Russian, Azerbaijani, Turkish letters)
// to one plain Latin skeleton, so "uly dala" finds "Ұлы Дала даңғылы" and "Heydar Aliyev 14"
// finds the house. A picked point only places things on the street map; plans use the rows.
import { Popover } from "radix-ui";
import { House, Landmark, LoaderCircle, Search, Signpost, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useLang, useT, type Lang } from "@/i18n";
import { cn } from "@/lib/utils";
import { usePortalTarget } from "./SetupPanel";

export type PickKind = "street" | "address" | "place";
export interface AddressPick {
  lat: number;
  lng: number;
  label: string;
  kind: PickKind;
}

// ------------------------------------------------------------------ folding

const CHARS: Record<string, string> = {
  а: "a", ә: "a", б: "b", в: "v", г: "g", ғ: "g", д: "d", е: "e", ё: "e", ж: "j", з: "z", и: "i", й: "y", і: "i",
  к: "k", қ: "k", л: "l", м: "m", н: "n", ң: "n", о: "o", ө: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ұ: "u",
  ү: "u", ф: "f", х: "h", һ: "h", ц: "c", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  ə: "a", ı: "i", ğ: "g", ş: "sh", ç: "ch", ö: "o", ü: "u", ǵ: "g", ń: "n", ó: "o", ú: "u", q: "k", w: "v", x: "h",
};

/** Lower case, Cyrillic to Latin, accents off, then the spellings that differ between
 *  transliterations made equal: kh/x = h, zh = j, ts = c; y dropped (Aliyev = Алиев, Ұлы = uly);
 *  doubled letters single. Words separated by single spaces. */
function fold(s: string): string {
  let out = "";
  for (const ch of s.toLowerCase()) out += CHARS[ch] ?? ch;
  return out
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/kh/g, "h")
    .replace(/zh/g, "j")
    .replace(/ts/g, "c")
    .replace(/y/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/([a-z])\1+/g, "$1")
    .trim();
}

const words = (s: string) => fold(s).split(" ").filter(Boolean);

// street-type words a query may carry ("Heydar Aliyev street"): ignored when other words remain
const STOP = new Set(
  [
    "street", "st", "str", "avenue", "ave", "av", "road", "lane", "prospekt", "prospect", "prospekti", "pr", "ulitsa", "ulica",
    "улица", "көшесі", "көше", "даңғылы", "проспект", "переулок", "тұйық", "проезд", "küçəsi", "küçə", "prospekti", "caddesi",
    "cadde", "cd", "sokak", "sokağı", "sk", "bulvar", "bulvarı", "бульвар", "kosesi", "koshesi", "dangyly",
  ].flatMap(words),
);

// ------------------------------------------------------------------ index

type LL = [number, number];
interface Raw {
  streets: { names: string[]; lines: LL[][] }[];
  addresses: { street: string; no: string; at: LL; names?: string[] }[];
  places: { names: string[]; at: LL }[];
}

interface Street {
  names: string[];
  words: string[];
  at: LL;
  lines: LL[][];
}
interface Address {
  street: string;
  streetNames: string[]; // the address's street name + the names of the street it belongs to
  streetWords: string[];
  no: string;
  names: string[];
  nameWords: string[];
  at: LL;
}
interface Place {
  names: string[];
  words: string[];
  at: LL;
  near: number; // index of the nearest street, -1 if none
}
interface Index {
  streets: Street[];
  addresses: Address[];
  places: Place[];
}

const KX = 111_320 * Math.cos((51.09 * Math.PI) / 180);
const KY = 110_574;
const metres = (a: LL, b: LL) => Math.hypot((a[1] - b[1]) * KX, (a[0] - b[0]) * KY);

/** The point half-way along the street's longest line. */
function middle(lines: LL[][]): LL {
  let best: LL[] = lines[0] ?? [];
  let bestLen = -1;
  for (const l of lines) {
    let len = 0;
    for (let i = 1; i < l.length; i++) len += metres(l[i - 1], l[i]);
    if (len > bestLen) [best, bestLen] = [l, len];
  }
  if (best.length < 2) return best[0] ?? [0, 0];
  let left = bestLen / 2;
  for (let i = 1; i < best.length; i++) {
    const d = metres(best[i - 1], best[i]);
    if (d >= left && d > 0) {
      const k = left / d;
      return [best[i - 1][0] + (best[i][0] - best[i - 1][0]) * k, best[i - 1][1] + (best[i][1] - best[i - 1][1]) * k];
    }
    left -= d;
  }
  return best[best.length - 1];
}

const wordHits = (q: string, w: string) => w === q || w.startsWith(q);

function build(raw: Raw): Index {
  const streets: Street[] = raw.streets
    .filter((s) => s.lines.length && s.names.length)
    .map((s) => ({ names: s.names, words: [...new Set(s.names.flatMap(words))], at: middle(s.lines), lines: s.lines }));
  const streetOf = (name: string): Street | undefined => {
    const own = words(name).filter((w) => !STOP.has(w));
    if (!own.length) return undefined;
    return streets.find((s) => s.names.some((n) => own.every((w) => words(n).some((x) => wordHits(w, x) || (x.length >= 4 && w.startsWith(x))))));
  };
  const addresses: Address[] = raw.addresses.map((a) => {
    const s = streetOf(a.street);
    const streetNames = [a.street, ...(s?.names ?? [])];
    const names = a.names ?? [];
    return { street: a.street, streetNames, streetWords: [...new Set(streetNames.flatMap(words))], no: a.no, names, nameWords: [...new Set(names.flatMap(words))], at: a.at };
  });
  const places: Place[] = raw.places.map((p) => {
    let near = -1;
    let d = Infinity;
    streets.forEach((s, i) => {
      for (const l of s.lines)
        for (const pt of l) {
          const m = metres(pt, p.at);
          if (m < d) [d, near] = [m, i];
        }
    });
    return { names: p.names, words: [...new Set(p.names.flatMap(words))], at: p.at, near: d < 400 ? near : -1 };
  });
  return { streets, addresses, places };
}

let loading: Promise<Index> | null = null;
function loadIndex(): Promise<Index> {
  loading ??= import("@/assets/street/addresses.json").then((m) => build((m.default ?? m) as unknown as Raw));
  loading.catch(() => (loading = null)); // a failed chunk load may be retried on the next focus
  return loading;
}

// ------------------------------------------------------------------ matching

interface Query {
  text: string[]; // folded words
  nums: string[]; // house-number-like tokens as typed (lower case), e.g. "14", "29/2", "5a"
}

function parse(q: string): Query {
  const nums: string[] = [];
  const text: string[] = [];
  for (const raw of q.toLowerCase().split(/[\s,;]+/).filter(Boolean)) {
    if (/^\d[\d/\-a-z\u0400-\u04FF]*$/.test(raw) && raw.length <= 8) nums.push(raw);
    else text.push(...words(raw));
  }
  const kept = text.filter((w) => !STOP.has(w));
  return { text: kept.length || nums.length ? kept : text, nums };
}

/** 3 = a whole word, 2 = start of a word, 1 = loose (inner part of a long word), 0 = no match. */
function tokenScore(q: string, ws: string[]): number {
  let best = 0;
  for (const w of ws) {
    if (w === q) return 3;
    if (w.startsWith(q)) best = Math.max(best, 2);
    else if (q.length >= 3 && w.includes(q)) best = Math.max(best, 1);
  }
  return best;
}

/** All tokens must match; the sum of their scores, or 0. */
function allScore(tokens: string[], ws: string[]): number {
  let sum = 0;
  for (const tk of tokens) {
    const s = tokenScore(tk, ws);
    if (!s) return 0;
    sum += s;
  }
  return sum;
}

const isKazakh = (s: string) => /[әғқңөұүһі]/i.test(s);
const isCyrillic = (s: string) => /[Ѐ-ӿ]/.test(s);

/** The name to show in the UI language: kk prefers the Kazakh name, az/tr/en a Latin one. */
function bestName(names: string[], lang: Lang): string {
  const pick = lang === "kk" ? (names.find(isKazakh) ?? names.find(isCyrillic)) : names.find((n) => !isCyrillic(n) && /\p{L}/u.test(n));
  return pick ?? names[0] ?? "";
}
const otherName = (names: string[], shown: string) => names.find((n) => n !== shown && fold(n) !== fold(shown)) ?? "";

interface Result extends AddressPick {
  key: string;
  secondary: string;
  score: number;
}

const MAX = 8;

function search(index: Index, q: string, lang: Lang, kindName: (k: PickKind) => string, near: (street: string) => string): Result[] {
  const { text, nums } = parse(q);
  if (!text.length && !nums.length) return [];
  const all = [...text, ...nums.flatMap(words)]; // numbers also match street names like "44-ші көше"
  const out: Result[] = [];

  index.streets.forEach((s, i) => {
    const score = allScore(all, s.words);
    if (!score) return;
    const label = bestName(s.names, lang);
    out.push({ key: `s${i}`, kind: "street", label, secondary: [kindName("street"), otherName(s.names, label)].filter(Boolean).join(" · "), lat: s.at[0], lng: s.at[1], score: score + 0.5 });
  });

  index.addresses.forEach((a, i) => {
    const no = a.no.toLowerCase();
    const numHit = nums.findIndex((n) => no === n || no.startsWith(n));
    const street = bestName(a.streetNames, lang);
    const house = `${street} ${a.no}`;
    if (numHit >= 0) {
      const rest = [...text, ...nums.filter((_, k) => k !== numHit).flatMap(words)];
      const ws = [...a.streetWords, ...a.nameWords];
      const score = rest.length ? allScore(rest, ws) : 1;
      if (!score) return;
      const exact = no === nums[numHit] ? 4 : 2;
      out.push({ key: `a${i}`, kind: "address", label: house, secondary: a.names[0] ? `${a.names[0]}` : kindName("address"), lat: a.at[0], lng: a.at[1], score: score + exact });
    } else if (a.names.length) {
      const score = allScore(all, a.nameWords);
      if (!score) return;
      out.push({ key: `a${i}`, kind: "address", label: bestName(a.names, lang), secondary: house, lat: a.at[0], lng: a.at[1], score });
    }
  });

  index.places.forEach((p, i) => {
    const score = allScore(all, p.words);
    if (!score) return;
    const label = bestName(p.names, lang);
    const where = p.near >= 0 ? near(bestName(index.streets[p.near].names, lang)) : "";
    out.push({ key: `p${i}`, kind: "place", label, secondary: [kindName("place"), where].filter(Boolean).join(" · "), lat: p.at[0], lng: p.at[1], score });
  });

  out.sort((a, b) => b.score - a.score || a.label.length - b.label.length || a.label.localeCompare(b.label));
  // the same name at the same spot twice (several OSM objects): keep one
  const seen = new Set<string>();
  const unique: Result[] = [];
  for (const r of out) {
    const k = `${r.kind}|${r.label}|${r.secondary}`;
    if (seen.has(k)) continue;
    seen.add(k);
    unique.push(r);
    if (unique.length >= MAX) break;
  }
  return unique;
}

// ------------------------------------------------------------------ component

const ICON: Record<PickKind, typeof Signpost> = { street: Signpost, address: House, place: Landmark };

export function AddressSearch({ onPick, placeholder, className }: { onPick: (p: AddressPick) => void; placeholder?: string; className?: string }) {
  const t = useT();
  const lang = useLang();
  const portal = usePortalTarget();
  const id = useId();
  const listId = `${id}-list`;
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [index, setIndex] = useState<Index | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [text, setText] = useState("");
  const [q, setQ] = useState(""); // debounced
  const [open, setOpen] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const load = () => {
    if (index || status === "loading") return;
    setStatus("loading");
    loadIndex().then(
      (ix) => {
        setIndex(ix);
        setStatus("ready");
      },
      () => setStatus("error"),
    );
  };

  useEffect(() => {
    const h = setTimeout(() => setQ(text), 80);
    return () => clearTimeout(h);
  }, [text]);

  const results = useMemo(
    () =>
      index && fold(q).replace(/ /g, "").length >= 2
        ? search(
            index,
            q,
            lang,
            (k) => t(k === "street" ? "as.kind.street" : k === "address" ? "as.kind.address" : "as.kind.place"),
            (street) => t("as.near", { street }),
          )
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, q, lang],
  );

  // the highlighted option follows its result; new results start at the first one
  const found = results.findIndex((r) => r.key === activeKey);
  const active = found >= 0 ? found : results.length ? 0 : -1;
  const setActive = (i: number) => setActiveKey(results[i]?.key ?? null);
  useEffect(() => {
    if (active >= 0) document.getElementById(`${id}-o${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, id]);

  const short = text.trim() !== "" && fold(text).replace(/ /g, "").length < 2;
  const show = open && text.trim() !== "";
  const settled = q === text;

  const pick = (r: Result) => {
    onPick({ lat: r.lat, lng: r.lng, label: r.label, kind: r.kind });
    setText(r.label);
    setQ(r.label);
    setOpen(false);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      if (!results.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive(active < 0 ? (step > 0 ? 0 : results.length - 1) : (active + step + results.length) % results.length);
    } else if (e.key === "Enter") {
      if (show && results.length) {
        e.preventDefault();
        pick(results[Math.max(0, active)]);
      }
    } else if (e.key === "Escape") {
      if (show) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      } else if (text) {
        e.preventDefault();
        e.stopPropagation();
        setText("");
        setQ("");
      }
      // empty and closed: let Escape reach the parent (it closes the card)
    }
  };

  const message =
    status === "error"
      ? t("as.error")
      : status !== "ready" || !settled
        ? t("as.loading")
        : short
          ? t("as.short")
          : results.length
            ? ""
            : t("as.empty");

  return (
    <Popover.Root open={show} onOpenChange={(o) => !o && setOpen(false)}>
      <Popover.Anchor asChild>
        <div ref={anchor} className={cn("relative min-w-0", className)} data-address-search>
          <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-label={t("as.label")}
            aria-expanded={show}
            aria-controls={show && results.length ? listId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={show && active >= 0 && results[active] ? `${id}-o${active}` : undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder={placeholder ?? t("as.placeholder")}
            value={text}
            onFocus={() => {
              load();
              setOpen(true);
            }}
            onBlur={() => setOpen(false)}
            onChange={(e) => {
              load();
              setText(e.target.value);
              setOpen(true);
            }}
            onKeyDown={onKey}
            className="as-input"
            data-address-input
          />
          {status === "loading" && text ? (
            <LoaderCircle className="absolute top-1/2 right-2 size-3.5 -translate-y-1/2 animate-spin text-muted motion-reduce:animate-none" aria-hidden />
          ) : (
            text && (
              <button
                type="button"
                className="as-clear"
                aria-label={t("as.clear")}
                title={t("as.clear")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setText("");
                  setQ("");
                  input.current?.focus();
                }}
              >
                <X className="size-3.5" />
              </button>
            )
          )}
        </div>
      </Popover.Anchor>
      <span className="sr-only" aria-live="polite">
        {show && settled && status === "ready" && !short ? (results.length ? t("as.count", { n: results.length }) : t("as.empty")) : ""}
      </span>
      <Popover.Portal container={portal}>
        <Popover.Content
          role="presentation"
          side="bottom"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            if (anchor.current?.contains(e.target as Node)) e.preventDefault();
          }}
          className="as-pop z-[80] scroll-thin"
          data-address-results
        >
          {message ? (
            <p className="px-2.5 py-2 text-[12px] text-muted">{message}</p>
          ) : (
            <ul id={listId} role="listbox" aria-label={t("as.label")} className="py-1">
              {results.map((r, i) => {
                const Icon = ICON[r.kind];
                return (
                  <li
                    key={r.key}
                    id={`${id}-o${i}`}
                    role="option"
                    aria-selected={i === active}
                    data-kind={r.kind}
                    className="as-opt"
                    onMouseDown={(e) => e.preventDefault()} // keep the focus in the input
                    onMouseMove={() => i !== active && setActive(i)}
                    onClick={() => pick(r)}
                  >
                    <span className="as-ico" data-kind={r.kind} aria-hidden>
                      <Icon className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium text-ink">{r.label}</span>
                      {r.secondary && <span className="block truncate text-[11px] text-muted">{r.secondary}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="border-t border-line px-2.5 py-1 text-[10.5px] text-faint">{t("as.source")}</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
