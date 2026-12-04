import { NextResponse } from "next/server";
import { AuthError, buildTenantExport, findOrInviteUser, listStaff, normaliseEmail, setStaff, type StaffRole, listBillingDocuments, setAutoRenew, decideCount, decideSupportAccess, enrolTill, listSupportAccess, requestOwnerExport, revokeSupportAccess, listComplaints, listDevices, listOpenConflicts, listPendingCounts, listStockExceptions, resolveConflict, revokeTill, setComplaintState } from "@mtk/server";
import { adminAuthApi, getDb, passwordLink, requireUser, storeExport } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Manager queue: pending counts, complaints, stock exceptions. Online only; RLS decides what each role sees. */
export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const db = await getDb();
  const [counts, complaints, exceptions, devices, conflicts, supportAccess, exports, billing, staff] = await Promise.all([
    listPendingCounts(db, user.userId, user.tenantId),
    listComplaints(db, user.userId, user.tenantId),
    listStockExceptions(db, user.userId, user.tenantId),
    listDevices(db, user.userId, user.tenantId),
    listOpenConflicts(db, user.userId, user.tenantId),
    user.role === "owner" ? listSupportAccess(db, user.userId, user.tenantId) : Promise.resolve([]),
    user.role === "owner" ? listExports(db, user.tenantId) : Promise.resolve([]),
    user.role === "owner" ? listBillingDocuments(db, user.userId, user.tenantId) : Promise.resolve([]),
    user.role === "owner" ? listStaff(db, user.userId, user.tenantId) : Promise.resolve([]),
  ]);
  const autoRenew = user.role === "owner"
    ? (await db.query<{ auto_renew: boolean }>("select auto_renew from public.subscriptions where tenant_id = $1", [user.tenantId])).rows[0]?.auto_renew ?? false
    : null;
  return NextResponse.json({ role: user.role, userId: user.userId, counts, complaints, exceptions, devices, conflicts, supportAccess, exports, billing, staff, autoRenew,
    currentVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? null });
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const db = await getDb();
  const body = (await request.json()) as { action?: string; id?: string; approve?: boolean; state?: string; note?: string; name?: string; email?: string; role?: string };
  const role = (STAFF_ROLES as readonly string[]).includes(body.role ?? "") ? (body.role as StaffRole) : null;
  try {
    if (body.action === "decideCount" && body.id) await decideCount(db, user.userId, body.id, body.approve === true);
    else if (body.action === "resolveConflict" && body.id && body.note) await resolveConflict(db, user.userId, Number(body.id), body.note);
    else if (body.action === "complaintState" && body.id && body.state) await setComplaintState(db, user.userId, body.id, body.state, body.note ?? "");
    else if (body.action === "enrolTill" && body.name) return NextResponse.json({ ok: true, deviceId: await enrolTill(db, user.userId, user.tenantId, user.branchId, body.name) });
    else if (body.action === "inviteStaff") {
      if (user.role !== "owner") return NextResponse.json({ error: "only the owner manages staff" }, { status: 403 });
      const email = normaliseEmail(body.email);
      if (!email || !role) return NextResponse.json({ error: "enter an e-mail and choose a role" }, { status: 400 });
      const invited = await findOrInviteUser(db, adminAuthApi(), email, passwordLink());
      await setStaff(db, user.userId, user.tenantId, invited.userId, role, true);
      return NextResponse.json({ ok: true, invited: invited.invited });
    }
    else if (body.action === "setStaff" && body.id && role) await setStaff(db, user.userId, user.tenantId, body.id, role, body.approve !== false);
    else if (body.action === "autoRenew") await setAutoRenew(db, user.userId, user.tenantId, body.approve === true);
    else if (body.action === "decideSupport" && body.id) await decideSupportAccess(db, user.userId, body.id, body.approve === true);
    else if (body.action === "revokeSupport" && body.id) await revokeSupportAccess(db, user.userId, body.id);
    else if (body.action === "requestExport") {
      // Owner-only (checked in the database). Small tenants build at once; the file stays private to the owner.
      const id = await requestOwnerExport(db, user.userId, user.tenantId);
      await buildTenantExport(db, id, storeExport);
      return NextResponse.json({ ok: true, exportId: id });
    }
    else if (body.action === "revokeTill" && body.id) {
      if (body.id === user.deviceId) return NextResponse.json({ error: "you cannot revoke the till you are using" }, { status: 400 });
      await revokeTill(db, user.userId, user.tenantId, body.id);
    }
    else return NextResponse.json({ error: "unknown action" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 403 });
  }
}

const STAFF_ROLES = ["owner", "pharmacist", "cashier", "buyer", "accountant"] as const;

async function listExports(db: Awaited<ReturnType<typeof getDb>>, tenantId: string) {
  return (await db.query<{ id: string; status: string; created_at: string }>(
    "select id, status, created_at from public.tenant_exports where tenant_id = $1 order by created_at desc limit 5", [tenantId])).rows
    .map((r) => ({ id: r.id, status: r.status, createdAt: new Date(r.created_at).toISOString() }));
}
