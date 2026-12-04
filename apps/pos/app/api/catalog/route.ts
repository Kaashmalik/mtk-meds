import { NextResponse } from "next/server";
import { listCustomers, listSuppliers, loadBranchCatalog } from "@mtk/server";
import { getDb, requireUser } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Everything a till needs offline: catalogue + lots (safety status), look-alike list, customers, suppliers. */
export async function GET() {
  try {
    const user = await requireUser();
  if (user instanceof Response) return user;
    const db = await getDb();
    const [items, lasa, customers, suppliers] = await Promise.all([
      loadBranchCatalog(db, user.userId, user.branchId),
      db.query<{ name: string; display: string; grp: string }>("select name, display, grp from public.lasa_entries"),
      listCustomers(db, user.userId, user.tenantId),
      listSuppliers(db, user.userId, user.tenantId),
    ]);
    return NextResponse.json(
      { items, lasa: lasa.rows.map((r) => ({ name: r.name, display: r.display, group: r.grp })), customers, suppliers, safetyAt: new Date().toISOString() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 500 });
  }
}
