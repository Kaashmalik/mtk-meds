import "server-only";
import { AuthError, DEMO, createJwtVerifier, refreshSession, resolveAdminSession, type AdminSession, type TokenSet } from "@mtk/server";
import { authApi, authMode, getDb } from "./server";
import { log } from "@/lib/log";

/**
 * Admin console sessions. Separate cookies from till staff; never bound to a till.
 * Production requires MFA: the access token must be AAL2 (password + authenticator).
 */
const secure = () => process.env.NODE_ENV === "production";
export const ADMIN_COOKIE = {
  access: () => (secure() ? "__Host-mtk_admin_at" : "mtk_admin_at"),
  refresh: () => (secure() ? "__Host-mtk_admin_rt" : "mtk_admin_rt"),
  /** Holds the AAL1 token between password and code steps; 5 minutes. */
  pending: () => (secure() ? "__Host-mtk_admin_mfa" : "mtk_admin_mfa"),
};
/** Admin sessions are short: 8 hours of refresh, then sign in again. */
const ADMIN_REFRESH_SECONDS = 8 * 3600;

type Jar = Awaited<ReturnType<typeof import("next/headers").cookies>>;
const base = () => ({ httpOnly: true, sameSite: "strict" as const, secure: secure(), path: "/" });

export function setAdminCookies(jar: Pick<Jar, "set" | "delete">, tokens: TokenSet): void {
  jar.set(ADMIN_COOKIE.access(), tokens.accessToken, { ...base(), maxAge: tokens.expiresIn });
  jar.set(ADMIN_COOKIE.refresh(), tokens.refreshToken, { ...base(), maxAge: ADMIN_REFRESH_SECONDS });
  jar.delete(ADMIN_COOKIE.pending());
}
export function setPendingMfa(jar: Pick<Jar, "set">, accessToken: string): void {
  jar.set(ADMIN_COOKIE.pending(), accessToken, { ...base(), maxAge: 300 });
}
export function clearAdminCookies(jar: Pick<Jar, "delete">): void {
  for (const c of [ADMIN_COOKIE.access(), ADMIN_COOKIE.refresh(), ADMIN_COOKIE.pending()]) jar.delete(c);
}

export const DEMO_ADMINS = {
  super_admin: DEMO.superAdminId, super_admin_2: DEMO.superAdmin2Id, billing: DEMO.billingId, support: DEMO.supportId,
  verification: DEMO.verificationId, safety_officer: DEMO.safetyId, auditor: DEMO.auditorId,
} as const;
export type DemoAdmin = keyof typeof DEMO_ADMINS;

let verifier: ReturnType<typeof createJwtVerifier> | null = null;
const verify = (t: string) => (verifier ??= createJwtVerifier({ issuer: `${authApi().url.replace(/\/$/, "")}/auth/v1` }))(t);
export const verifyAdminToken = verify;

async function requireAal2(token: string): Promise<string> {
  const claims = await verify(token);
  if (claims.aal !== "aal2") throw new AuthError("admin sign-in needs your authenticator code", 401);
  return claims.sub;
}

export async function getAdminSession(): Promise<AdminSession & { demo: boolean }> {
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  if (authMode() === "demo") {
    const pick = jar.get("mtk_demo_admin")?.value as DemoAdmin | undefined;
    const userId = DEMO_ADMINS[pick && pick in DEMO_ADMINS ? pick : "super_admin"];
    return { ...(await resolveAdminSession(await getDb(), userId)), demo: true };
  }
  const access = jar.get(ADMIN_COOKIE.access())?.value;
  let userId: string;
  try {
    if (!access) throw new AuthError("token expired");
    userId = await requireAal2(access);
  } catch (err) {
    const refresh = jar.get(ADMIN_COOKIE.refresh())?.value;
    if (!(err instanceof AuthError) || err.message !== "token expired" || !refresh) throw err;
    const tokens = await refreshSession(authApi(), refresh);
    userId = await requireAal2(tokens.accessToken); // refresh keeps AAL2 only if the session reached it
    try { setAdminCookies(jar, tokens); } catch { /* read-only context */ }
  }
  return { ...(await resolveAdminSession(await getDb(), userId)), demo: false };
}

/** For admin route handlers: the session or the error response. */
export async function requireAdmin(): Promise<(AdminSession & { demo: boolean }) | Response> {
  try {
    return await getAdminSession();
  } catch (err) {
    if (err instanceof AuthError) return Response.json({ error: err.message, signIn: err.status === 401 }, { status: err.status });
    log.error("admin session check failed", err);
    return Response.json({ error: "server unavailable" }, { status: 503 });
  }
}
