import "fake-indexeddb/auto";
import { join } from "node:path";
import Dexie from "dexie";
import { beforeAll, describe, expect, it } from "vitest";
import { costReceiptLine, deviceAlerts, pakistanDate, supplierPosition, threeWayMatch, type Operation } from "@mtk/domain";
import {
  enrollDevice, exportRecovery, importRecovery, openLocalDb, queueOperation, queueStatus, saveSaleLocally, syncAll, type MtkLocalDb, type Transport,
} from "@mtk/sync";
import {
  DEMO, grossProfit, ingestBatch, listDevices, listOpenConflicts, listPurchaseOrders, listSupplierLedgers, loadBranchCatalog,
  openPglite, recordHeartbeat, resolveConflict, seedDemo, type Database,
} from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
const TODAY = "2026-12-04";
let db: Database;

beforeAll(async () => {
  db = await openPglite(repoRoot);
  await seedDemo(db);
}, 60_000);

const as = (userId: string): Transport => async (ops: Operation[]) => ({ results: await ingestBatch(db, userId, ops) });
const count = async (sql: string, params: unknown[] = []) => Number((await db.query<{ n: string }>(sql, params)).rows[0]!.n);

async function till(name: string, deviceId: string = crypto.randomUUID()): Promise<MtkLocalDb> {
  const local = openLocalDb(name);
  await db.query("insert into public.devices (id, tenant_id, branch_id, name) values ($1, $2, $3, $4) on conflict do nothing", [deviceId, DEMO.tenantId, DEMO.branchId, name]);
  await enrollDevice(local, { tenantId: DEMO.tenantId, branchId: DEMO.branchId, deviceId });
  await local.catalog.bulkPut(await loadBranchCatalog(db, DEMO.cashierId, DEMO.branchId));
  return local;
}
const paracil = async (t: MtkLocalDb) => (await t.catalog.toArray()).find((c) => c.brand === "Paracil" && c.strength === "500 mg")!;

describe("restore & device-loss drill (Master §5 gate)", () => {
  it("recovers never-synced bills from an encrypted export on a new till, exactly once", async () => {
    const lost = await till("lost-till");
    const p = await paracil(lost);
    const a = await saveSaleLocally(lost, { lines: [{ packId: p.id, quantity: { strip: 1 } }], tenders: [{ kind: "cash", amount: 3_000 }], today: TODAY });
    const b = await saveSaleLocally(lost, { lines: [{ packId: p.id, quantity: { strip: 2 } }], tenders: [{ kind: "cash", amount: 6_000 }], today: TODAY });
    const file = await exportRecovery(lost, "pharmacy safe passphrase");
    expect(file.operationCount).toBe(2);

    // The till is stolen before it ever synced. A replacement till replays the export.
    const replacement = await till("replacement-till");
    expect(await importRecovery(replacement, file, "pharmacy safe passphrase")).toEqual({ added: 2, skipped: 0 });
    expect((await syncAll(replacement, as(DEMO.cashierId))).acked).toBe(2);

    // Replaying again (or the lost till coming back online) never duplicates.
    expect(await importRecovery(replacement, file, "pharmacy safe passphrase")).toEqual({ added: 0, skipped: 2 });
    expect((await syncAll(lost, as(DEMO.cashierId))).acked).toBe(2); // acknowledged as duplicates
    expect(await count("select count(*) as n from public.sales where op_id = any($1::uuid[])", [[a.sale.opId, b.sale.opId]])).toBe(2);
  }, 30_000);

  it("refuses a recovery file from another pharmacy", async () => {
    const t = await till("other-tenant-check");
    const file = await exportRecovery(t, "pharmacy safe passphrase", { includeAcked: true });
    await expect(importRecovery(t, { ...file, tenantId: "someone-else" }, "pharmacy safe passphrase")).rejects.toThrow(/another pharmacy/);
  }, 30_000);
});

describe("app update with pending bills (Master §5 gate)", () => {
  it("keeps pending bills through a local schema upgrade", async () => {
    const t = await till("upgrade-till");
    const p = await paracil(t);
    const { sale } = await saveSaleLocally(t, { lines: [{ packId: p.id, quantity: { strip: 1 } }], tenders: [{ kind: "cash", amount: 3_000 }], today: TODAY });
    t.close();
    // A future release adds a table; versions 1 and 2 are both declared, as the code rule requires.
    const v2 = new Dexie("upgrade-till");
    v2.version(1).stores({ catalog: "id, brand, *codes", sales: "opId, deviceSeq, createdAt", outbox: "opId, deviceSeq, state, [state+deviceSeq]", meta: "key" });
    v2.version(2).stores({ reviews: "id" });
    await v2.open();
    expect(await v2.table("outbox").where("state").equals("pending").count()).toBe(1);
    expect((await v2.table("sales").get(sale.opId))?.total).toBe(3_000);
    v2.close();
    const reopened = openLocalDb("upgrade-till");
    expect((await queueStatus(reopened)).pendingCount).toBe(1);
  });
});

describe("purchase orders and three-way match", () => {
  it("links a receipt to its PO and reports a short delivery", async () => {
    const t = await till("po-till");
    const p = await paracil(t);
    const poId = crypto.randomUUID();
    await queueOperation(t, "purchase.ordered", { poId, supplierId: DEMO.supplierId, lines: [{ packId: p.id, qty: 10, price: 25_000 }] });
    const line = costReceiptLine({ packId: p.id, batch: "PO-1", expiry: "2028-03-31", paidQty: 8, bonusQty: 1, unitPrice: 25_000, basePerPack: 100 });
    await queueOperation(t, "stock.received", { supplierId: DEMO.supplierId, poId, invoiceNo: "INV-PO-1", invoiceTotal: line.lineCost, lines: [line] });
    expect((await syncAll(t, as(DEMO.pharmacistId))).acked).toBe(2);

    const po = (await listPurchaseOrders(db, DEMO.ownerId, DEMO.tenantId)).find((x) => x.id === poId)!;
    expect(po.status).toBe("received");
    const received = po.received.filter((r) => r.packId === p.id).reduce((a, r) => a + r.paidQty, 0);
    const issues = threeWayMatch([{ packId: p.id, ordered: 10, received, invoiced: received, orderedPrice: 25_000, invoicedPrice: po.received[0]!.unitPrice }]);
    expect(issues).toEqual([{ packId: p.id, kind: "short_received", quantity: 2 }]);
  });
});

describe("supplier returns and credit recovery", () => {
  it("removes stock, expects a credit, and tracks it until received", async () => {
    const t = await till("supplier-till");
    const p = await paracil(t);
    const lot = p.lots.find((l) => l.batch.endsWith("-SOON"))!;
    await queueOperation(t, "supplier.returned", { supplierId: DEMO.supplierId, lotId: lot.id, quantity: 20, expectedCredit: 4_800, reason: "near expiry return" });
    await queueOperation(t, "supplier.credit_received", { supplierId: DEMO.supplierId, amount: 3_000, ref: "CN-9" });
    await queueOperation(t, "supplier.payment", { supplierId: DEMO.supplierId, amount: 10_000, ref: "CHQ-1" });
    expect((await syncAll(t, as(DEMO.ownerId))).acked).toBe(3);
    const ledger = (await listSupplierLedgers(db, DEMO.ownerId, DEMO.tenantId)).find((s) => s.supplierId === DEMO.supplierId)!;
    const pos = supplierPosition(ledger.entries, pakistanDate(new Date()));
    expect(pos.creditOutstanding).toBe(1_800);
    expect(await count("select count(*) as n from public.stock_movements where lot_id = $1 and reason = 'supplier_return'", [lot.id])).toBe(1);
  });
});

describe("review queue for refused operations", () => {
  it("shows a role-refused operation to the pharmacist, who resolves it with a reason", async () => {
    const t = await till("review-till");
    const p = await paracil(t);
    await queueOperation(t, "lot.hold", { lotId: p.lots[0]!.id, status: "hold", reason: "cashier tried" });
    expect((await syncAll(t, as(DEMO.cashierId))).rejected).toBe(1);
    const open = await listOpenConflicts(db, DEMO.pharmacistId, DEMO.tenantId);
    const mine = open.find((c) => c.reason.includes("lot.hold"))!;
    expect(mine).toBeDefined();
    await expect(resolveConflict(db, DEMO.cashierId, mine.id, "not allowed")).rejects.toThrow(/not permitted/);
    await resolveConflict(db, DEMO.pharmacistId, mine.id, "Cashier retrained; pharmacist placed the hold instead");
    expect((await listOpenConflicts(db, DEMO.pharmacistId, DEMO.tenantId)).some((c) => c.id === mine.id)).toBe(false);
  });
});

describe("device health and alerts", () => {
  it("records check-ins and raises an alert for a silent till with unsynced bills", async () => {
    const deviceId = crypto.randomUUID();
    await till("health-till", deviceId);
    await recordHeartbeat(db, DEMO.cashierId, { deviceId, appVersion: "0.3.0", pendingCount: 4, oldestPendingAt: new Date(Date.now() - 3 * 3_600_000).toISOString(), rejectedCount: 0, storageFreeMb: 900 });
    const d = (await listDevices(db, DEMO.ownerId, DEMO.tenantId)).find((x) => x.deviceId === deviceId)!;
    expect(d.pendingCount).toBe(4);
    const later = new Date(Date.now() + 2 * 3_600_000);
    expect(deviceAlerts(d, later, "0.3.0").map((a) => a.kind).sort()).toEqual(["silent_with_pending", "sync_lag"]);
    await expect(recordHeartbeat(db, "00000000-0000-4000-8000-0000000000b1", { deviceId, appVersion: "x", pendingCount: 0, oldestPendingAt: null, rejectedCount: 0, storageFreeMb: null }))
      .rejects.toThrow();
  });
});

describe("gross profit report", () => {
  it("revenue minus refunds minus cost of the lots actually sold", async () => {
    const t = await till("gp-till");
    const p = await paracil(t);
    const today = pakistanDate(new Date());
    const before = await grossProfit(db, DEMO.ownerId, DEMO.tenantId, today, today);
    await saveSaleLocally(t, { lines: [{ packId: p.id, quantity: { box: 1 } }], tenders: [{ kind: "cash", amount: 30_000 }], today: TODAY });
    await syncAll(t, as(DEMO.cashierId));
    const after = await grossProfit(db, DEMO.ownerId, DEMO.tenantId, today, today);
    expect(after.revenue - before.revenue).toBe(30_000);
    expect(after.cogs).toBeGreaterThan(before.cogs);
    expect(after.grossProfit).toBe(after.revenue - after.refunds - after.cogs);
    await expect(grossProfit(db, DEMO.cashierId, DEMO.tenantId, today, today)).rejects.toThrow(/not permitted/);
  });
});
