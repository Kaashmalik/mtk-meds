import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { DEMO, INP_TARGET_MS, asUser, loadOpsPanels, openPglite, recordError, recordHeartbeat, recordJobRun, seedDemo, type Database } from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
let db: Database;

beforeAll(async () => {
  db = await openPglite(repoRoot);
  await seedDemo(db);
}, 120_000);

describe("platform health: operations panels", () => {
  it("flags jobs that never ran, then shows the last good run", async () => {
    let p = await loadOpsPanels(db);
    expect(p.jobs.map((j) => j.job)).toEqual(["backup", "subscription_expiry", "restore_drill"]);
    expect(p.jobs.every((j) => j.overdue)).toBe(true);
    await recordJobRun(db, "backup", "ok");
    await recordJobRun(db, "restore_drill", "failed", "row counts differ");
    p = await loadOpsPanels(db);
    expect(p.jobs.find((j) => j.job === "backup")).toMatchObject({ overdue: false });
    expect(p.jobs.find((j) => j.job === "restore_drill")).toMatchObject({ overdue: true, lastDetail: "row counts differ" });
  });

  it("counts webhook failures in the last 24 h and keeps other errors separate", async () => {
    await recordError(db, "webhook_payment", "demo: bad signature or stale timestamp");
    await recordError(db, "webhook_payment", "demo: processing failed");
    await recordError(db, "subscription_notice", "x: gateway 500");
    const p = await loadOpsPanels(db);
    expect(p.webhooks.failures24h).toBe(2);
    expect(p.webhooks.recentFailures[0]!.detail).toBe("demo: processing failed");
    expect(p.errors24h).toEqual(expect.arrayContaining([{ source: "webhook_payment", count: 2 }, { source: "subscription_notice", count: 1 }]));
  });

  it("reports till INP p75 from heartbeats and lists slow tills", async () => {
    const beat = (inpP75Ms: number | null) => recordHeartbeat(db, DEMO.cashierId, {
      deviceId: DEMO.deviceId, appVersion: "test", pendingCount: 0, oldestPendingAt: null, rejectedCount: 0, storageFreeMb: 500, inpP75Ms,
    });
    await beat(INP_TARGET_MS + 140);
    let p = await loadOpsPanels(db);
    expect(p.inp).toMatchObject({ tillsReporting: 1, p75Ms: INP_TARGET_MS + 140 });
    expect(p.inp.overTarget[0]).toMatchObject({ inpP75Ms: INP_TARGET_MS + 140 });
    await beat(null); // too few interactions since the page opened: keep the last measurement
    p = await loadOpsPanels(db);
    expect(p.inp.p75Ms).toBe(INP_TARGET_MS + 140);
    await beat(120);
    p = await loadOpsPanels(db);
    expect(p.inp).toMatchObject({ p75Ms: 120, overTarget: [] });
  });

  it("still accepts the six-argument heartbeat (app and database deploy in either order)", async () => {
    await asUser(db, DEMO.cashierId, (tx) => tx.query("select public.device_heartbeat($1, $2, $3, $4, $5, $6)",
      [DEMO.deviceId, "old-app", 0, null, 0, 400]));
    expect((await loadOpsPanels(db)).inp.p75Ms).toBe(120);
  });
});
