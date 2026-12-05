import { NextResponse } from "next/server";
import { AuthError, createJwtVerifier, resolveStaffSession, signInWithPassword } from "@mtk/server";
import { throttleSignIn } from "@/lib/ratelimit";
import { authApi, authMode, getDb, setSessionCookies } from "@/lib/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Staff sign-in on a till. The till must already be enrolled to a pharmacy the
 * person belongs to; tokens go into httpOnly cookies, never to page scripts.
 */
export async function POST(request: Request) {
  if (authMode() !== "supabase") return NextResponse.json({ error: "sign-in is not used in demo mode" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown; deviceId?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const deviceId = typeof body?.deviceId === "string" ? body.deviceId.trim() : "";
  if (!email || !password || email.length > 254 || password.length > 200) return NextResponse.json({ error: "enter email and password" }, { status: 400 });
  const limited = throttleSignIn(request, "staff", email);
  if (limited) return limited;
  if (!UUID.test(deviceId)) return NextResponse.json({ error: "this till has no valid till ID — ask the owner to enrol it" }, { status: 400 });

  try {
    const api = authApi();
    const tokens = await signInWithPassword(api, email, password);
    const claims = await createJwtVerifier({ issuer: `${api.url.replace(/\/$/, "")}/auth/v1` })(tokens.accessToken);
    const session = await resolveStaffSession(await getDb(), claims.sub, deviceId);
    const res = NextResponse.json({ tenantId: session.tenantId, branchId: session.branchId, deviceId, role: session.role });
    setSessionCookies(res.cookies, tokens, deviceId);
    return res;
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
    log.error("sign-in failed", err);
    return NextResponse.json({ error: "sign-in is unavailable right now; keep billing offline and try again" }, { status: 503 });
  }
}
