import { describe, expect, it } from "vitest";
import { dryRunOpeningStock, opsAlerts, planNotifications, type OpsSnapshot } from "../src/index";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const NOW = "2026-12-04T10:00:00.000Z";
const ago = (min: number) => new Date(Date.parse(NOW) - min * 60_000).toISOString();
const healthy: OpsSnapshot = {
  now: NOW,
  jobs: [
    { job: "backup", lastOkAt: ago(60), lastFailedAt: null, lastDetail: null },
    { job: "subscription_expiry", lastOkAt: ago(300), lastFailedAt: null, lastDetail: null },
    { job: "restore_drill", lastOkAt: ago(30 * 24 * 60), lastFailedAt: null, lastDetail: null },
  ],
  errorsInWindow: 2,
  errorBaselinePerWindow: 1,
  devices: [],
  currentAppVersion: "0.3.0",
};

describe("ops alerts", () => {
  it("a healthy platform raises nothing", () => {
    expect(opsAlerts(healthy)).toEqual([]);
  });

  it("backup failure is critical and points to the runbook", () => {
    const s = { ...healthy, jobs: healthy.jobs.map((j) => j.job === "backup" ? { ...j, lastFailedAt: ago(5), lastDetail: "disk full" } : j) };
    expect(opsAlerts(s)).toEqual([{ key: "job:backup:failed", level: "critical", message: expect.stringContaining("disk full"), runbook: "support.md#backup-failed" }]);
  });

  it("a later success clears a failure; a missing or stale job is overdue", () => {
    const s = { ...healthy, jobs: [
      { job: "backup", lastOkAt: ago(10), lastFailedAt: ago(60), lastDetail: "x" },
      { job: "restore_drill", lastOkAt: ago(100 * 24 * 60), lastFailedAt: null, lastDetail: null },
    ] };
    expect(opsAlerts(s).map((a) => a.key)).toEqual(["job:subscription_expiry:overdue", "job:restore_drill:overdue"]);
  });

  it("error spike needs both an absolute floor and a jump over baseline", () => {
    expect(opsAlerts({ ...healthy, errorsInWindow: 19, errorBaselinePerWindow: 0 })).toEqual([]);
    expect(opsAlerts({ ...healthy, errorsInWindow: 40, errorBaselinePerWindow: 10 })).toEqual([]);
    expect(opsAlerts({ ...healthy, errorsInWindow: 50, errorBaselinePerWindow: 2 }).map((a) => a.key)).toEqual(["errors:spike"]);
  });

  it("pages only for device problems that risk lost bills", () => {
    const device = { deviceId: "d1", name: "Till 1", tenantName: "Shifa", lastSeenAt: ago(120), pendingCount: 3, oldestPendingAt: ago(150),
      rejectedCount: 2, storageFreeMb: 900, appVersion: "0.2.0" };
    const alerts = opsAlerts({ ...healthy, devices: [device] });
    expect(alerts.map((a) => a.key)).toEqual(["device:d1:silent_with_pending", "device:d1:sync_lag"]);
    expect(alerts[0]!.message).toMatch(/^Shifa · /);
  });
});

describe("notification plan", () => {
  const a = { key: "job:backup:failed", level: "critical" as const, message: "m", runbook: "r" };
  const w = { key: "device:d1:sync_lag", level: "warning" as const, message: "m", runbook: "r" };

  it("sends new alerts once, then waits for the reminder interval", () => {
    expect(planNotifications([a, w], [], NOW).send).toHaveLength(2);
    const log = [{ key: a.key, level: a.level, lastSentAt: ago(30), resolvedAt: null }, { key: w.key, level: w.level, lastSentAt: ago(30), resolvedAt: null }];
    expect(planNotifications([a, w], log, NOW).send).toEqual([]);
    expect(planNotifications([a, w], [{ ...log[0]!, lastSentAt: ago(61) }, log[1]!], NOW).send).toEqual([a]);
  });

  it("re-sends on escalation or after an earlier resolution, and resolves cleared keys", () => {
    const log = [{ key: a.key, level: "warning" as const, lastSentAt: ago(1), resolvedAt: null }, { key: w.key, level: w.level, lastSentAt: ago(1), resolvedAt: ago(0.5) }];
    expect(planNotifications([a, w], log, NOW)).toEqual({ send: [a, w], resolve: [] });
    expect(planNotifications([], log, NOW)).toEqual({ send: [], resolve: [a.key] });
  });
});

describe("import templates", () => {
  it("the opening-stock template passes its own dry run", () => {
    const csv = readFileSync(join(import.meta.dirname, "../../../templates/import/opening_stock.csv"), "utf8");
    const r = dryRunOpeningStock(csv);
    expect(r.errors).toEqual([]);
    expect(r.duplicates).toEqual([]);
    expect(r.accepted.length).toBe(r.totalRows);
    expect(r.accepted[0]!.code).toMatch(/^0/); // leading zero kept
  });
});
