import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AuthError, verifyTotp } from "@mtk/server";
import { ADMIN_COOKIE, setAdminCookies, verifyAdminToken } from "@/lib/admin";
import { throttleSignIn } from "@/lib/ratelimit";
import { authApi, authMode } from "@/lib/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/** Admin step 2: authenticator code. Upgrades the session to AAL2. */
export async function POST(request: Request) {
  if (authMode() !== "supabase") return NextResponse.json({ error: "not used in demo mode" }, { status: 404 });
  const pending = (await cookies()).get(ADMIN_COOKIE.pending())?.value;
  if (!pending) return NextResponse.json({ error: "enter your password first" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { code?: unknown; factorId?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.replace(/\s/g, "") : "";
  // Only during first setup: the factor the login step just created (must belong to this session's user).
  const factorId = typeof body?.factorId === "string" && /^[0-9a-f-]{36}$/i.test(body.factorId) ? body.factorId : undefined;
  // Codes are 6 digits: throttle per ADMIN ACCOUNT (verified token subject), so starting a new
  // password step does not reset the count; the auth server also limits verify attempts.
  let account: string;
  try { account = (await verifyAdminToken(pending)).sub; }
  catch { return NextResponse.json({ error: "enter your password first" }, { status: 401 }); }
  const limited = throttleSignIn(request, "mfa", account);
  if (limited) return limited;
  if (!/^\d{6}$/.test(code)) return NextResponse.json({ error: "enter the 6-digit code" }, { status: 400 });
  try {
    const tokens = await verifyTotp(authApi(), pending, code, factorId);
    if ((await verifyAdminToken(tokens.accessToken)).aal !== "aal2") throw new AuthError("authenticator check did not complete", 401);
    const res = NextResponse.json({ ok: true });
    setAdminCookies(res.cookies, tokens);
    return res;
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
    log.error("admin MFA failed", err);
    return NextResponse.json({ error: "sign-in is unavailable right now" }, { status: 503 });
  }
}
