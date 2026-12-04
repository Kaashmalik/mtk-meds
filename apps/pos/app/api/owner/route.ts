import { NextResponse } from "next/server";
import { flagsFor, onboardingStatus, ownerDigest } from "@mtk/server";
import { errorResponse } from "@/lib/http";
import { getDb, requireUser } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Owner companion: today, exceptions, approvals, go-live checklist. Plan entitlement or feature flag "owner_mobile". */
export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  if (user.role !== "owner") return NextResponse.json({ error: "owners only" }, { status: 403 });
  const db = await getDb();
  try {
    const plan = (await db.query<{ plan_id: string; owner_mobile: boolean | null }>(
      `select s.plan_id, (p.entitlements->>'owner_mobile')::boolean as owner_mobile from public.subscriptions s
         join public.plans p on p.id = s.plan_id and p.version = s.plan_version where s.tenant_id = $1`, [user.tenantId])).rows[0];
    const flags = await flagsFor(db, { tenantId: user.tenantId, branchId: user.branchId, planId: plan?.plan_id });
    const enabled = flags.owner_mobile ?? plan?.owner_mobile === true;
    const onboarding = await onboardingStatus(db, user.userId, user.tenantId);
    if (!enabled) return NextResponse.json({ enabled: false, onboarding });
    return NextResponse.json({ enabled: true, digest: await ownerDigest(db, user.userId, user.tenantId), onboarding });
  } catch (err) { return errorResponse(err, "owner summary"); }
}
