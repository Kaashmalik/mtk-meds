import { NextResponse } from "next/server";
import { AuthError, signInWithPassword } from "@mtk/server";
import { CUSTOMER_COOKIE, setCustomerCookies } from "@/lib/customer";
import { throttleSignIn } from "@/lib/ratelimit";
import { authApi, authMode } from "@/lib/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/** Customer sign-in / sign-up (password) and sign-out. Staff and admin cookies are untouched. */
export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { action?: string; email?: unknown; password?: unknown };
  if (b.action === "signOut") {
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(CUSTOMER_COOKIE.access()); res.cookies.delete(CUSTOMER_COOKIE.refresh());
    return res;
  }
  if (authMode() !== "supabase") return NextResponse.json({ error: "development uses the demo customer" }, { status: 404 });
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  const password = typeof b.password === "string" ? b.password : "";
  if (!email || password.length < 8 || email.length > 254 || password.length > 200) return NextResponse.json({ error: "enter your email and a password of 8+ characters" }, { status: 400 });
  const limited = throttleSignIn(request, "customer", email);
  if (limited) return limited;
  try {
    const api = authApi();
    if (b.action === "signUp") {
      const r = await fetch(`${api.url.replace(/\/$/, "")}/auth/v1/signup`, { method: "POST", headers: { apikey: api.anonKey, "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
      if (r.status === 429) return NextResponse.json({ error: "too many attempts, wait a minute" }, { status: 429 });
      if (!r.ok) return NextResponse.json({ error: "could not create the account" }, { status: 400 });
      const j = (await r.json()) as { access_token?: string };
      if (!j.access_token) return NextResponse.json({ ok: true, confirm: true }); // e-mail confirmation required
    }
    const tokens = await signInWithPassword(api, email, password);
    const res = NextResponse.json({ ok: true });
    setCustomerCookies(res.cookies, tokens);
    return res;
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
    log.error("customer sign-in failed", err);
    return NextResponse.json({ error: "sign-in is unavailable right now" }, { status: 503 });
  }
}
