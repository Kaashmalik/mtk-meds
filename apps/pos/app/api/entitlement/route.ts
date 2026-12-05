import { NextResponse } from "next/server";
import { AuthError, issueTillEntitlement } from "@mtk/server";
import { entitlementKeys, getDb, requireUser } from "@/lib/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/** Signed "may this till start new sales, and until when offline" token (D-20). */
export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const keys = await entitlementKeys();
    const { token, payload } = await issueTillEntitlement(await getDb(), user.userId, user.deviceId, keys);
    return NextResponse.json({ token, payload, publicKey: keys.publicJwk });
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
    log.error("entitlement failed", err);
    return NextResponse.json({ error: "server unavailable" }, { status: 503 });
  }
}
