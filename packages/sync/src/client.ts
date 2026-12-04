import { summarizeQueue, type Operation, type SyncSummary } from "@mtk/domain";
import { setMeta, type MtkLocalDb } from "./db";

export type ServerStatus = "applied" | "duplicate" | "integrity_conflict" | "rejected" | "error";

export interface PushResponse {
  results: { opId: string; status: ServerStatus; message?: string }[];
}

/** How operations reach the server (fetch in the app, a direct call in tests). */
export type Transport = (ops: Operation[]) => Promise<PushResponse>;

export interface PushReport {
  sent: number;
  acked: number;
  rejected: number;
  failed: number;
  networkError?: string;
}

/**
 * Push pending operations in device-sequence order. The SAME operation identity
 * is resent until the server durably acknowledges it (applied or duplicate).
 * Integrity conflicts go to a review state; they are never deleted.
 */
export async function pushOnce(db: MtkLocalDb, transport: Transport, batchSize = 50, now = new Date()): Promise<PushReport> {
  const pending = await db.outbox.where("[state+deviceSeq]").between(["pending", 0], ["pending", Infinity]).limit(batchSize).toArray();
  if (pending.length === 0) return { sent: 0, acked: 0, rejected: 0, failed: 0 };

  let response: PushResponse;
  try {
    response = await transport(pending.map((p) => p.op));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db.outbox.bulkUpdate(pending.map((p) => ({ key: p.opId, changes: { attempts: p.attempts + 1, lastError: message } })));
    return { sent: pending.length, acked: 0, rejected: 0, failed: pending.length, networkError: message };
  }

  const byId = new Map(response.results.map((r) => [r.opId, r]));
  let acked = 0;
  let rejected = 0;
  let failed = 0;
  await db.transaction("rw", db.outbox, db.meta, async () => {
    for (const entry of pending) {
      const r = byId.get(entry.opId);
      if (r && (r.status === "applied" || r.status === "duplicate")) {
        await db.outbox.update(entry.opId, { state: "acked", ackedAt: now.toISOString(), lastError: undefined });
        acked++;
      } else if (r?.status === "integrity_conflict" || r?.status === "rejected") {
        await db.outbox.update(entry.opId, { state: "rejected", lastError: r.message ?? "integrity conflict" });
        rejected++;
      } else {
        await db.outbox.update(entry.opId, { attempts: entry.attempts + 1, lastError: r?.message ?? "no result from server" });
        failed++;
      }
    }
    if (acked > 0) await setMeta(db, "lastSyncAt", now.toISOString());
  });
  return { sent: pending.length, acked, rejected, failed };
}

/** Push until the queue is empty or a round makes no progress. */
export async function syncAll(db: MtkLocalDb, transport: Transport, now = new Date()): Promise<PushReport> {
  const total: PushReport = { sent: 0, acked: 0, rejected: 0, failed: 0 };
  for (let round = 0; round < 100; round++) {
    const r = await pushOnce(db, transport, 50, now);
    total.sent += r.sent;
    total.acked += r.acked;
    total.rejected += r.rejected;
    total.failed += r.failed;
    if (r.networkError) return { ...total, networkError: r.networkError };
    if (r.sent === 0 || r.acked + r.rejected === 0) break;
  }
  return total;
}

export interface QueueStatus extends SyncSummary {
  lastSyncAt: string | null;
  unsyncedValue: number;
}

/** Figures for the persistent sync bar: pending count, oldest pending, rejected, last sync. */
export async function queueStatus(db: MtkLocalDb): Promise<QueueStatus> {
  const entries = await db.outbox.toArray();
  const summary = summarizeQueue(entries.map((e) => ({ createdAt: e.createdAt, state: e.state })));
  const pendingIds = entries.filter((e) => e.state === "pending").map((e) => e.opId);
  const sales = await db.sales.bulkGet(pendingIds);
  const lastSyncAt = ((await db.meta.get("lastSyncAt"))?.value as string | undefined) ?? null;
  return { ...summary, lastSyncAt, unsyncedValue: sales.reduce((a, s) => a + (s?.total ?? 0), 0) };
}
