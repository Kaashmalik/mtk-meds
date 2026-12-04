import { verifyOperationHash, type Operation } from "@mtk/domain";
import { asUser, type Database } from "./db";

export type IngestStatus = "applied" | "duplicate" | "integrity_conflict" | "rejected" | "error";

export interface IngestResult {
  opId: string;
  status: IngestStatus;
  message?: string;
  result?: unknown;
}

const MAX_BATCH = 200;

/**
 * Apply a batch of device operations. Each operation runs in its OWN transaction,
 * so one bad operation never blocks or rolls back the others. Hashes are
 * recomputed on the server; the client's claim is not trusted.
 */
export async function ingestBatch(db: Database, userId: string, ops: readonly Operation[]): Promise<IngestResult[]> {
  if (ops.length > MAX_BATCH) throw new Error(`batch too large (max ${MAX_BATCH})`);
  const results: IngestResult[] = [];
  for (const op of ops) {
    if (!(await verifyOperationHash(op))) {
      results.push({ opId: op.opId, status: "integrity_conflict", message: "payload does not match its hash" });
      continue;
    }
    try {
      const r = await asUser(db, userId, async (tx) => {
        const { rows } = await tx.query<{ r: { status: IngestStatus; result?: unknown; reason?: string } }>(
          "select public.ingest_operation($1, $2, $3, $4, $5, $6, $7::jsonb, $8) as r",
          [op.opId, op.tenantId, op.branchId, op.deviceId, op.deviceSeq, op.type, JSON.stringify(op.payload), op.payloadHash],
        );
        return rows[0]!.r;
      });
      results.push({
        opId: op.opId,
        status: r.status,
        ...(r.result !== undefined && r.result !== null ? { result: r.result } : {}),
        ...(r.reason ? { message: r.reason } : {}),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // A business-rule refusal (RAISE in SQL, SQLSTATE P0001) will never succeed on retry:
      // send it to the review queue. Anything else (network, auth, outage) is retried.
      const code = (err as { code?: string }).code;
      results.push({ opId: op.opId, status: code === "P0001" ? "rejected" : "error", message });
    }
  }
  return results;
}
