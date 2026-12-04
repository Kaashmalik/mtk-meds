/**
 * Money in MTK is always an integer number of paisa (1 PKR = 100 paisa).
 * Rules (D-25): never store floats, round half-up once per line,
 * split amounts with the largest-remainder method so parts always sum exactly.
 */

export type Paisa = number;

export class MoneyError extends Error {
  override name = "MoneyError";
}

export function assertPaisa(value: number, label = "amount"): asserts value is Paisa {
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError(`${label} must be a whole number of paisa, got ${value}`);
  }
}

/** Parse a rupee string such as "1,250.5" or "450" into paisa without float arithmetic. */
export function parseRupees(input: string): Paisa {
  const cleaned = input.trim().replace(/^PKR\s*|^Rs\.?\s*/i, "").replace(/,/g, "");
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) throw new MoneyError(`Not a valid PKR amount: "${input}"`);
  const [, sign, whole = "0", frac = ""] = match;
  const paisa = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  assertPaisa(paisa);
  return sign ? -paisa : paisa;
}

/** Format paisa as "PKR 1,250.00" (LTR token; isolate it in RTL layouts). */
export function formatPKR(paisa: Paisa): string {
  assertPaisa(paisa);
  const negative = paisa < 0;
  const abs = Math.abs(paisa);
  const rupees = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const cents = String(abs % 100).padStart(2, "0");
  return `${negative ? "-" : ""}PKR ${rupees}.${cents}`;
}

/**
 * Multiply an amount by a rational factor numerator/denominator and round half-up
 * (away from zero for negatives). Integer-only, so no float drift.
 */
export function mulDivRound(amount: Paisa, numerator: number, denominator: number): Paisa {
  assertPaisa(amount);
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator <= 0) {
    throw new MoneyError("numerator/denominator must be integers and denominator > 0");
  }
  const product = BigInt(amount) * BigInt(numerator);
  const den = BigInt(denominator);
  const negative = product < 0n;
  const abs = negative ? -product : product;
  const rounded = (abs * 2n + den) / (den * 2n); // half-up on magnitude
  const result = Number(negative ? -rounded : rounded);
  assertPaisa(result);
  return result;
}

/** Percentage expressed in basis points (1% = 100 bp). */
export function percentOf(amount: Paisa, basisPoints: number): Paisa {
  return mulDivRound(amount, basisPoints, 10_000);
}

/**
 * Split `total` across `weights` so that the parts sum exactly to `total`.
 * Largest-remainder method; ties go to the earliest index, so results are deterministic.
 * Example: PKR 100 split three ways -> 33.34 + 33.33 + 33.33.
 */
export function allocate(total: Paisa, weights: readonly number[]): Paisa[] {
  assertPaisa(total);
  if (weights.length === 0) throw new MoneyError("allocate needs at least one weight");
  if (weights.some((w) => !Number.isSafeInteger(w) || w < 0)) {
    throw new MoneyError("weights must be non-negative integers");
  }
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum === 0) throw new MoneyError("weights must not all be zero");

  const sign = total < 0 ? -1 : 1;
  const abs = BigInt(Math.abs(total));
  const bigSum = BigInt(sum);
  const floors = weights.map((w) => (abs * BigInt(w)) / bigSum);
  const remainders = weights.map((w, i) => abs * BigInt(w) - floors[i]! * bigSum);
  let left = Number(abs - floors.reduce((a, b) => a + b, 0n));

  const order = remainders
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  const parts = floors.map(Number);
  for (const { i } of order) {
    if (left === 0) break;
    parts[i] = parts[i]! + 1;
    left -= 1;
  }
  // `|| 0` normalises -0 to 0 so negative splits never produce negative zero.
  return parts.map((p) => p * sign || 0);
}

export function sum(amounts: readonly Paisa[]): Paisa {
  const total = amounts.reduce((a, b) => a + b, 0);
  assertPaisa(total, "sum");
  return total;
}
