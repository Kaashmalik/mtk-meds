import { canonicalJson, sha256Hex } from "./canonical";

/**
 * Offline operation outbox (Master §3, D-22).
 * Every business action becomes an Operation with a globally unique id and a
 * per-device sequence number. The device retries the SAME operation until the
 * server acknowledges it; the server applies each id exactly once.
 */

export type OperationType =
  | "sale.completed"
  | "sale.returned"
  | "shift.closed"
  | "stock.received"
  | "stock.counted"
  | "complaint.registered"
  | "qr.verified"
  | "credit.payment"
  | "lot.hold"
  | "purchase.ordered"
  | "supplier.returned"
  | "supplier.credit_received"
  | "supplier.payment";

export interface Operation<T = unknown> {
  opId: string;
  tenantId: string;
  branchId: string;
  deviceId: string;
  deviceSeq: number;
  type: OperationType;
  payload: T;
  createdAt: string;
  payloadHash: string;
}

export type NewOperation<T> = Omit<Operation<T>, "opId" | "payloadHash" | "createdAt"> & {
  opId?: string;
  createdAt?: string;
};

function hashInput(op: Pick<Operation, "tenantId" | "branchId" | "deviceId" | "deviceSeq" | "type" | "payload">): string {
  return canonicalJson({
    tenantId: op.tenantId,
    branchId: op.branchId,
    deviceId: op.deviceId,
    deviceSeq: op.deviceSeq,
    type: op.type,
    payload: op.payload,
  });
}

export async function createOperation<T>(input: NewOperation<T>, now = new Date()): Promise<Operation<T>> {
  if (!Number.isSafeInteger(input.deviceSeq) || input.deviceSeq < 1) throw new Error("deviceSeq must start at 1");
  return {
    ...input,
    opId: input.opId ?? globalThis.crypto.randomUUID(),
    createdAt: input.createdAt ?? now.toISOString(),
    payloadHash: await sha256Hex(hashInput(input)),
  };
}

/** Server check: recompute the hash; never trust the one the client sent. */
export async function verifyOperationHash(op: Operation): Promise<boolean> {
  return (await sha256Hex(hashInput(op))) === op.payloadHash;
}

// ---------------------------------------------------------------------------
// Server-side exactly-once application (mirrors the DB unique constraint).
// ---------------------------------------------------------------------------

export interface IdempotencyRecord<R> {
  opId: string;
  payloadHash: string;
  result: R;
}

export interface IdempotencyStore<R> {
  get(opId: string): Promise<IdempotencyRecord<R> | undefined>;
  put(record: IdempotencyRecord<R>): Promise<void>;
}

export type ApplyOutcome<R> =
  | { status: "applied"; result: R }
  | { status: "duplicate"; result: R }
  | { status: "integrity-conflict"; reason: string };

export async function applyOnce<R>(
  store: IdempotencyStore<R>,
  op: Operation,
  handler: (op: Operation) => Promise<R>,
): Promise<ApplyOutcome<R>> {
  // Never trust the client hash: recompute it.
  const actual = await sha256Hex(hashInput(op));
  if (actual !== op.payloadHash) return { status: "integrity-conflict", reason: "payload does not match its hash" };
  const prior = await store.get(op.opId);
  if (prior) {
    return prior.payloadHash === actual
      ? { status: "duplicate", result: prior.result }
      : { status: "integrity-conflict", reason: "same operation id with a different payload" };
  }
  const result = await handler(op);
  await store.put({ opId: op.opId, payloadHash: actual, result });
  return { status: "applied", result };
}

/** Sequence numbers missing between the last acknowledged one and those received. */
export function findSequenceGaps(lastAcked: number, received: readonly number[]): number[] {
  const seen = new Set(received);
  const max = Math.max(lastAcked, ...received);
  const gaps: number[] = [];
  for (let s = lastAcked + 1; s <= max; s++) if (!seen.has(s)) gaps.push(s);
  return gaps;
}

/** Exponential backoff with full jitter, capped (ms). `random` is injectable for tests. */
export function retryDelay(attempt: number, random: () => number = Math.random, baseMs = 1_000, capMs = 60_000): number {
  const ceiling = Math.min(capMs, baseMs * 2 ** Math.max(0, attempt));
  return Math.floor(random() * ceiling);
}

export interface SyncSummary {
  pendingCount: number;
  oldestPendingAt: string | null;
  rejectedCount: number;
}

export function summarizeQueue(ops: readonly { createdAt: string; state: "pending" | "acked" | "rejected" }[]): SyncSummary {
  const pending = ops.filter((o) => o.state === "pending").map((o) => o.createdAt).sort();
  return {
    pendingCount: pending.length,
    oldestPendingAt: pending[0] ?? null,
    rejectedCount: ops.filter((o) => o.state === "rejected").length,
  };
}
