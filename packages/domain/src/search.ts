/**
 * Offline counter search (gap analysis §2.6).
 * Ranking: exact code > exact brand > reviewed alias > prefix > phonetic > fuzzy.
 * Only a single exact-code hit may be auto-selected; everything else needs an
 * explicit choice of the exact pack.
 */

export interface SearchItem {
  id: string;
  brand: string;
  strength: string;
  form: string;
  ingredients: readonly string[];
  /** GTINs and local codes, kept as strings (leading zeros matter). */
  codes: readonly string[];
  /** Steward-reviewed aliases, including Roman Urdu spellings. */
  aliases: readonly string[];
}

export type MatchKind = "code" | "exact" | "alias" | "prefix" | "phonetic" | "fuzzy";

export interface SearchHit<T extends SearchItem = SearchItem> {
  item: T;
  kind: MatchKind;
}

export interface SearchResult<T extends SearchItem = SearchItem> {
  hits: SearchHit<T>[];
  /** Set only when it is safe to add without a choice: one exact-code hit. */
  autoSelect: T | null;
}

const RANK: Record<MatchKind, number> = { code: 0, exact: 1, alias: 2, prefix: 3, phonetic: 4, fuzzy: 5 };

export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Consonant skeleton for Roman Urdu / phonetic typing, e.g.
 * "augmentin" ~ "agmantin", "brufen" ~ "brufin", "panadol" ~ "pinadol".
 */
export function phoneticKey(word: string): string {
  const w = normalize(word)
    .replace(/[^a-z]/g, "")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/q/g, "k")
    .replace(/c(?=[aou]|$)/g, "k")
    .replace(/c/g, "s")
    .replace(/w/g, "v")
    .replace(/x/g, "ks")
    .replace(/(?<=[a-z])h/g, "")
    .replace(/(.)\1+/g, "$1");
  if (w === "") return "";
  return w[0] + w.slice(1).replace(/[aeiouy]/g, "");
}

/** Optimal-string-alignment distance (Damerau-Levenshtein with adjacent swaps). */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  }
  return d[a.length]![b.length]!;
}

function fuzzyLimit(len: number): number {
  return len <= 4 ? 0 : len <= 7 ? 1 : 2;
}

function classify(item: SearchItem, name: string): MatchKind | null {
  const brand = normalize(item.brand);
  const ingredients = item.ingredients.map(normalize);
  if (brand === name) return "exact";
  if (item.aliases.some((a) => normalize(a) === name)) return "alias";
  if (brand.startsWith(name) || ingredients.some((i) => i.startsWith(name))) return "prefix";
  const key = phoneticKey(name);
  if (key.length >= 3 && [brand, ...ingredients, ...item.aliases.map(normalize)].some((n) => phoneticKey(n) === key)) {
    return "phonetic";
  }
  const limit = fuzzyLimit(name.length);
  if (limit > 0 && [brand, ...ingredients].some((n) => editDistance(n.slice(0, name.length + limit), name) <= limit)) {
    return "fuzzy";
  }
  return null;
}

export function search<T extends SearchItem>(items: readonly T[], query: string, limit = 20): SearchResult<T> {
  const raw = query.trim();
  if (raw === "") return { hits: [], autoSelect: null };

  if (/^\d{4,}$/.test(raw)) {
    const hits = items.filter((i) => i.codes.includes(raw)).map((item) => ({ item, kind: "code" as const }));
    if (hits.length > 0) return { hits, autoSelect: hits.length === 1 ? hits[0]!.item : null };
  }

  const tokens = normalize(raw).split(" ");
  const strengthTokens = tokens.filter((t) => /\d/.test(t));
  const name = tokens.filter((t) => !/\d/.test(t)).join(" ");
  const hits: SearchHit<T>[] = [];
  for (const item of items) {
    const strength = normalize(item.strength).replace(/\s/g, "");
    if (strengthTokens.some((t) => !strength.includes(t))) continue;
    const kind = name === "" ? "prefix" : classify(item, name);
    if (kind) hits.push({ item, kind });
  }
  hits.sort((a, b) => RANK[a.kind] - RANK[b.kind] || a.item.brand.localeCompare(b.item.brand) || a.item.strength.localeCompare(b.item.strength));
  return { hits: hits.slice(0, limit), autoSelect: null };
}
