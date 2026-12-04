import { describe, expect, it } from "vitest";
import {
  allocateLandedCost,
  canApproveCount,
  canTransition,
  costReceiptLine,
  evaluateCount,
  khataBalance,
  oldestUnpaidDays,
  safetyDataStale,
  severityFor,
  threeWayMatch,
} from "../src/index";

describe("receiving with bonus stock (Master §1 workflow 2)", () => {
  it("10 paid + 1 bonus box at PKR 1,000 costs PKR 10,000 across 11 boxes", () => {
    const l = costReceiptLine({ packId: "p", batch: "B", expiry: "2028-01-31", paidQty: 10, bonusQty: 1, unitPrice: 100_000, basePerPack: 100 });
    expect(l.lineCost).toBe(1_000_000);
    expect(l.totalPacks).toBe(11);
    expect(l.unitCostPerBase).toBe(909); // PKR 10,000 / 1,100 tablets ≈ PKR 9.09
  });

  it("allocates freight exactly by line cost", () => {
    const a = costReceiptLine({ packId: "a", batch: "1", expiry: "2028-01-31", paidQty: 1, bonusQty: 0, unitPrice: 30_000, basePerPack: 10 });
    const b = costReceiptLine({ packId: "b", batch: "1", expiry: "2028-01-31", paidQty: 2, bonusQty: 0, unitPrice: 35_000, basePerPack: 10 });
    const parts = allocateLandedCost([a, b], 1_001);
    expect(parts.reduce((x, y) => x + y)).toBe(1_001);
    expect(parts).toEqual([300, 701]);
  });

  it("flags short delivery, invoice for goods not received and price change", () => {
    const issues = threeWayMatch([{ packId: "p", ordered: 10, received: 8, invoiced: 10, orderedPrice: 100, invoicedPrice: 110 }]);
    expect(issues.map((i) => i.kind).sort()).toEqual(["invoiced_not_received", "price_changed", "short_received"]);
  });
});

describe("blind counts", () => {
  it("material differences need a recount and an independent approver", () => {
    expect(evaluateCount("l", 100, 95)).toMatchObject({ difference: -5, needsRecount: false, needsApproval: true });
    expect(evaluateCount("l", 100, 80).needsRecount).toBe(true);
    expect(evaluateCount("l", 100, 100).needsApproval).toBe(false);
    expect(canApproveCount("u1", "u1")).toBe(false);
  });
});

describe("complaints", () => {
  it("follows the case state machine and allows reopening", () => {
    expect(canTransition("received", "triaged")).toBe(true);
    expect(canTransition("received", "closed")).toBe(false);
    expect(canTransition("closed", "investigating")).toBe(true);
  });
  it("treats possible harm and side effects as critical", () => {
    expect(severityFor(["overcharge"], true)).toBe("critical");
    expect(severityFor(["side_effect"], false)).toBe("critical");
    expect(severityFor(["wrong_medicine_strength"], false)).toBe("high");
    expect(severityFor(["overcharge"], false)).toBe("routine_commerce");
    expect(severityFor(["software_support"], false)).toBe("routine_support");
  });
});

describe("khata", () => {
  const entries = [
    { kind: "credit_sale" as const, amount: 1_000, at: "2026-11-01T10:00:00Z" },
    { kind: "credit_sale" as const, amount: 500, at: "2026-11-20T10:00:00Z" },
    { kind: "payment" as const, amount: 1_200, at: "2026-11-25T10:00:00Z" },
  ];
  it("computes balance and oldest unpaid age (FIFO)", () => {
    expect(khataBalance(entries)).toBe(300);
    expect(oldestUnpaidDays(entries, "2026-12-04")).toBe(14);
    expect(oldestUnpaidDays([...entries, { kind: "payment", amount: 300, at: "2026-12-01T00:00:00Z" }], "2026-12-04")).toBeNull();
  });
});

describe("safety-data freshness", () => {
  it("is stale with no sync or after the window", () => {
    const now = new Date("2026-12-04T12:00:00Z");
    expect(safetyDataStale(null, now)).toBe(true);
    expect(safetyDataStale("2026-12-04T00:00:00Z", now)).toBe(false);
    expect(safetyDataStale("2026-12-03T11:00:00Z", now)).toBe(true);
  });
});
