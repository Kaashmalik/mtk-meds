import { NextResponse } from "next/server";
import { handlePaymentWebhook, recordError } from "@mtk/server";
import { log } from "@/lib/log";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";

const MAX_BODY = 64 * 1024;

/**
 * Anyone can send a request with a bad signature, so rejections are not written one row each:
 * at most one ops row per provider per 10 minutes (per server instance), carrying how many were
 * rejected in that window. A flood stays visible in platform health without filling ops.error_events
 * or tripping the error-spike alert. Failures after a VALID signature are recorded in full.
 */
const REJECT_WINDOW_MS = 10 * 60_000;
const rejected = new Map<string, { since: number; count: number }>();
function noteRejection(provider: string, now = Date.now()): string | null {
  const w = rejected.get(provider);
  if (w && now - w.since < REJECT_WINDOW_MS) { w.count++; return null; }
  const carried = w ? w.count : 0;  // rejections suppressed in the previous window
  rejected.set(provider, { since: now, count: 0 });
  return carried > 0
    ? `${provider}: bad signature or stale timestamp (+${carried} more in the previous 10 min)`
    : `${provider}: bad signature or stale timestamp`;
}

/**
 * Payment provider webhooks (dynamic Raast QR). Each provider has its own secret:
 * MTK_PSP_SECRET_<PROVIDER> (e.g. MTK_PSP_SECRET_DEMO). Headers: x-mtk-timestamp
 * (unix seconds) and x-mtk-signature (hex HMAC-SHA256 of "timestamp.body").
 * Unknown providers, bad signatures and replays older than 5 minutes are refused.
 */
export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (!/^[a-z0-9-]{2,30}$/.test(provider)) return NextResponse.json({ error: "unknown provider" }, { status: 404 });
  const secret = process.env[`MTK_PSP_SECRET_${provider.toUpperCase().replace(/-/g, "_")}`];
  if (!secret || secret.length < 16) return NextResponse.json({ error: "unknown provider" }, { status: 404 });
  const body = await request.text();
  if (body.length > MAX_BODY) return NextResponse.json({ error: "too large" }, { status: 413 });
  const db = await getDb();
  let outcome: Awaited<ReturnType<typeof handlePaymentWebhook>>;
  try {
    outcome = await handlePaymentWebhook(db, provider, secret, {
      timestamp: request.headers.get("x-mtk-timestamp") ?? "", signature: request.headers.get("x-mtk-signature") ?? "",
    }, body);
  } catch (err) {
    // Only reachable after a valid signature, so the provider caused it: record every one.
    // Shown in platform health and counted by the error-spike alert. No payload or secret in the detail.
    log.error("payment webhook failed", err);
    await recordError(db, "webhook_payment", `${provider}: processing failed`).catch(() => undefined);
    return NextResponse.json({ error: "could not process the event" }, { status: 500 });
  }
  if (outcome === "bad_signature") {
    const detail = noteRejection(provider);
    if (detail) await recordError(db, "webhook_payment", detail).catch(() => undefined);
    return NextResponse.json({ error: "bad signature" }, { status: 401 });
  }
  // Duplicates and ignored events still answer 200 so the provider stops retrying.
  return NextResponse.json({ outcome });
}
