import { NextResponse } from "next/server";
import { AuthError, flagsFor } from "@mtk/server";
import { authMode, getDb, getSessionUser } from "@/lib/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getSessionUser();
    const db = await getDb();
    // Trusted server reads (the till never sees other tenants' overrides or elevation rows).
    const plan = (await db.query<{ plan_id: string }>("select plan_id from public.subscriptions where tenant_id = $1", [user.tenantId])).rows[0]?.plan_id;
    const flags = await flagsFor(db, { tenantId: user.tenantId, branchId: user.branchId, planId: plan });
    const support = (await db.query<{ expires_at: string; break_glass: boolean }>(
      `select expires_at, break_glass from public.support_elevations
        where tenant_id = $1 and approved_at is not null and revoked_at is null and expires_at > now()
        order by expires_at desc limit 1`, [user.tenantId])).rows[0];
    return NextResponse.json({
      tenantId: user.tenantId, branchId: user.branchId, deviceId: user.deviceId, role: user.role, demo: authMode() === "demo", flags,
      supportAccess: support ? { until: new Date(support.expires_at).toISOString(), breakGlass: support.break_glass } : null,
    });
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message, signIn: true }, { status: err.status });
    log.error("session check failed", err);
    return NextResponse.json({ error: "server unavailable" }, { status: 503 });
  }
}
