import { NextResponse } from "next/server";
import { listBillingDocuments } from "@mtk/server";
import { getAdminSession } from "@/lib/admin";
import { getDb, getSessionUser } from "@/lib/server";

export const dynamic = "force-dynamic";

/** One billing document for printing: admins (billing roles) or the pharmacy's owner/accountant (RLS decides). */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const db = await getDb();
  let userId: string | null = null;
  let tenantId: string | undefined;
  try { userId = (await getAdminSession()).userId; } catch {
    try { const u = await getSessionUser(); userId = u.userId; tenantId = u.tenantId; } catch { /* neither */ }
  }
  if (!userId) return NextResponse.json({ error: "sign in" }, { status: 401 });
  const doc = (await listBillingDocuments(db, userId, tenantId).catch(() => [])).find((d) => d.id === id);
  if (!doc) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(doc, { headers: { "cache-control": "no-store" } });
}
