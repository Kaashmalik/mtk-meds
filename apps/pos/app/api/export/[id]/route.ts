import { asUser } from "@mtk/server";
import { getAdminSession } from "@/lib/admin";
import { getFile, signedDownload } from "@/lib/files";
import { getDb, getSessionUser } from "@/lib/server";

export const dynamic = "force-dynamic";

/**
 * Download a finished export: the pharmacy's owner (own pharmacy only), or a super
 * admin / auditor for an export approved through the two-person rule. RLS decides.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "not found" }, { status: 404 });
  const db = await getDb();
  const lookup = (userId: string, tenantId: string | null) => asUser(db, userId, async (tx) => (await tx.query<{ file_path: string | null; status: string }>(
    "select file_path, status from public.tenant_exports where id = $1 and ($2::uuid is null or tenant_id = $2::uuid)", [id, tenantId])).rows[0]);
  let row: { file_path: string | null; status: string } | undefined;
  const staff = await getSessionUser().catch(() => null);
  if (staff?.role === "owner") row = await lookup(staff.userId, staff.tenantId);
  if (!row) {
    const admin = await getAdminSession().catch(() => null);
    if (admin && (admin.role === "super_admin" || admin.role === "auditor")) row = await lookup(admin.userId, null);
  }
  if (!row) return Response.json({ error: "not found" }, { status: 404 });
  if (row.status !== "ready" || !row.file_path) return Response.json({ error: "export is not ready" }, { status: 409 });
  const key = `exports/${row.file_path}`;
  const filename = `mtk-export-${id}.json`;
  // Object storage: a 60-second private link (exports can exceed serverless response limits).
  const link = await signedDownload(key, filename).catch(() => null);
  if (link) return new Response(null, { status: 303, headers: { location: link, "cache-control": "no-store" } });
  const bytes = await getFile(key).catch(() => null);
  if (!bytes) return Response.json({ error: "file missing" }, { status: 410 });
  return new Response(bytes as unknown as BodyInit, {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="${filename}"`, "cache-control": "no-store" },
  });
}
