import { NextResponse } from "next/server";
import { listPurchaseOrders, listSupplierLedgers } from "@mtk/server";
import { getDb, requireUser } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const db = await getDb();
  const [ledgers, orders] = await Promise.all([listSupplierLedgers(db, user.userId, user.tenantId), listPurchaseOrders(db, user.userId, user.tenantId)]);
  return NextResponse.json({ ledgers, orders });
}
