import { allocate, assertPaisa, type Paisa } from "./money";

/**
 * Receiving with bonus stock (Master §1 workflow 2).
 * Bonus (free) units lower the effective unit cost; they are never revenue.
 * Example: 10 paid boxes at PKR 1,000 + 1 free box => PKR 10,000 across 11 boxes.
 */
export interface ReceiptLineInput {
  packId: string;
  batch: string;
  expiry: string;
  paidQty: number;
  bonusQty: number;
  /** Price per paid pack on the supplier invoice, in paisa. */
  unitPrice: Paisa;
  /** Base units per pack (e.g. 100 tablets per box), used for per-unit cost. */
  basePerPack: number;
}

export interface CostedReceiptLine extends ReceiptLineInput {
  lineCost: Paisa;
  totalPacks: number;
  totalBaseUnits: number;
  /** Effective cost per base unit, rounded half-up; for margin reports only. */
  unitCostPerBase: Paisa;
}

export function costReceiptLine(l: ReceiptLineInput): CostedReceiptLine {
  for (const [k, v] of [["paidQty", l.paidQty], ["bonusQty", l.bonusQty], ["basePerPack", l.basePerPack]] as const) {
    if (!Number.isSafeInteger(v) || v < 0) throw new Error(`${k} must be a whole number ≥ 0`);
  }
  if (l.basePerPack === 0) throw new Error("basePerPack must be > 0");
  assertPaisa(l.unitPrice, "unitPrice");
  const totalPacks = l.paidQty + l.bonusQty;
  if (totalPacks === 0) throw new Error("receive at least one pack");
  const lineCost = l.paidQty * l.unitPrice;
  const totalBaseUnits = totalPacks * l.basePerPack;
  const unitCostPerBase = Math.floor((lineCost * 2 + totalBaseUnits) / (totalBaseUnits * 2));
  return { ...l, lineCost, totalPacks, totalBaseUnits, unitCostPerBase };
}

/** Spread extra charges (freight, etc.) across lines by line cost, exactly to the paisa. */
export function allocateLandedCost(lines: readonly CostedReceiptLine[], charges: Paisa): Paisa[] {
  assertPaisa(charges, "charges");
  if (charges === 0) return lines.map(() => 0);
  const weights = lines.map((l) => l.lineCost);
  return weights.every((w) => w === 0) ? allocate(charges, lines.map(() => 1)) : allocate(charges, weights);
}

/** Lines with freight/charges folded into the per-unit cost (landed cost). */
export function applyLandedCost(lines: readonly CostedReceiptLine[], charges: Paisa): (CostedReceiptLine & { landedCharge: Paisa })[] {
  const parts = allocateLandedCost(lines, charges);
  return lines.map((l, i) => {
    const landedCharge = parts[i]!;
    const total = l.lineCost + landedCharge;
    return { ...l, landedCharge, unitCostPerBase: Math.floor((total * 2 + l.totalBaseUnits) / (l.totalBaseUnits * 2)) };
  });
}

export interface MatchLine {
  packId: string;
  ordered: number;
  received: number;
  invoiced: number;
  orderedPrice: Paisa;
  invoicedPrice: Paisa;
}

export type MatchIssue =
  | { packId: string; kind: "short_received"; quantity: number }
  | { packId: string; kind: "over_received"; quantity: number }
  | { packId: string; kind: "invoiced_not_received"; quantity: number }
  | { packId: string; kind: "price_changed"; ordered: Paisa; invoiced: Paisa };

/** Three-way match: purchase order vs goods received vs supplier invoice. */
export function threeWayMatch(lines: readonly MatchLine[]): MatchIssue[] {
  const issues: MatchIssue[] = [];
  for (const l of lines) {
    if (l.received < l.ordered) issues.push({ packId: l.packId, kind: "short_received", quantity: l.ordered - l.received });
    if (l.received > l.ordered) issues.push({ packId: l.packId, kind: "over_received", quantity: l.received - l.ordered });
    if (l.invoiced > l.received) issues.push({ packId: l.packId, kind: "invoiced_not_received", quantity: l.invoiced - l.received });
    if (l.invoicedPrice !== l.orderedPrice) issues.push({ packId: l.packId, kind: "price_changed", ordered: l.orderedPrice, invoiced: l.invoicedPrice });
  }
  return issues;
}
