import "server-only";
import { AuthError, DEMO, createJwtVerifier, refreshSession, type TokenSet } from "@mtk/server";
import { authApi, authMode, getDb } from "./server";
import { log } from "@/lib/log";

/**
 * Marketplace customer sessions: ordinary sign-in, never bound to a till and never a
 * staff or admin identity. Separate httpOnly SameSite=Strict cookies.
 * Development uses the seeded demo customer.
 */
const secure = () => process.env.NODE_ENV === "production";
export const CUSTOMER_COOKIE = { access: () => (secure() ? "__Host-mtk_cust_at" : "mtk_cust_at"), refresh: () => (secure() ? "__Host-mtk_cust_rt" : "mtk_cust_rt") };

type Jar = Awaited<ReturnType<typeof import("next/headers").cookies>>;
export function setCustomerCookies(jar: Pick<Jar, "set">, t: TokenSet): void {
  const base = { httpOnly: true, sameSite: "strict" as const, secure: secure(), path: "/" };
  jar.set(CUSTOMER_COOKIE.access(), t.accessToken, { ...base, maxAge: t.expiresIn });
  jar.set(CUSTOMER_COOKIE.refresh(), t.refreshToken, { ...base, maxAge: 30 * 86_400 });
}

let verifier: ReturnType<typeof createJwtVerifier> | null = null;
const verify = (t: string) => (verifier ??= createJwtVerifier({ issuer: `${authApi().url.replace(/\/$/, "")}/auth/v1` }))(t);

export async function getCustomerId(): Promise<string> {
  if (authMode() === "demo") return DEMO.marketCustomerId;
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  const access = jar.get(CUSTOMER_COOKIE.access())?.value;
  try {
    if (!access) throw new AuthError("token expired");
    return (await verify(access)).sub;
  } catch (err) {
    const refresh = jar.get(CUSTOMER_COOKIE.refresh())?.value;
    if (!(err instanceof AuthError) || err.message !== "token expired" || !refresh) throw err;
    const t = await refreshSession(authApi(), refresh);
    try { setCustomerCookies(jar, t); } catch { /* read-only */ }
    return (await verify(t.accessToken)).sub;
  }
}

export async function requireCustomer(): Promise<string | Response> {
  try {
    const id = await getCustomerId();
    const has = (await (await getDb()).query("select 1 from public.market_customers where user_id = $1", [id])).rows.length === 1;
    if (!has) return Response.json({ error: "add your name and phone first", profile: true }, { status: 409 });
    return id;
  } catch (err) {
    if (err instanceof AuthError) return Response.json({ error: "sign in to order", signIn: true }, { status: 401 });
    log.error("customer session failed", err);
    return Response.json({ error: "server unavailable" }, { status: 503 });
  }
}
