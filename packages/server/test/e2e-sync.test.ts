import "fake-indexeddb/auto";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { Operation } from "@mtk/domain";
import { enrollDevice, openLocalDb, pushOnce, queueStatus, saveSaleLocally, syncAll, type Transport } from "@mtk/sync";
import { DEMO, asUser, ingestBatch, loadBranchCatalog, openPglite, seedDemo, type Database } from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
const TODAY = "2026-12-04";
let db: Database;

beforeAll(async () => {
  db = await openPglite(repoRoot);
  await seedDemo(db);
}, 60_000);

async function newTill(name: string) {
  const local = openLocalDb(name);
  const deviceId = crypto.randomUUID();
  await db.query("insert into public.devices (id, tenant_id, branch_id, name) values ($1, $2, $3, $4)", [deviceId, DEMO.tenantId, DEMO.branchId, name]);
  await enrollDevice(local, { tenantId: DEMO.tenantId, branchId: DEMO.branchId, deviceId });
  const catalog = await loadBranchCatalog(db, DEMO.cashierId, DEMO.branchId);
  await local.catalog.bulkPut(catalog);
  return local;
}

const direct: Transport = async (ops: Operation[]) => ({ results: await ingestBatch(db, DEMO.cashierId, ops) });

async function count(sql: string, params: unknown[] = []) {
  const { rows } = await db.query<{ n: number }>(sql, params);
  return Number(rows[0]!.n);
}

describe("offline till ⇄ server (Master §5 acceptance gates, logic level)", () => {
  it("loads the branch catalogue for offline use", async () => {
    const catalog = await loadBranchCatalog(db, DEMO.cashierId, DEMO.branchId);
    expect(catalog.length).toBe(8);
    const paracil = catalog.find((c) => c.brand === "Paracil" && c.strength === "500 mg")!;
    expect(paracil.lots.map((l) => l.batch).sort()).toEqual(["B1-LATE", "B1-OLD", "B1-SOON"]);
  });

  it("saves offline, survives a lost acknowledgement, and posts exactly once", async () => {
    const till = await newTill("till-ack");
    const paracil = (await till.catalog.toArray()).find((c) => c.brand === "Paracil" && c.strength === "500 mg")!;
    const saved = await saveSaleLocally(till, {
      lines: [{ packId: paracil.id, quantity: { box: 1, strip: 2, tablet: 3 } }],
      tenders: [{ kind: "cash", amount: 50_000 }],
      today: TODAY,
    });
    expect(saved.sale.total).toBe(36_900);
    expect(saved.change).toBe(13_100);
    // expired lot skipped; FEFO takes the soonest eligible lot first
    expect(saved.sale.payload.allocations.map((a) => a.quantity)).toEqual([60, 63]);

    // Server applies it, but the response is lost on the way back.
    const lossy: Transport = async (ops) => {
      await direct(ops);
      throw new Error("network dropped after send");
    };
    const first = await pushOnce(till, lossy);
    expect(first.networkError).toBeDefined();
    expect((await queueStatus(till)).pendingCount).toBe(1);

    // Retry with the SAME operation: server says duplicate, till marks it acked.
    const second = await syncAll(till, direct);
    expect(second.acked).toBe(1);
    expect((await queueStatus(till)).pendingCount).toBe(0);

    expect(await count("select count(*) as n from public.sales where op_id = $1", [saved.sale.opId])).toBe(1);
    expect(await count("select count(*) as n from public.stock_movements where op_id = $1", [saved.sale.opId])).toBe(2);
  });

  it("keeps an oversold physical sale and queues a stock exception (D-06)", async () => {
    const till = await newTill("till-oversold");
    const ors = (await till.catalog.toArray()).find((c) => c.brand === "ORS Sachet")!;
    const stock = ors.lots.filter((l) => l.expiry >= TODAY).reduce((a, l) => a + l.available, 0);
    // Make the server's stock lower than the till believes (e.g. another channel sold it).
    await db.query("insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason) select tenant_id, lot_id, -on_hand, 'write_off' from public.lot_balances where pack_id = $1 and on_hand > 0 and expiry >= $2::date", [ors.id, TODAY]);
    const saved = await saveSaleLocally(till, {
      lines: [{ packId: ors.id, quantity: { sachet: stock + 5 } }],
      tenders: [{ kind: "cash", amount: 9_999_999 }],
      today: TODAY,
    });
    expect(saved.shortfalls).toEqual([{ packId: ors.id, quantity: 5 }]);
    expect((await syncAll(till, direct)).acked).toBe(1);
    expect(await count("select count(*) as n from public.sales where op_id = $1", [saved.sale.opId])).toBe(1);
    expect(await count("select count(*) as n from public.stock_exceptions where op_id = $1 and kind = 'negative_balance'", [saved.sale.opId])).toBeGreaterThan(0);
    expect(await count("select count(*) as n from public.stock_exceptions where op_id = $1 and kind = 'unallocated_quantity'", [saved.sale.opId])).toBe(1);
  });

  it("blocks scheduled medicines at the till (Module 17)", async () => {
    const till = await newTill("till-scheduled");
    const controlled = (await till.catalog.toArray()).find((c) => c.scheduleClass)!;
    await expect(
      saveSaleLocally(till, { lines: [{ packId: controlled.id, quantity: { strip: 1 } }], tenders: [{ kind: "cash", amount: 1_000 }], today: TODAY }),
    ).rejects.toThrow(/scheduled/);
    expect((await queueStatus(till)).pendingCount).toBe(0);
  });

  it("flags a reused device sequence number as a conflict", async () => {
    const a = await newTill("till-seq-a");
    const item = (await a.catalog.toArray()).find((c) => c.brand === "Paracil" && c.strength === "500 mg")!; // deterministic: a tablet pack, not scheduled
    const saved = await saveSaleLocally(a, { lines: [{ packId: item.id, quantity: { strip: 1 } }], tenders: [{ kind: "cash", amount: 99_999 }], today: TODAY });
    await syncAll(a, direct);
    const op = (await a.outbox.get(saved.sale.opId))!.op;
    const clone = await import("@mtk/domain").then((d) => d.createOperation({ tenantId: op.tenantId, branchId: op.branchId, deviceId: op.deviceId, deviceSeq: op.deviceSeq, type: op.type, payload: { other: true } }));
    expect((await ingestBatch(db, DEMO.cashierId, [clone]))[0]!.status).toBe("integrity_conflict");
  });

  it("rejects a tampered payload and keeps it for review", async () => {
    const till = await newTill("till-tamper");
    const ors = (await till.catalog.toArray()).find((c) => c.brand === "Ibufen")!;
    await saveSaleLocally(till, { lines: [{ packId: ors.id, quantity: { strip: 1 } }], tenders: [{ kind: "cash", amount: 6_000 }], today: TODAY });
    const tampering: Transport = async (ops) => direct(ops.map((o) => ({ ...o, payload: { ...(o.payload as object), total: 1 } })));
    const r = await pushOnce(till, tampering);
    expect(r.rejected).toBe(1);
    expect((await queueStatus(till)).rejectedCount).toBe(1);
  });

  it("does not let another pharmacy's user post into this tenant", async () => {
    await db.query("insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000b1') on conflict do nothing");
    const till = await newTill("till-foreign");
    const item = (await till.catalog.toArray()).find((c) => c.brand === "Paracil" && c.strength === "500 mg")!; // deterministic: a tablet pack, not scheduled
    await saveSaleLocally(till, { lines: [{ packId: item.id, quantity: { strip: 1 } }], tenders: [{ kind: "cash", amount: 99_999 }], today: TODAY });
    const foreign: Transport = async (ops) => ({ results: await ingestBatch(db, "00000000-0000-4000-8000-0000000000b1", ops) });
    const r = await pushOnce(till, foreign);
    expect(r.failed).toBe(1);
    expect((await queueStatus(till)).pendingCount).toBe(1); // kept, never lost
  });

  it("support admin cannot read sales through RLS", async () => {
    const n = await asUser(db, DEMO.superAdminId, async (tx) => (await tx.query<{ n: number }>("select count(*)::int as n from public.sales")).rows[0]!.n);
    expect(n).toBe(0);
  });
});
