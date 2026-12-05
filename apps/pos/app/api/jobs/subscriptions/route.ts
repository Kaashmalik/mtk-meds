import { NextResponse } from "next/server";
import { renderSubscriptionNotice, runSubscriptionCycle, type Database, type NoticeSender } from "@mtk/server";
import { jobAuthorised } from "@/lib/jobs";
import { getDb } from "@/lib/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";


/**
 * Email/SMS/push gateway for subscription notices: stage, dates and the rendered
 * English/Urdu text (no medicine or patient data). The gateway resolves the
 * tenant's contacts and delivers.
 */
function noticeSender(db: Database): NoticeSender | undefined {
  const url = process.env.MTK_NOTICE_WEBHOOK_URL;
  if (!url) return undefined;
  return async (n) => {
    const messages = await renderSubscriptionNotice(db, n); // English + Urdu text from the admin-edited templates
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: n.key, tenantId: n.tenantId, stage: n.stage, template: n.template, periodEnd: n.periodEnd, audiences: n.audiences, channels: n.channels.filter((c) => c !== "in_app"), messages }),
    });
    if (!res.ok) throw new Error(`notice gateway answered ${res.status}`);
  };
}

/**
 * Daily subscription job: schedule at 00:05 PKT (19:05 UTC) and after a payment is
 * recorded. Idempotent, so retries and double runs are harmless.
 * Call with `Authorization: Bearer $MTK_JOB_SECRET`.
 */
export async function POST(request: Request) {
  if (!jobAuthorised(request)) return NextResponse.json({ error: "not allowed" }, { status: 401 });
  try {
    const db = await getDb();
    const r = await runSubscriptionCycle(db, noticeSender(db));
    return NextResponse.json({ stateChanges: r.stateChanges, notices: r.notices.length, failedDeliveries: r.failedDeliveries });
  } catch (err) {
    log.error("subscription job failed", err);
    return NextResponse.json({ error: "job failed" }, { status: 500 });
  }
}
