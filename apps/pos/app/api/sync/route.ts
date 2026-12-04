import { NextResponse } from "next/server";
import type { Operation } from "@mtk/domain";
import { ingestBatch } from "@mtk/server";
import { getDb, requireUser } from "@/lib/server";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 2_000_000;

function looksLikeOperation(o: unknown): o is Operation {
  if (!o || typeof o !== "object") return false;
  const op = o as Record<string, unknown>;
  return ["opId", "tenantId", "branchId", "deviceId", "type", "payloadHash", "createdAt"].every((k) => typeof op[k] === "string")
    && Number.isSafeInteger(op.deviceSeq) && "payload" in op;
}

/** Receive queued device operations; each is applied exactly once (Master §3). */
export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return NextResponse.json({ error: "batch too large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const ops = (body as { ops?: unknown }).ops;
  if (!Array.isArray(ops) || !ops.every(looksLikeOperation)) {
    return NextResponse.json({ error: "expected { ops: Operation[] }" }, { status: 400 });
  }
  // Every operation must belong to the pharmacy of the signed-in till. (Other tills of the SAME
  // pharmacy are allowed: lost-till recovery replays a dead till's bills from a replacement. The
  // database also checks membership, device enrolment for tenant+branch, and role per operation.)
  if (ops.some((op) => op.tenantId !== user.tenantId)) {
    return NextResponse.json({ error: "operations belong to another pharmacy" }, { status: 403 });
  }
  const results = await ingestBatch(await getDb(), user.userId, ops);
  return NextResponse.json({ results });
}
