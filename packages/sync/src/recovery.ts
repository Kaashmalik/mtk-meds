import { createRecoveryFile, openRecoveryFile, type RecoveryFile } from "@mtk/domain";
import { getMeta, type DeviceIdentity, type MtkLocalDb } from "./db";

/**
 * Export operations that have NOT reached the server, encrypted, with their
 * original identities. Replaying the file on any till of the same pharmacy is
 * idempotent: operations the server already has come back as "duplicate".
 */
export async function exportRecovery(db: MtkLocalDb, passphrase: string, opts: { includeAcked?: boolean } = {}): Promise<RecoveryFile> {
  const identity = await getMeta<DeviceIdentity>(db, "identity");
  if (!identity) throw new Error("this till is not enrolled");
  const entries = await db.outbox.orderBy("deviceSeq").toArray();
  const ops = entries.filter((e) => opts.includeAcked || e.state !== "acked").map((e) => e.op);
  return createRecoveryFile(ops, { tenantId: identity.tenantId, deviceId: identity.deviceId }, passphrase);
}

/** Load a recovery file into this till's outbox as pending. Already-known operations are skipped. */
export async function importRecovery(db: MtkLocalDb, file: RecoveryFile, passphrase: string): Promise<{ added: number; skipped: number }> {
  const identity = await getMeta<DeviceIdentity>(db, "identity");
  if (!identity) throw new Error("this till is not enrolled");
  if (identity.tenantId !== file.tenantId) throw new Error("this recovery file belongs to another pharmacy");
  const ops = await openRecoveryFile(file, passphrase);
  let added = 0;
  let skipped = 0;
  await db.transaction("rw", db.outbox, async () => {
    for (const op of ops) {
      if (await db.outbox.get(op.opId)) { skipped++; continue; }
      await db.outbox.add({ opId: op.opId, deviceSeq: op.deviceSeq, type: op.type, op, state: "pending", attempts: 0, createdAt: op.createdAt });
      added++;
    }
  });
  return { added, skipped };
}

export interface HeartbeatStats {
  pendingCount: number;
  oldestPendingAt: string | null;
  rejectedCount: number;
  storageFreeMb: number | null;
}
