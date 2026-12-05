import { NextResponse } from "next/server";
import { AuthError, enrolTotp, hasVerifiedTotp, resolveAdminSession, signInWithPassword } from "@mtk/server";
import { setPendingMfa, verifyAdminToken } from "@/lib/admin";
import { throttleSignIn } from "@/lib/ratelimit";
import { authApi, authMode, getDb } from "@/lib/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/** Admin step 1: password. Only platform admins continue to the authenticator step. */
export async function POST(request: Request) {
  if (authMode() !== "supabase") return NextResponse.json({ error: "sign-in is not used in demo mode" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password || email.length > 254 || password.length > 200) return NextResponse.json({ error: "enter email and password" }, { status: 400 });
  const limited = throttleSignIn(request, "admin", email);
  if (limited) return limited;
  try {
    const tokens = await signInWithPassword(authApi(), email, password);
    const claims = await verifyAdminToken(tokens.accessToken);
    await resolveAdminSession(await getDb(), claims.sub);
    // First sign-in: no authenticator yet, so start setup; the first code both confirms it and signs in.
    const enrol = (await hasVerifiedTotp(authApi(), tokens.accessToken)) ? null : await enrolTotp(authApi(), tokens.accessToken);
    const res = NextResponse.json({ mfa: true, enrol });
    setPendingMfa(res.cookies, tokens.accessToken);
    return res;
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
    log.error("admin sign-in failed", err);
    return NextResponse.json({ error: "sign-in is unavailable right now" }, { status: 503 });
  }
}
