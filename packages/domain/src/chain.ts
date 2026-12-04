/**
 * Replenishment for chains (Phase 6). Average daily demand over 28 days, covered
 * for lead time + review period, plus safety stock. Suggests moving surplus from
 * a sister branch before buying from a supplier.
 */
export interface ReplenishmentRow { branchId: string; packId: string; brand: string; strength: string; onHand: number; sold28d: number }
export interface ReplenishmentPolicy { leadTimeDays: number; reviewDays: number; safetyDays: number }
export const DEFAULT_REPLENISHMENT: ReplenishmentPolicy = Object.freeze({ leadTimeDays: 3, reviewDays: 7, safetyDays: 4 });

export interface Suggestion {
  branchId: string; packId: string; brand: string; strength: string; need: number;
  /** Sister branch that can spare stock without going below its own target, if any. */
  fromBranchId: string | null; transferQty: number; buyQty: number;
}

export function targetStock(sold28d: number, p: ReplenishmentPolicy = DEFAULT_REPLENISHMENT): number {
  const daily = Math.max(0, sold28d) / 28;
  return Math.ceil(daily * (p.leadTimeDays + p.reviewDays + p.safetyDays));
}

export function replenishmentSuggestions(rows: readonly ReplenishmentRow[], p: ReplenishmentPolicy = DEFAULT_REPLENISHMENT): Suggestion[] {
  const spare = new Map<string, number>(); // `${branch}|${pack}` → units above target
  for (const r of rows) spare.set(`${r.branchId}|${r.packId}`, Math.max(0, r.onHand - targetStock(r.sold28d, p)));
  const out: Suggestion[] = [];
  for (const r of rows) {
    const need = targetStock(r.sold28d, p) - r.onHand;
    if (need <= 0 || r.sold28d === 0) continue;
    const donors = rows
      .filter((d) => d.packId === r.packId && d.branchId !== r.branchId && (spare.get(`${d.branchId}|${d.packId}`) ?? 0) > 0)
      .sort((a, b) => (spare.get(`${b.branchId}|${b.packId}`) ?? 0) - (spare.get(`${a.branchId}|${a.packId}`) ?? 0));
    const donor = donors[0];
    const can = donor ? Math.min(need, spare.get(`${donor.branchId}|${donor.packId}`) ?? 0) : 0;
    if (donor && can > 0) spare.set(`${donor.branchId}|${donor.packId}`, (spare.get(`${donor.branchId}|${donor.packId}`) ?? 0) - can);
    out.push({ branchId: r.branchId, packId: r.packId, brand: r.brand, strength: r.strength, need, fromBranchId: can > 0 ? donor!.branchId : null, transferQty: can, buyQty: need - can });
  }
  return out.sort((a, b) => b.need - a.need);
}

// ---------------------------------------------------------------------------
// Sign-in rate limiting (fixed window per key; in-memory, per server instance)
// ---------------------------------------------------------------------------

export class RateLimiter {
  private hits = new Map<string, { start: number; count: number }>();
  constructor(private readonly limit: number, private readonly windowMs: number, private readonly now: () => number = Date.now) {}

  /** True if this attempt is allowed. Old windows are dropped so memory stays bounded. */
  attempt(key: string): boolean {
    const t = this.now();
    const h = this.hits.get(key);
    if (!h || t - h.start >= this.windowMs) {
      if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (t - v.start >= this.windowMs) this.hits.delete(k);
      this.hits.set(key, { start: t, count: 1 });
      return true;
    }
    h.count++;
    return h.count <= this.limit;
  }

  retryAfterSeconds(key: string): number {
    const h = this.hits.get(key);
    return h ? Math.max(1, Math.ceil((h.start + this.windowMs - this.now()) / 1000)) : 0;
  }
}
