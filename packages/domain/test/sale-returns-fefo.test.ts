import { describe, expect, it } from "vitest";
import {
  closeShift,
  expiryBucket,
  expiryFromMonth,
  priceSale,
  proposeFefo,
  quoteReturn,
  settle,
  SaleError,
  type LineSnapshot,
  type Lot,
} from "../src/index";

const PANADOL: LineSnapshot = {
  packId: "pack-1",
  name: "Example Paracetamol",
  strength: "500 mg",
  form: "tablet",
  packPrice: 30_000, // PKR 300 per box of 10x10
  conversion: {
    version: 1,
    levels: [
      { unit: "box", key: "b", contains: 10, sellable: true },
      { unit: "strip", key: "s", contains: 10, sellable: true },
      { unit: "tablet", key: "t", sellable: true },
    ],
  },
};

describe("sale pricing", () => {
  it("prices mixed units proportionally from the pack price", () => {
    const sale = priceSale([{ snapshot: PANADOL, quantity: { box: 1, strip: 2, tablet: 3 } }]);
    expect(sale.lines[0]!.baseQuantity).toBe(123);
    expect(sale.total).toBe(36_900); // 123/100 * 300 = 369
  });

  it("applies line discounts in basis points", () => {
    const sale = priceSale([{ snapshot: PANADOL, quantity: { box: 1 }, discountBp: 500 }]);
    expect(sale.discount).toBe(1_500);
    expect(sale.total).toBe(28_500);
  });

  it("blocks scheduled medicines until the register exists (Module 17)", () => {
    const scheduled = { ...PANADOL, scheduleClass: "schedule-B" };
    expect(() => priceSale([{ snapshot: scheduled, quantity: { strip: 1 } }])).toThrow(SaleError);
  });
});

describe("tenders", () => {
  it("gives change only from cash", () => {
    expect(settle(36_900, [{ kind: "cash", amount: 50_000 }]).change).toBe(13_100);
    expect(() => settle(10_000, [{ kind: "raast_qr", amount: 12_000, verified: false }])).toThrow(/cannot exceed/);
  });

  it("tracks unverified QR for the shift close", () => {
    const paid = settle(10_000, [
      { kind: "raast_qr", amount: 6_000, verified: false },
      { kind: "cash", amount: 4_000 },
    ]);
    expect(paid.unverifiedQr).toBe(6_000);
    expect(paid.change).toBe(0);
  });

  it("enforces credit limits unless a named approver overrides", () => {
    const acct = { customerId: "c1", balance: 90_000, limit: 100_000 };
    const credit = [{ kind: "credit" as const, amount: 20_000, customerId: "c1" }];
    expect(() => settle(20_000, credit, acct)).toThrow(/credit limit/);
    expect(settle(20_000, credit, acct, { creditOverrideBy: "owner-1" }).change).toBe(0);
    expect(() => settle(20_000, credit)).toThrow(/identified customer/);
  });

  it("rejects underpayment", () => {
    expect(() => settle(10_000, [{ kind: "cash", amount: 9_999 }])).toThrow(/less than/);
  });
});

describe("returns", () => {
  it("partial returns never exceed the sold quantity and refunds sum exactly", () => {
    const line = { lineId: "l1", baseQuantity: 3, net: 10_000 };
    const r1 = quoteReturn(line, [], 1);
    const r2 = quoteReturn(line, [r1], 1);
    const r3 = quoteReturn(line, [r1, r2], 1);
    expect(r1.refund + r2.refund + r3.refund).toBe(10_000);
    expect(r3.remainingReturnable).toBe(0);
    expect(r1.destination).toBe("quarantine");
    expect(() => quoteReturn(line, [r1, r2, r3], 1)).toThrow(/only 0/);
  });

  it("one-strip return from a mixed sale refunds 10 tablets' worth", () => {
    const line = { lineId: "l1", baseQuantity: 123, net: 36_900 };
    expect(quoteReturn(line, [], 10).refund).toBe(3_000);
  });
});

describe("FEFO", () => {
  const lots: Lot[] = [
    { id: "a", batch: "B-LATE", expiry: "2028-06-30", available: 50, status: "eligible" },
    { id: "b", batch: "B-SOON", expiry: "2027-01-31", available: 20, status: "eligible" },
    { id: "c", batch: "B-OLD", expiry: "2026-11-30", available: 99, status: "eligible" },
    { id: "d", batch: "B-RECALL", expiry: "2026-12-31", available: 99, status: "recalled" },
  ];

  it("proposes earliest eligible expiry first and explains skipped lots", () => {
    const r = proposeFefo(lots, 30, "2026-12-04");
    expect(r.allocations.map((a) => [a.batch, a.quantity])).toEqual([
      ["B-SOON", 20],
      ["B-LATE", 10],
    ]);
    expect(r.shortfall).toBe(0);
    expect(r.skipped.map((s) => s.reason).sort()).toEqual(["expired", "recalled"]);
  });

  it("reports shortfall instead of inventing stock", () => {
    expect(proposeFefo(lots, 100, "2026-12-04").shortfall).toBe(30);
  });

  it("reads printed month expiry as the last day of that month", () => {
    expect(expiryFromMonth("12/2027")).toBe("2027-12-31");
    expect(expiryFromMonth("2028-02")).toBe("2028-02-29");
  });

  it("buckets expiry for the 30/60/90 view", () => {
    expect(expiryBucket("2026-12-01", "2026-12-04")).toBe("expired");
    expect(expiryBucket("2027-01-03", "2026-12-04")).toBe("30");
    expect(expiryBucket("2027-02-01", "2026-12-04")).toBe("60");
    expect(expiryBucket("2027-03-01", "2026-12-04")).toBe("90");
    expect(expiryBucket("2027-06-01", "2026-12-04")).toBe("later");
  });
});

describe("shift close", () => {
  it("computes variance and demands a reason", () => {
    const close = closeShift({
      openingFloat: 500_000,
      cashSales: 1_200_000,
      cashRefunds: 10_000,
      cashPayouts: 0,
      countedCash: 1_565_000,
      qrTotal: 300_000,
      qrUnverified: 50_000,
      creditGiven: 20_000,
    });
    expect(close.expectedCash).toBe(1_690_000);
    expect(close.variance).toBe(-125_000);
    expect(close.canClose()).toBe(false);
    expect(close.canClose("Paid supplier from till, slip attached")).toBe(true);
  });
});

describe("SaleError codes", () => {
  it("exposes a machine-readable code", () => {
    try {
      priceSale([]);
    } catch (e) {
      expect((e as SaleError).code).toBe("empty-sale");
    }
  });
});
