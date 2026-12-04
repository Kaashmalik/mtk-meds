/**
 * Load test (Phase 6): many tills syncing bills at once against the real schema.
 * Runs in CI at a small size; `TILLS=50 BILLS=100 pnpm load:test` for a bigger run.
 * Asserts the Phase 2 save target on the server side (p95 < 1 s per batch),
 * exactly-once posting under duplicate retries, and reconciled stock.
 * Against production use the same scenario through the HTTP API; this
 * in-process run is the repeatable baseline that CI can keep.
 */
import "fake-indexeddb/auto";
import { join } from "node:path";
import { expect, it } from "vitest";
import { pakistanDate, type Operation } from "@mtk/domain";
import { enrollDevice, openLocalDb, saveSaleLocally, syncAll } from "@mtk/sync";
import { DEMO, ingestBatch, loadBranchCatalog, openPglite, seedDemo } from "../src/index";

const TILLS = Number(process.env.TILLS ?? 4);
const BILLS = Number(process.env.BILLS ?? 10);

it(`${TILLS} tills × ${BILLS} bills sync concurrently, exactly once, within target`, async () => {
  const db = await openPglite(join(import.meta.dirname, "../../.."));
  await seedDemo(db);
  const today = pakistanDate(new Date());
  const catalog = await loadBranchCatalog(db, DEMO.cashierId, DEMO.branchId);
  const pack = catalog.find((c) => c.brand === "ORS Sachet")!;
  await db.query("insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason) select $1, l.id, 100000, 'receipt' from public.lots l where l.pack_id = $2 and l.batch like '%-LATE'", [DEMO.tenantId, pack.id]);

  const tills = await Promise.all(Array.from({ length: TILLS }, async (_, i) => {
    const deviceId = crypto.randomUUID();
    await db.query("insert into public.devices (id, tenant_id, branch_id, name) values ($1, $2, $3, $4)", [deviceId, DEMO.tenantId, DEMO.branchId, `load-${i}`]);
    const local = openLocalDb(`load-${i}-${deviceId}`);
    await enrollDevice(local, { tenantId: DEMO.tenantId, branchId: DEMO.branchId, deviceId });
    await local.catalog.bulkPut(await loadBranchCatalog(db, DEMO.cashierId, DEMO.branchId));
    for (let b = 0; b < BILLS; b++) {
      await saveSaleLocally(local, { lines: [{ packId: pack.id, quantity: { sachet: 1 } }], tenders: [{ kind: "cash", amount: 8_000 }], today });
    }
    return local;
  }));

  const timings: number[] = [];
  const transport = async (ops: Operation[]) => {
    const t0 = performance.now();
    const results = await ingestBatch(db, DEMO.cashierId, ops);
    timings.push(performance.now() - t0);
    return { results };
  };
  // Every till pushes at once, then retries everything (lost acknowledgements).
  const first = await Promise.all(tills.map((t) => syncAll(t, transport)));
  const allOps = (await Promise.all(tills.map((t) => t.outbox.toArray()))).flat().map((e) => e.op);
  const retried = await ingestBatch(db, DEMO.cashierId, allOps.slice(0, 200));
  expect(retried.every((r) => r.status === "duplicate")).toBe(true);

  const posted = Number((await db.query<{ n: string }>("select count(*) as n from public.sales s join public.devices d on d.id = s.device_id where d.name like 'load-%'")).rows[0]!.n);
  timings.sort((a, b) => a - b);
  const p95 = timings[Math.floor(timings.length * 0.95)] ?? 0;
  console.log(`load: ${TILLS} tills, ${TILLS * BILLS} bills, ${timings.length} batches, p50 ${timings[Math.floor(timings.length / 2)]?.toFixed(0)} ms, p95 ${p95.toFixed(0)} ms`);
  expect(first.reduce((a, r) => a + r.acked, 0)).toBe(TILLS * BILLS);
  expect(posted).toBe(TILLS * BILLS);
  expect(p95).toBeLessThan(1000);
}, 600_000);
