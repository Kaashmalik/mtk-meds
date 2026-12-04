/**
 * Pack conversions: box -> strip -> tablet (or any chain of levels).
 * Conversions are versioned and must be snapshotted on every sale line.
 * Example: box = 10 strips, strip = 10 tablets -> "1b 2s 3t" = 123 tablets.
 */

export interface PackLevel {
  /** Unit code, e.g. "box", "strip", "tablet". */
  unit: string;
  /** Short key used for fast entry, e.g. "b", "s", "t". */
  key: string;
  /** How many of the next (smaller) level this level contains. Omit for the base level. */
  contains?: number;
  /** Whether this unit may be sold loose at the counter. */
  sellable: boolean;
}

export interface PackConversion {
  /** Increment whenever a conversion changes; old sales keep their snapshot. */
  version: number;
  /** Largest level first, base (smallest) level last. */
  levels: readonly PackLevel[];
}

export type Quantity = Readonly<Record<string, number>>;

export class UnitError extends Error {
  override name = "UnitError";
}

export function validateConversion(conv: PackConversion): void {
  if (conv.levels.length === 0) throw new UnitError("conversion needs at least one level");
  const units = new Set<string>();
  const keys = new Set<string>();
  conv.levels.forEach((level, i) => {
    const isBase = i === conv.levels.length - 1;
    if (units.has(level.unit) || keys.has(level.key)) throw new UnitError(`duplicate unit ${level.unit}`);
    units.add(level.unit);
    keys.add(level.key);
    if (isBase && level.contains !== undefined) throw new UnitError("base level must not define contains");
    if (!isBase && (!Number.isSafeInteger(level.contains) || (level.contains ?? 0) < 1)) {
      throw new UnitError(`${level.unit} must contain a positive whole number of the next level`);
    }
  });
}

/** Number of base units in one of the given unit. */
export function baseUnitsPer(conv: PackConversion, unit: string): number {
  validateConversion(conv);
  const idx = conv.levels.findIndex((l) => l.unit === unit);
  if (idx < 0) throw new UnitError(`unknown unit "${unit}"`);
  let factor = 1;
  for (let i = idx; i < conv.levels.length - 1; i++) factor *= conv.levels[i]!.contains!;
  return factor;
}

export function baseUnit(conv: PackConversion): string {
  return conv.levels[conv.levels.length - 1]!.unit;
}

/** Convert a mixed quantity to base units; rejects unsellable units and fractions. */
export function toBaseUnits(conv: PackConversion, qty: Quantity, opts: { requireSellable?: boolean } = {}): number {
  let total = 0;
  for (const [unit, n] of Object.entries(qty)) {
    if (!Number.isSafeInteger(n) || n < 0) throw new UnitError(`quantity for ${unit} must be a whole number ≥ 0`);
    if (n === 0) continue;
    const level = conv.levels.find((l) => l.unit === unit);
    if (!level) throw new UnitError(`unknown unit "${unit}"`);
    if (opts.requireSellable && !level.sellable) throw new UnitError(`${unit} is not a permitted sale unit`);
    total += n * baseUnitsPer(conv, unit);
  }
  return total;
}

/** Break base units into the largest whole levels, e.g. 123 -> 1 box, 2 strips, 3 tablets. */
export function fromBaseUnits(conv: PackConversion, base: number): Record<string, number> {
  if (!Number.isSafeInteger(base) || base < 0) throw new UnitError("base quantity must be a whole number ≥ 0");
  const out: Record<string, number> = {};
  let left = base;
  for (const level of conv.levels) {
    const per = baseUnitsPer(conv, level.unit);
    const n = Math.floor(left / per);
    if (n > 0) out[level.unit] = n;
    left -= n * per;
  }
  return out;
}

/**
 * Parse fast counter entry such as "1b 2s 3t", "2s", "1b2s" or a plain "3"
 * (plain numbers use `defaultUnit`). Keys come from the conversion levels.
 */
export function parseQuantity(conv: PackConversion, input: string, defaultUnit: string): Quantity {
  const text = input.trim().toLowerCase();
  if (text === "") throw new UnitError("enter a quantity");
  if (/^\d+$/.test(text)) {
    if (!conv.levels.some((l) => l.unit === defaultUnit)) throw new UnitError(`unknown unit "${defaultUnit}"`);
    return { [defaultUnit]: Number(text) };
  }
  const out: Record<string, number> = {};
  const re = /(\d+)\s*([a-z]+)\s*/gy;
  let consumed = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const [whole, n, key] = m;
    const level = conv.levels.find((l) => l.key === key || l.unit === key);
    if (!level) throw new UnitError(`unknown unit "${key}"`);
    out[level.unit] = (out[level.unit] ?? 0) + Number(n);
    consumed += whole.length;
  }
  if (consumed !== text.length) throw new UnitError(`could not read quantity "${input}"`);
  return out;
}

const IRREGULAR_PLURALS: Record<string, string> = { box: "boxes", pouch: "pouches", sachet: "sachets", piece: "pieces", each: "each" };

/** "1 box", "2 boxes", "1 strip", "20 tablets". English labels; Urdu UI uses its own strings. */
export function unitLabel(unit: string, n: number): string {
  if (n === 1) return unit;
  if (IRREGULAR_PLURALS[unit]) return IRREGULAR_PLURALS[unit]!;
  return /(s|x|z|ch|sh)$/.test(unit) ? `${unit}es` : `${unit}s`;
}
