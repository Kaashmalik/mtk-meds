import { NextResponse } from "next/server";
import { asUser, cancelMarketOrder, listMarketOrders, quoteMarketOrder, saveSellerSettings, updateMarketOrder } from "@mtk/server";
import { errorResponse } from "@/lib/http";
import { getDb, requireUser } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Online orders for the pharmacy, and the owner's online-ordering settings for this branch. */
export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const db = await getDb();
  const branch = (await db.query<Record<string, unknown>>(
    "select lat, lng, service_radius_km, marketplace_enabled, pickup_hours from public.branches where id = $1", [user.branchId])).rows[0];
  const refundsDue = user.role === "owner" ? await asUser(db, user.userId, async (tx) => (await tx.query<{ number: string; order_state: string; payment_state: string; refund_due_paisa: string }>(
    "select number, order_state, payment_state, refund_due_paisa from public.market_refund_reconciliation where tenant_id = $1 and refund_due_paisa > 0", [user.tenantId])).rows) : [];
  return NextResponse.json({ role: user.role, orders: await listMarketOrders(db, user.userId, user.tenantId), settings: branch, refundsDue }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const db = await getDb();
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = typeof b.id === "string" ? b.id : "";
  try {
    switch (b.action) {
      case "quote": await quoteMarketOrder(db, user.userId, id, b.accept === true, String(b.note ?? "").slice(0, 500),
        Array.isArray(b.lines) ? (b.lines as { lineId: number; packs: number }[]) : undefined); break;
      case "ready": await updateMarketOrder(db, user.userId, id, "ready"); break;
      case "collected": await updateMarketOrder(db, user.userId, id, "collected"); break;
      case "cancel": await cancelMarketOrder(db, user.userId, id, String(b.reason ?? "cancelled by pharmacy")); break;
      case "settings": await saveSellerSettings(db, user.userId, user.branchId, {
        lat: Number(b.lat), lng: Number(b.lng), serviceRadiusKm: Number(b.radius), enabled: b.enabled === true, pickupHours: String(b.pickupHours ?? ""),
      }); break;
      default: return NextResponse.json({ error: "unknown action" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) { return errorResponse(err, "online order"); }
}
