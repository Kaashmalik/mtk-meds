import { NextResponse } from "next/server";
import { acceptMarketQuote, cancelMarketOrder, listMarketOrders, myPrescriptions, placeMarketOrder, saveCustomerProfile, sharePrescription, withdrawPrescription } from "@mtk/server";
import { getCustomerId, requireCustomer } from "@/lib/customer";
import { errorResponse } from "@/lib/http";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const customer = await requireCustomer();
  if (customer instanceof Response) return customer;
  const db = await getDb();
  return NextResponse.json({ orders: await listMarketOrders(db, customer), prescriptions: await myPrescriptions(db, customer) }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const db = await getDb();
  try {
    if (b.action === "profile") {
      const name = typeof b.name === "string" ? b.name.trim() : "";
      const phone = typeof b.phone === "string" ? b.phone.trim() : "";
      if (!name || !/^[0-9+ -]{7,20}$/.test(phone)) return NextResponse.json({ error: "enter your name and a phone number" }, { status: 400 });
      await saveCustomerProfile(db, await getCustomerId(), name, phone);
      return NextResponse.json({ ok: true });
    }
    const customer = await requireCustomer();
    if (customer instanceof Response) return customer;
    const id = typeof b.id === "string" ? b.id : "";
    switch (b.action) {
      case "place": {
        // Online payment only once a licensed provider is contracted and wired (MTK_MARKET_ONLINE_PAYMENTS=1).
        if (b.paymentMode === "online" && process.env.MTK_MARKET_ONLINE_PAYMENTS !== "1") {
          return NextResponse.json({ error: "online payment is not available yet; pay at the counter when you collect" }, { status: 400 });
        }
        const lines = Array.isArray(b.lines) ? (b.lines as { packId?: unknown; packs?: unknown }[]).map((l) => ({ packId: String(l.packId), packs: Math.trunc(Number(l.packs)) })) : [];
        return NextResponse.json({ ok: true, id: await placeMarketOrder(db, customer, String(b.branchId), lines, b.paymentMode === "online" ? "online" : "at_pickup") });
      }
      case "accept": await acceptMarketQuote(db, customer, id); break;
      case "cancel": await cancelMarketOrder(db, customer, id, typeof b.reason === "string" ? b.reason : "customer cancelled"); break;
      case "shareRx": await sharePrescription(db, customer, String(b.rxId), id, String(b.consent ?? "")); break;
      case "withdrawRx": await withdrawPrescription(db, customer, String(b.rxId)); break;
      default: return NextResponse.json({ error: "unknown action" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) { return errorResponse(err, "order"); }
}
