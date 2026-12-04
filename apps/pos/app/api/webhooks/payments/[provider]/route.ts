import { NextResponse } from "next/server";
import { handlePaymentWebhook } from "@mtk/server";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";

const MAX_BODY = 64 * 1024;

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
  const outcome = await handlePaymentWebhook(await getDb(), provider, secret, {
    timestamp: request.headers.get("x-mtk-timestamp") ?? "", signature: request.headers.get("x-mtk-signature") ?? "",
  }, body);
  if (outcome === "bad_signature") return NextResponse.json({ error: "bad signature" }, { status: 401 });
  // Duplicates and ignored events still answer 200 so the provider stops retrying.
  return NextResponse.json({ outcome });
}
