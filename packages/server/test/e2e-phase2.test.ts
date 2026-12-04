import "fake-indexeddb/auto";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { costReceiptLine, quoteReturn, type Operation } from "@mtk/domain";
import { enrollDevice, openLocalDb, queueOperation, queueStatus, saveSaleLocally, syncAll, type MtkLocalDb, type Transport } from "@mtk/sync";
import {
  DEMO, decideCount, ingestBatch, listComplaints, listCustomers, listPendingCounts, loadBranchCatalog, openPglite, seedDemo, type Database,
} from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
const TODAY = "2026-12-04";
let db: Database;

beforeAll(async () => {
  db = await openPglite(repoRoot);
  await seedDemo(db);
}, 60_000);

const as = (userId: string): Transport => async (ops: Operation[]) => ({ results: await ingestBatch(db, userId, ops) });

async function till(name: string): Promise<MtkLocalDb> {
  const local = openLocalDb(name);
  const deviceId = crypto.randomUUID();
  await db.query("insert into public.devices (id, tenant_id, branch_id, name) values ($1, $2, $3, $4)", [deviceId, DEMO.tenantId, DEMO.branchId, name]);
  await enrollDevice(local, { tenantId: DEMO.tenantId, branchId: DEMO.branchId, deviceId });
  await local.catalog.bulkPut(await loadBranchCatalog(db, DEMO.cashierId, DEMO.branchId));
  return local;
}

const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0]!;

describe("receiving with bonus stock", () => {
  it("creates the lot and supplier invoice; a cashier cannot receive", async () => {
    const t = await till("recv");
    const pack = (await t.catalog.toArray()).find((c) => c.brand === "Ibufen")!;
    const line = costReceiptLine({ packId: pack.id, batch: "NEW-77", expiry: "2028-09-30", paidQty: 10, bonusQty: 1, unitPrice: 15_000, basePerPack: 30 });
    await queueOperation(t, "stock.received", { supplierId: DEMO.supplierId, invoiceNo: "INV-1001", invoiceTotal: line.lineCost, lines: [line] });
    expect((await syncAll(t, as(DEMO.cashierId))).rejected).toBe(1);

    await queueOperation(t, "stock.received", { supplierId: DEMO.supplierId, invoiceNo: "INV-1002", invoiceTotal: line.lineCost, lines: [line] });
    expect((await syncAll(t, as(DEMO.pharmacistId))).acked).toBe(1);
    const lot = await one<{ on_hand: string; unit_cost_paisa: string }>(
      "select b.on_hand, l.unit_cost_paisa from public.lot_balances b join public.lots l on l.id = b.lot_id where l.batch = 'NEW-77'");
    expect(Number(lot.on_hand)).toBe(330); // 11 boxes × 30 tablets
    expect(Number(lot.unit_cost_paisa)).toBe(line.unitCostPerBase);
    expect(Number((await one<{ n: string }>("select count(*) as n from public.supplier_ledger where ref = 'INV-1002'")).n)).toBe(1);
  });
});

describe("sale-linked returns go to quarantine", () => {
  it("accepts a partial return, quarantines it, and refuses to exceed the sale", async () => {
    const t = await till("returns");
    const pack = (await t.catalog.toArray()).find((c) => c.brand === "Paracil" && c.strength === "500 mg")!;
    const { sale } = await saveSaleLocally(t, { lines: [{ packId: pack.id, quantity: { strip: 2 } }], tenders: [{ kind: "cash", amount: 6_000 }], today: TODAY });
    await syncAll(t, as(DEMO.cashierId));

    const line = { lineId: "0", baseQuantity: 20, net: 6_000 };
    const q = quoteReturn(line, [], 10);
    const lotId = sale.payload.allocations[0]!.lotId;
    await queueOperation(t, "sale.returned", { saleOpId: sale.opId, lineIndex: 0, baseQuantity: 10, refund: q.refund, lotId, reason: "customer changed mind, sealed strip" });
    expect((await syncAll(t, as(DEMO.pharmacistId))).acked).toBe(1);
    const qlot = await one<{ status: string; on_hand: string }>(
      "select l.status, b.on_hand from public.lots l join public.lot_balances b on b.lot_id = l.id where l.batch like '%#Q' and l.pack_id = $1", [pack.id]);
    expect(qlot.status).toBe("quarantined");
    expect(Number(qlot.on_hand)).toBe(10);

    await queueOperation(t, "sale.returned", { saleOpId: sale.opId, lineIndex: 0, baseQuantity: 11, refund: 1, lotId, reason: "too many" });
    const r = await syncAll(t, as(DEMO.pharmacistId));
    expect(r.rejected).toBe(1);
    expect((await queueStatus(t)).pendingCount).toBe(0);
  });
});

describe("blind counts need an independent approver", () => {
  it("records a pending variance; the counter cannot approve it; another person can", async () => {
    const t = await till("count");
    const pack = (await t.catalog.toArray()).find((c) => c.brand === "Glipizide Demo")!;
    const lot = pack.lots.find((l) => l.batch.endsWith("-LATE"))!;
    await queueOperation(t, "stock.counted", { lotId: lot.id, counted: lot.available - 4 });
    await syncAll(t, as(DEMO.pharmacistId));
    const pending = await listPendingCounts(db, DEMO.ownerId, DEMO.tenantId);
    const mine = pending.find((p) => p.batch === lot.batch)!;
    expect(mine.difference).toBe(-4);
    await expect(decideCount(db, DEMO.pharmacistId, mine.id, true)).rejects.toThrow(/cannot approve/);
    await expect(decideCount(db, DEMO.cashierId, mine.id, true)).rejects.toThrow(/not permitted/);
    await decideCount(db, DEMO.ownerId, mine.id, true);
    const bal = await one<{ on_hand: string }>("select on_hand from public.lot_balances where lot_id = $1", [lot.id]);
    expect(Number(bal.on_hand)).toBe(lot.available - 4);
  });
});

describe("complaints", () => {
  it("registers offline, gets an opaque case reference on sync, and is private to owner/pharmacist", async () => {
    const t = await till("complaint");
    const op = await queueOperation(t, "complaint.registered", {
      tags: ["wrong_medicine_strength"], description: "Got 10 mg instead of 5 mg", possibleHarm: false, language: "ur",
    });
    await syncAll(t, as(DEMO.cashierId));
    const { result } = (await db.query<{ result: { caseRef: string } }>("select result from public.operations where op_id = $1", [op.opId])).rows[0]!;
    expect(result.caseRef).toMatch(/^C-[0-9A-F]{10}$/);
    expect(await listComplaints(db, DEMO.cashierId, DEMO.tenantId)).toEqual([]);
    const cases = await listComplaints(db, DEMO.ownerId, DEMO.tenantId);
    expect(cases.find((c) => c.caseRef === result.caseRef)?.severity).toBe("high");
  });
});

describe("customer credit (khata)", () => {
  it("records credit sales and payments into the customer's balance", async () => {
    const t = await till("khata");
    const pack = (await t.catalog.toArray()).find((c) => c.brand === "ORS Sachet")!;
    await saveSaleLocally(t, {
      lines: [{ packId: pack.id, quantity: { sachet: 5 } }],
      tenders: [{ kind: "credit", amount: 40_000, customerId: DEMO.customerId }],
      credit: { customerId: DEMO.customerId, balance: 0, limit: 500_000 },
      today: TODAY,
    });
    await queueOperation(t, "credit.payment", { customerId: DEMO.customerId, amount: 15_000 });
    expect((await syncAll(t, as(DEMO.cashierId))).acked).toBe(2);
    const c = (await listCustomers(db, DEMO.cashierId, DEMO.tenantId)).find((x) => x.id === DEMO.customerId)!;
    expect(c.balance).toBe(25_000);
  });
});

describe("batch holds", () => {
  it("only a pharmacist can hold a batch, and the hold reaches the till catalogue", async () => {
    const t = await till("hold");
    const pack = (await t.catalog.toArray()).find((c) => c.brand === "Amoxiclav Demo")!;
    const lot = pack.lots.find((l) => l.batch.endsWith("-SOON"))!;
    await queueOperation(t, "lot.hold", { lotId: lot.id, status: "hold", reason: "suspected wrong strength complaint" });
    expect((await syncAll(t, as(DEMO.cashierId))).rejected).toBe(1);
    await queueOperation(t, "lot.hold", { lotId: lot.id, status: "hold", reason: "suspected wrong strength complaint" });
    expect((await syncAll(t, as(DEMO.pharmacistId))).acked).toBe(1);
    const fresh = (await loadBranchCatalog(db, DEMO.cashierId, DEMO.branchId)).find((c) => c.id === pack.id)!;
    expect(fresh.lots.find((l) => l.id === lot.id)!.status).toBe("hold");
  });
});
