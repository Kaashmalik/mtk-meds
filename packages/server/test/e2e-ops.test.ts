import "fake-indexeddb/auto";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import type { Operation } from "@mtk/domain";
import { enrollDevice, openLocalDb, saveSaleLocally, syncAll, type Transport } from "@mtk/sync";
import {
  DEMO, asUser, ingestBatch, loadBranchCatalog, migratePglite, recordError, recordHeartbeat, recordJobRun, restoreFingerprint,
  runAlertCycle, seedDemo, trackedJob, webhookNotifier, wrapPglite, type Database, type Notice,
} from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
let pg: PGlite;
let db: Database;

beforeAll(async () => {
  pg = await PGlite.create();
  await migratePglite(pg, repoRoot);
  db = wrapPglite(pg);
  await seedDemo(db);
  // Some real activity so the drill has ledgers to compare.
  const local = openLocalDb("ops-till");
  await enrollDevice(local, { tenantId: DEMO.tenantId, branchId: DEMO.branchId, deviceId: DEMO.deviceId });
  await local.catalog.bulkPut(await loadBranchCatalog(db, DEMO.cashierId, DEMO.branchId));
  const p = (await local.catalog.toArray()).find((c) => c.brand === "Paracil" && c.strength === "500 mg")!;
  await saveSaleLocally(local, { lines: [{ packId: p.id, quantity: { strip: 1 } }], tenders: [{ kind: "cash", amount: 3_000 }], today: "2026-12-04" });
  const as: Transport = async (ops: Operation[]) => ({ results: await ingestBatch(db, DEMO.cashierId, ops) });
  expect((await syncAll(local, as)).acked).toBe(1);
}, 60_000);

describe("restore drill (quarterly, Phase 3)", () => {
  it("a restored copy has the same fingerprint as the source, and keeps working", async () => {
    const before = await restoreFingerprint(db);
    expect(before.find((t) => t.tableName === "sales")!.rowCount).toBeGreaterThan(0);
    expect(before.find((t) => t.tableName === "stock_movements")!.rowCount).toBeGreaterThan(0);

    const restoredPg = await PGlite.create({ loadDataDir: await pg.dumpDataDir("none") });
    const restored = wrapPglite(restoredPg);
    expect(await restoreFingerprint(restored)).toEqual(before);

    // Append-only rules survive the restore, and the restored copy can take new migrations.
    await expect(restored.query("delete from public.stock_movements")).rejects.toThrow(/append-only/);
    await migratePglite(restoredPg, repoRoot);
    await recordJobRun(restored, "restore_drill", "ok", "fingerprints match");
    await restoredPg.close();
  }, 60_000);

  it("any lost row changes the fingerprint", async () => {
    const source = await restoreFingerprint(db);
    const copy = await PGlite.create({ loadDataDir: await pg.dumpDataDir("none") });
    await copy.exec("set session_replication_role = replica; delete from public.customers where id = (select id from public.customers limit 1)");
    const changed = (await restoreFingerprint(wrapPglite(copy))).filter((r, i) => r.contentMd5 !== source[i]!.contentMd5);
    expect(changed.map((d) => d.tableName)).toEqual(["customers"]);
    await copy.close();
  }, 60_000);
});

describe("ops schema is closed to pharmacy users", () => {
  it("an owner cannot read job runs or alerts, or write errors", async () => {
    await recordJobRun(db, "backup", "ok");
    for (const sql of ["select * from ops.job_runs", "select * from ops.alert_log", "select * from ops.restore_fingerprint()",
      "insert into ops.error_events (source) values ('x')"]) {
      await expect(asUser(db, DEMO.ownerId, (tx) => tx.query(sql))).rejects.toThrow(/permission denied/);
    }
  });
});

describe("alert cycle", () => {
  it("delivers each problem once, retries failed deliveries, and sends an all-clear", async () => {
    const sent: Notice[] = [];
    let down = false;
    const notify = async (n: Notice) => { if (down) throw new Error("webhook down"); sent.push(n); };
    const now = () => new Date(Date.now() + 1_000);

    await recordJobRun(db, "backup", "ok");
    await recordJobRun(db, "subscription_expiry", "ok");
    await recordJobRun(db, "restore_drill", "ok");
    expect(await runAlertCycle(db, notify, now())).toMatchObject({ active: 0, sent: 0 });

    // Backup fails; a till goes silent holding unsynced bills.
    await trackedJob(db, "backup", async () => { throw new Error("storage quota exceeded"); }).catch(() => undefined);
    await recordHeartbeat(db, DEMO.cashierId, { deviceId: DEMO.deviceId, appVersion: "0.3.0", pendingCount: 4,
      oldestPendingAt: new Date(Date.now() - 3 * 3_600_000).toISOString(), rejectedCount: 0, storageFreeMb: 5_000 });
    await db.query("update public.devices set last_seen_at = now() - interval '2 hours' where id = $1", [DEMO.deviceId]);

    down = true;
    expect(await runAlertCycle(db, notify, now())).toMatchObject({ active: 3, sent: 0, failedDeliveries: 3 });
    down = false;
    expect(await runAlertCycle(db, notify, now())).toMatchObject({ active: 3, sent: 3 });
    expect(sent.map((n) => n.kind === "alert" && n.alert.key).sort()).toEqual([
      `device:${DEMO.deviceId}:silent_with_pending`, `device:${DEMO.deviceId}:sync_lag`, "job:backup:failed"]);
    expect(await runAlertCycle(db, notify, now())).toMatchObject({ active: 3, sent: 0 }); // no repeat spam

    // Fixed: backup succeeds and the till syncs.
    await recordJobRun(db, "backup", "ok");
    await recordHeartbeat(db, DEMO.cashierId, { deviceId: DEMO.deviceId, appVersion: "0.3.0", pendingCount: 0, oldestPendingAt: null, rejectedCount: 0, storageFreeMb: 5_000 });
    sent.length = 0;
    expect(await runAlertCycle(db, notify, now())).toMatchObject({ active: 0, resolved: 3 });
    expect(sent.every((n) => n.kind === "resolved")).toBe(true);
    expect(Number((await db.query<{ n: string }>("select count(*) as n from ops.alert_log where resolved_at is null")).rows[0]!.n)).toBe(0);
  }, 30_000);

  it("detects an error spike", async () => {
    for (let i = 0; i < 25; i++) await recordError(db, "sync-api", "timeout");
    const sent: Notice[] = [];
    await runAlertCycle(db, async (n) => { sent.push(n); }, new Date(Date.now() + 1_000));
    expect(sent.map((n) => n.kind === "alert" && n.alert.key)).toEqual(["errors:spike"]);
  });

  it("webhook notifier posts plain text and surfaces failures", async () => {
    const calls: { url: string; body: string }[] = [];
    const ok = webhookNotifier("https://alerts.example/hook", (async (url: string, init: RequestInit) => {
      calls.push({ url, body: String(init.body) }); return new Response(null, { status: 204 });
    }) as typeof fetch);
    await ok({ kind: "alert", alert: { key: "k", level: "critical", message: "backup failed", runbook: "support.md#backup-failed" } });
    expect(JSON.parse(calls[0]!.body).text).toMatch(/CRITICAL backup failed\nRunbook: support.md#backup-failed/);
    const bad = webhookNotifier("https://alerts.example/hook", (async () => new Response(null, { status: 500 })) as unknown as typeof fetch);
    await expect(bad({ kind: "resolved", key: "k", message: "m" })).rejects.toThrow(/500/);
  });
});
