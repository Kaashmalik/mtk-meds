import { NextResponse } from "next/server";
import { dueKhataReminders, sendKhataReminders, type SmsSender } from "@mtk/server";
import { errorResponse } from "@/lib/http";
import { getDb, requireUser } from "@/lib/server";

export const dynamic = "force-dynamic";

/** SMS gateway (optional). Messages carry only the customer's name, the pharmacy and the amount. */
function smsSender(): SmsSender | undefined {
  const url = process.env.MTK_SMS_WEBHOOK_URL;
  if (!url) return undefined;
  return async (to, text) => {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to, text }) });
    if (!res.ok) throw new Error(`sms gateway answered ${res.status}`);
  };
}

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try { return NextResponse.json({ due: await dueKhataReminders(await getDb(), user.userId, user.tenantId), sms: !!process.env.MTK_SMS_WEBHOOK_URL }); }
  catch (err) { return errorResponse(err, "khata reminders"); }
}

export async function POST() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try { return NextResponse.json(await sendKhataReminders(await getDb(), user.userId, user.tenantId, smsSender())); }
  catch (err) { return errorResponse(err, "sending reminders"); }
}
