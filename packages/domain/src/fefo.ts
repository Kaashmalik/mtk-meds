/**
 * First-Expiry-First-Out batch proposal over ELIGIBLE lots only.
 * FEFO proposes physical stock; staff still verify the batch in hand.
 * It does not decide the accounting cost method.
 */

export type LotStatus = "eligible" | "quarantined" | "recalled" | "hold";

export interface Lot {
  id: string;
  batch: string;
  /** Last valid day, ISO date "YYYY-MM-DD". A printed "12/2027" means 2027-12-31. */
  expiry: string;
  /** Available quantity in base units. */
  available: number;
  status: LotStatus;
}

export interface LotAllocation {
  lotId: string;
  batch: string;
  expiry: string;
  quantity: number;
}

export type BlockReason = "expired" | "quarantined" | "recalled" | "hold" | "short-dated";

export interface FefoResult {
  allocations: LotAllocation[];
  /** Base units that could not be covered by eligible stock. */
  shortfall: number;
  /** Lots skipped and why, so the UI can explain instead of silently hiding stock. */
  skipped: { lotId: string; batch: string; reason: BlockReason }[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Convert a printed month expiry ("12/2027" or "2027-12") to its last valid day. */
export function expiryFromMonth(input: string): string {
  const m = /^(\d{1,2})\/(\d{4})$/.exec(input.trim()) ?? null;
  const n = /^(\d{4})-(\d{1,2})$/.exec(input.trim()) ?? null;
  const [year, month] = m ? [Number(m[2]), Number(m[1])] : n ? [Number(n[1]), Number(n[2])] : [NaN, NaN];
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Unrecognised expiry "${input}"`);
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
}

export function addDays(isoDate: string, days: number): string {
  if (!ISO_DATE.test(isoDate)) throw new Error(`Expected YYYY-MM-DD, got "${isoDate}"`);
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

/** Why a lot cannot be sold today, or null if it is eligible. */
export function blockReason(lot: Lot, today: string, minShelfDays = 0): BlockReason | null {
  if (lot.status !== "eligible") return lot.status;
  if (lot.expiry < today) return "expired";
  if (daysBetween(today, lot.expiry) < minShelfDays) return "short-dated";
  return null;
}

export function proposeFefo(lots: readonly Lot[], quantity: number, today: string, minShelfDays = 0): FefoResult {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new Error("quantity must be a positive whole number");
  if (!ISO_DATE.test(today)) throw new Error(`Expected YYYY-MM-DD, got "${today}"`);

  const skipped: FefoResult["skipped"] = [];
  const eligible: Lot[] = [];
  for (const lot of lots) {
    const reason = blockReason(lot, today, minShelfDays);
    if (reason) skipped.push({ lotId: lot.id, batch: lot.batch, reason });
    else if (lot.available > 0) eligible.push(lot);
  }
  eligible.sort((a, b) => (a.expiry === b.expiry ? a.batch.localeCompare(b.batch) : a.expiry < b.expiry ? -1 : 1));

  const allocations: LotAllocation[] = [];
  let left = quantity;
  for (const lot of eligible) {
    if (left === 0) break;
    const take = Math.min(left, lot.available);
    allocations.push({ lotId: lot.id, batch: lot.batch, expiry: lot.expiry, quantity: take });
    left -= take;
  }
  return { allocations, shortfall: left, skipped };
}

export type ExpiryBucket = "expired" | "30" | "60" | "90" | "later";

/** 30/60/90-day expiry view (gap analysis §1). */
export function expiryBucket(expiry: string, today: string): ExpiryBucket {
  const days = daysBetween(today, expiry);
  if (days < 0) return "expired";
  if (days <= 30) return "30";
  if (days <= 60) return "60";
  if (days <= 90) return "90";
  return "later";
}
