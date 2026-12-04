import { createOperation, type Operation, type OperationType } from "@mtk/domain";
import { getMeta, type DeviceIdentity, type MtkLocalDb } from "./db";

/**
 * Queue a non-sale operation (shift close, QR verification, complaint …) with the
 * same guarantees as sales: next device sequence number, built outside the
 * transaction, committed atomically with an optimistic sequence check.
 */
export async function queueOperation<T>(db: MtkLocalDb, type: OperationType, payload: T, now = new Date()): Promise<Operation<T>> {
  const identity = await getMeta<DeviceIdentity>(db, "identity");
  if (!identity) throw new Error("this till is not enrolled");
  for (let attempt = 0; attempt < 5; attempt++) {
    const seq = (await getMeta<number>(db, "nextSeq")) ?? 1;
    const op = await createOperation({ ...identity, deviceSeq: seq, type, payload }, now);
    const ok = await db.transaction("rw", db.meta, db.outbox, async () => {
      if (((await db.meta.get("nextSeq"))?.value ?? 1) !== seq) return false;
      await db.meta.put({ key: "nextSeq", value: seq + 1 });
      await db.outbox.add({ opId: op.opId, deviceSeq: seq, type, op, state: "pending", attempts: 0, createdAt: op.createdAt });
      return true;
    });
    if (ok) return op;
  }
  throw new Error("could not reserve a sequence number; close other MTK tabs and try again");
}
