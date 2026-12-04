import { describe, expect, it } from "vitest";
import {
  applyLandedCost, costReceiptLine, createOperation, createRecoveryFile, deviceAlerts, dryRunOpeningStock, openRecoveryFile, parseCsv, supplierPosition,
} from "../src/index";

const meta = { tenantId: "t1", deviceId: "d1" };
const ops = async () => [
  await createOperation({ ...meta, branchId: "b1", deviceSeq: 1, type: "sale.completed", payload: { total: 36_900 } }),
  await createOperation({ ...meta, branchId: "b1", deviceSeq: 2, type: "sale.completed", payload: { total: 100 } }),
];

describe("encrypted recovery export", () => {
  it("round-trips with the same operation identities (idempotent replay)", async () => {
    const original = await ops();
    const file = await createRecoveryFile(original, meta, "correct horse battery");
    expect(JSON.stringify(file)).not.toContain("36900");
    const back = await openRecoveryFile(file, "correct horse battery");
    expect(back.map((o) => o.opId)).toEqual(original.map((o) => o.opId));
    expect(back[0]!.payloadHash).toBe(original[0]!.payloadHash);
  }, 20_000);

  it("fails closed on a wrong passphrase, tampering or a swapped header", async () => {
    const file = await createRecoveryFile(await ops(), meta, "correct horse battery");
    await expect(openRecoveryFile(file, "wrong passphrase!!")).rejects.toThrow(/wrong passphrase/);
    const data = file.cipher.data;
    const flipped = (data[5] === "A" ? "B" : "A");
    await expect(openRecoveryFile({ ...file, cipher: { ...file.cipher, data: data.slice(0, 5) + flipped + data.slice(6) } }, "correct horse battery")).rejects.toThrow();
    await expect(openRecoveryFile({ ...file, tenantId: "other" }, "correct horse battery")).rejects.toThrow();
  }, 30_000);

  it("refuses short passphrases", async () => {
    await expect(createRecoveryFile([], meta, "short")).rejects.toThrow(/at least/);
  });
});

describe("CSV import dry run", () => {
  it("parses quotes and keeps leading zeros", () => {
    expect(parseCsv('a,b\n"0012","x, ""y"""\n')).toEqual([["a", "b"], ["0012", 'x, "y"']]);
  });

  it("accounts for every row: accepted, errors and duplicates", () => {
    const csv = [
      "code,brand,strength,batch,expiry,quantity,unit_cost_pkr",
      "0012345678905,Paracil,500 mg,a1,12/2027,100,2.50",
      "0012345678905,Paracil,500 mg,A1,2027-12-31,5,2.50",
      "12,Bad,,B2,2027-13-01,-1,abc",
      "LOCAL-77,Ibufen,400 mg,C3,2028-01-31,30,6",
    ].join("\n");
    const r = dryRunOpeningStock(csv);
    expect(r.totalRows).toBe(4);
    expect(r.accepted.map((a) => a.code)).toEqual(["0012345678905", "LOCAL-77"]);
    expect(r.accepted[0]).toMatchObject({ batch: "A1", expiry: "2027-12-31", unitCost: 250 });
    expect(r.duplicates).toEqual([{ row: 3, key: "0012345678905|A1", firstRow: 2 }]);
    expect(new Set(r.errors.map((e) => e.row))).toEqual(new Set([4]));
    expect(r.errors.map((e) => e.column).sort()).toEqual(["code", "expiry", "quantity", "strength", "unit_cost_pkr"]);
  });

  it("rejects a file with missing columns", () => {
    expect(dryRunOpeningStock("code,brand\n1,x").errors[0]!.message).toMatch(/missing columns/);
  });
});

describe("supplier credit recovery", () => {
  it("separates what we owe from credit the supplier owes us, with FIFO age", () => {
    const p = supplierPosition([
      { kind: "invoice", amount: 100_000, at: "2026-09-01" },
      { kind: "payment", amount: 60_000, at: "2026-09-20" },
      { kind: "credit_expected", amount: 5_000, at: "2026-08-01" },
      { kind: "credit_expected", amount: 7_000, at: "2026-10-01" },
      { kind: "credit_received", amount: 5_000, at: "2026-11-01" },
    ], "2026-12-04");
    expect(p.payable).toBe(35_000);
    expect(p.creditOutstanding).toBe(7_000);
    expect(p.oldestCreditDays).toBe(64);
    expect(p.bucket).toBe("61-90");
  });
});

describe("device health alerts", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  it("raises a critical alert for a silent till with unsynced bills", () => {
    const a = deviceAlerts({ deviceId: "d", name: "Till 1", lastSeenAt: "2026-12-04T10:00:00Z", pendingCount: 3, oldestPendingAt: "2026-12-04T09:00:00Z",
      rejectedCount: 1, storageFreeMb: 120, appVersion: "1.0.0" }, now, "1.1.0");
    expect(a.map((x) => x.kind).sort()).toEqual(["low_storage", "outdated_app", "rejected_bills", "silent_with_pending", "sync_lag"]);
    expect(a.find((x) => x.kind === "silent_with_pending")!.level).toBe("critical");
  });
  it("is quiet for a healthy till", () => {
    expect(deviceAlerts({ deviceId: "d", name: "Till 1", lastSeenAt: "2026-12-04T11:59:00Z", pendingCount: 0, oldestPendingAt: null,
      rejectedCount: 0, storageFreeMb: 5000, appVersion: "1.1.0" }, now, "1.1.0")).toEqual([]);
  });
});

describe("landed cost", () => {
  it("folds freight into unit cost, splitting it exactly", () => {
    const a = costReceiptLine({ packId: "a", batch: "1", expiry: "2028-01-31", paidQty: 10, bonusQty: 0, unitPrice: 10_000, basePerPack: 10 });
    const b = costReceiptLine({ packId: "b", batch: "1", expiry: "2028-01-31", paidQty: 10, bonusQty: 0, unitPrice: 30_000, basePerPack: 10 });
    const out = applyLandedCost([a, b], 4_000);
    expect(out.map((l) => l.landedCharge)).toEqual([1_000, 3_000]);
    expect(out[0]!.unitCostPerBase).toBe(1_010); // (100,000 + 1,000) / 100 units
  });
});
