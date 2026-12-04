import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { enrollDevice, openLocalDb, queueStatus, saveSaleLocally, type CatalogItem } from "../src/index";

const item: CatalogItem = {
  id: "pack-1", brand: "Paracil", strength: "500 mg", form: "tablet", ingredients: ["paracetamol"],
  codes: ["0000000000017"], aliases: [], packPrice: 30_000,
  conversion: { version: 1, levels: [
    { unit: "box", key: "b", contains: 10, sellable: true },
    { unit: "strip", key: "s", contains: 10, sellable: true },
    { unit: "tablet", key: "t", sellable: true },
  ] },
  lots: [{ id: "lot-1", batch: "A1", expiry: "2027-12-31", available: 500, status: "eligible" }],
};
const ident = { tenantId: "t", branchId: "b", deviceId: "d1" };

async function till(name: string) {
  const db = openLocalDb(name);
  await enrollDevice(db, ident);
  await db.catalog.put(item);
  return db;
}

describe("local till database", () => {
  it("refuses to sell on a till that is not enrolled", async () => {
    const db = openLocalDb("not-enrolled");
    await expect(saveSaleLocally(db, { lines: [], tenders: [], today: "2026-12-04" })).rejects.toThrow(/not enrolled/);
  });

  it("saves sale + outbox + stock atomically and numbers operations in sequence", async () => {
    const db = await till("atomic");
    const a = await saveSaleLocally(db, { lines: [{ packId: "pack-1", quantity: { strip: 1 } }], tenders: [{ kind: "cash", amount: 3_000 }], today: "2026-12-04" });
    const b = await saveSaleLocally(db, { lines: [{ packId: "pack-1", quantity: { strip: 2 } }], tenders: [{ kind: "cash", amount: 6_000 }], today: "2026-12-04" });
    expect([a.sale.deviceSeq, b.sale.deviceSeq]).toEqual([1, 2]);
    expect(await db.sales.count()).toBe(2);
    expect((await db.catalog.get("pack-1"))!.lots[0]!.available).toBe(470);
    const status = await queueStatus(db);
    expect(status.pendingCount).toBe(2);
    expect(status.unsyncedValue).toBe(9_000);
  });

  it("saves nothing when the sale is invalid", async () => {
    const db = await till("invalid");
    await expect(saveSaleLocally(db, { lines: [{ packId: "pack-1", quantity: { strip: 1 } }], tenders: [{ kind: "cash", amount: 1 }], today: "2026-12-04" })).rejects.toThrow(/less than/);
    expect(await db.sales.count()).toBe(0);
    expect(await db.outbox.count()).toBe(0);
  });

  it("will not re-enrol as another device while bills are unsynced", async () => {
    const db = await till("reenrol");
    await saveSaleLocally(db, { lines: [{ packId: "pack-1", quantity: { strip: 1 } }], tenders: [{ kind: "cash", amount: 3_000 }], today: "2026-12-04" });
    await expect(enrollDevice(db, { ...ident, deviceId: "d2" })).rejects.toThrow(/not yet synced/);
  });
});
