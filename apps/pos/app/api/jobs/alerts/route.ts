import { NextResponse } from "next/server";
import { runAlertCycle, webhookNotifier } from "@mtk/server";
import { jobAuthorised } from "@/lib/jobs";
import { getDb } from "@/lib/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/**
 * Ops alert cycle (docs/runbooks/support.md): schedule every 5 minutes.
 * ALERT_WEBHOOK_URL = on-call channel. ALERT_HEARTBEAT_URL (optional) is pinged after
 * every successful cycle for the external dead-man's switch.
 */
export async function POST(request: Request) {
  if (!jobAuthorised(request)) return NextResponse.json({ error: "not allowed" }, { status: 401 });
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return NextResponse.json({ error: "ALERT_WEBHOOK_URL is not configured" }, { status: 503 });
  try {
    const r = await runAlertCycle(await getDb(), webhookNotifier(url), new Date(), process.env.NEXT_PUBLIC_APP_VERSION ?? null);
    const beat = process.env.ALERT_HEARTBEAT_URL;
    if (beat) await fetch(beat, { method: "GET" }).catch(() => undefined);
    return NextResponse.json(r);
  } catch (err) {
    log.error("alert cycle failed", err);
    return NextResponse.json({ error: "alert cycle failed" }, { status: 500 });
  }
}
