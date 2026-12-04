import { assertPaisa, mulDivRound, percentOf, sum, type Paisa } from "./money";
import { baseUnitsPer, toBaseUnits, type PackConversion, type Quantity } from "./units";

/** Snapshot of everything that priced a line; stored immutably with the sale. */
export interface LineSnapshot {
  packId: string;
  name: string;
  strength: string;
  form: string;
  conversion: PackConversion;
  /** Price of one whole pack (the first/largest level), in paisa. */
  packPrice: Paisa;
  /** Schedule/controlled class, if any. Sale is blocked until Module 17 exists. */
  scheduleClass?: string | undefined;
}

export interface SaleLineInput {
  snapshot: LineSnapshot;
  quantity: Quantity;
  /** Line discount in basis points (1% = 100). */
  discountBp?: number;
}

export interface PricedLine {
  snapshot: LineSnapshot;
  quantity: Quantity;
  baseQuantity: number;
  gross: Paisa;
  discount: Paisa;
  net: Paisa;
}

export class SaleError extends Error {
  override name = "SaleError";
  constructor(
    public readonly code:
      | "empty-sale"
      | "zero-quantity"
      | "scheduled-blocked"
      | "bad-discount"
      | "underpaid"
      | "overpaid-non-cash"
      | "credit-needs-customer"
      | "credit-limit"
      | "bad-tender",
    message: string,
  ) {
    super(message);
  }
}

export function priceLine(input: SaleLineInput, opts: { allowScheduled?: boolean } = {}): PricedLine {
  const { snapshot, quantity } = input;
  if (snapshot.scheduleClass && !opts.allowScheduled) {
    throw new SaleError("scheduled-blocked", `${snapshot.name} is a scheduled medicine and cannot be sold in MTK yet`);
  }
  assertPaisa(snapshot.packPrice, "packPrice");
  const baseQuantity = toBaseUnits(snapshot.conversion, quantity, { requireSellable: true });
  if (baseQuantity === 0) throw new SaleError("zero-quantity", "quantity must be more than zero");
  const perPack = baseUnitsPer(snapshot.conversion, snapshot.conversion.levels[0]!.unit);
  const gross = mulDivRound(snapshot.packPrice, baseQuantity, perPack);
  const bp = input.discountBp ?? 0;
  if (!Number.isSafeInteger(bp) || bp < 0 || bp > 10_000) throw new SaleError("bad-discount", "discount must be 0–100%");
  const discount = percentOf(gross, bp);
  return { snapshot, quantity, baseQuantity, gross, discount, net: gross - discount };
}

export interface SaleTotals {
  lines: PricedLine[];
  gross: Paisa;
  discount: Paisa;
  total: Paisa;
}

export function priceSale(lines: readonly SaleLineInput[], opts: { allowScheduled?: boolean } = {}): SaleTotals {
  if (lines.length === 0) throw new SaleError("empty-sale", "add at least one item");
  const priced = lines.map((l) => priceLine(l, opts));
  const gross = sum(priced.map((l) => l.gross));
  const discount = sum(priced.map((l) => l.discount));
  return { lines: priced, gross, discount, total: gross - discount };
}

export type Tender =
  | { kind: "cash"; amount: Paisa }
  | { kind: "raast_qr"; amount: Paisa; reference?: string | undefined; verified: boolean }
  | { kind: "credit"; amount: Paisa; customerId: string };

export interface CreditAccount {
  customerId: string;
  balance: Paisa;
  limit: Paisa;
}

export interface SettledPayment {
  tenders: Tender[];
  change: Paisa;
  /** QR tenders the cashier has not yet confirmed in the banking app. */
  unverifiedQr: Paisa;
}

/**
 * Validate tenders against the amount due. Only cash may exceed the remaining due
 * (the excess is change). Credit needs a customer and must stay within the limit
 * unless a named approver overrides.
 */
export function settle(
  due: Paisa,
  tenders: readonly Tender[],
  credit?: CreditAccount,
  opts: { creditOverrideBy?: string } = {},
): SettledPayment {
  assertPaisa(due, "due");
  for (const t of tenders) {
    assertPaisa(t.amount, "tender");
    if (t.amount <= 0) throw new SaleError("bad-tender", "each payment must be more than zero");
  }
  const nonCash = sum(tenders.filter((t) => t.kind !== "cash").map((t) => t.amount));
  if (nonCash > due) throw new SaleError("overpaid-non-cash", "QR and credit payments cannot exceed the amount due");
  const cash = sum(tenders.filter((t) => t.kind === "cash").map((t) => t.amount));
  if (nonCash + cash < due) throw new SaleError("underpaid", "payment is less than the amount due");

  const creditTotal = sum(tenders.filter((t) => t.kind === "credit").map((t) => t.amount));
  if (creditTotal > 0) {
    const ids = new Set(tenders.flatMap((t) => (t.kind === "credit" ? [t.customerId] : [])));
    if (!credit || ids.size !== 1 || !ids.has(credit.customerId)) {
      throw new SaleError("credit-needs-customer", "credit sales need one identified customer account");
    }
    if (credit.balance + creditTotal > credit.limit && !opts.creditOverrideBy) {
      throw new SaleError("credit-limit", "this sale would exceed the customer's credit limit");
    }
  }
  const unverifiedQr = sum(tenders.flatMap((t) => (t.kind === "raast_qr" && !t.verified ? [t.amount] : [])));
  return { tenders: [...tenders], change: nonCash + cash - due, unverifiedQr };
}
