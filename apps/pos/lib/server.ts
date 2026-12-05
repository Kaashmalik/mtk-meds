import "server-only";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  AuthError, DEMO, createJwtVerifier, generateEntitlementKeys, importEntitlementKeys, caCertFromEnv, openPglite, openPostgres, refreshSession,
  resolveStaffSession, seedDemo, seedDemoHistory, type AdminAuthApiOptions, type AuthApiOptions, type Database, type EntitlementKeys, type StaffRole, type TenantExport, type TokenSet,
} from "@mtk/server";
import { putFile } from "./files";
import { log } from "@/lib/log";

/**
 * Server-side database + session for the POS.
 * Local development runs an embedded PostgreSQL (PGlite) seeded with a demo pharmacy,
 * so the app works without Docker or cloud accounts.
 * Production must set MTK_AUTH_MODE=supabase (JWT verification) — demo mode is refused.
 */
const repoRoot = join(process.cwd(), "../..");
let dbPromise: Promise<Database> | null = null;

export function getDb(): Promise<Database> {
  dbPromise ??= (async () => {
    const url = process.env.DATABASE_URL;
    if (url) {
      // Hosted PostgreSQL (Supabase). Schema changes are a deploy step (`pnpm db:migrate`), never done here.
      const ssl = process.env.DATABASE_SSL;
      return openPostgres({
        connectionString: url,
        max: Number(process.env.DATABASE_POOL_MAX) || 10,
        ssl: ssl === "disable" || ssl === "no-verify" || ssl === "verify" ? ssl : undefined,
        caCert: caCertFromEnv(process.env, repoRoot),
      });
    }
    if (process.env.NODE_ENV === "production" && process.env.MTK_ALLOW_PGLITE !== "1") {
      throw new Error("DATABASE_URL must be set in production (the embedded database is for development only)");
    }
    const db = await openPglite(repoRoot, process.env.MTK_PGLITE_DIR ?? join(repoRoot, ".data/pglite"));
    if (authMode() === "demo") {
      await seedDemo(db);
      // Sample history for the dashboard charts; opt out with MTK_DEMO_HISTORY=0.
      if (process.env.MTK_DEMO_HISTORY !== "0") await seedDemoHistory(db);
    }
    return db;
  })();
  // Do not cache a failure: the next request retries instead of failing until restart.
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

export function authMode(): "demo" | "supabase" {
  const mode = process.env.MTK_AUTH_MODE ?? (process.env.NODE_ENV === "production" ? "supabase" : "demo");
  if (mode === "demo" && process.env.NODE_ENV === "production" && process.env.MTK_ALLOW_DEMO !== "1") {
    throw new Error("demo auth is not allowed in production");
  }
  return mode === "supabase" ? "supabase" : "demo";
}

export interface SessionUser {
  userId: string;
  tenantId: string;
  branchId: string;
  deviceId: string;
}

export type DemoRole = "cashier" | "pharmacist" | "owner";
const DEMO_USERS: Record<DemoRole, string> = { cashier: DEMO.cashierId, pharmacist: DEMO.pharmacistId, owner: DEMO.ownerId };

// ---------------------------------------------------------------- production sign-in

/** Supabase project settings. Missing values stop the server rather than run unauthenticated. */
export function authApi(): AuthApiOptions {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error("SUPABASE_URL and SUPABASE_ANON_KEY must be set when MTK_AUTH_MODE=supabase");
  return { url, anonKey };
}

let verifier: ReturnType<typeof createJwtVerifier> | null = null;
function verifyToken(token: string) {
  verifier ??= createJwtVerifier({ issuer: `${authApi().url.replace(/\/$/, "")}/auth/v1` });
  return verifier(token);
}

/** Cookies are httpOnly (page scripts never see tokens), SameSite=Strict, and __Host- prefixed over HTTPS. */
const secure = () => process.env.NODE_ENV === "production";
export const COOKIE = {
  access: () => (secure() ? "__Host-mtk_at" : "mtk_at"),
  refresh: () => (secure() ? "__Host-mtk_rt" : "mtk_rt"),
  device: () => (secure() ? "__Host-mtk_device" : "mtk_device"),
};
const REFRESH_DAYS = 30;

type CookieJar = Awaited<ReturnType<typeof import("next/headers").cookies>>;
export function setSessionCookies(jar: Pick<CookieJar, "set">, tokens: TokenSet, deviceId: string): void {
  const base = { httpOnly: true, sameSite: "strict" as const, secure: secure(), path: "/" };
  jar.set(COOKIE.access(), tokens.accessToken, { ...base, maxAge: tokens.expiresIn });
  jar.set(COOKIE.refresh(), tokens.refreshToken, { ...base, maxAge: REFRESH_DAYS * 86_400 });
  jar.set(COOKIE.device(), deviceId, { ...base, maxAge: 365 * 86_400 });
}
export function clearSessionCookies(jar: Pick<CookieJar, "delete">): void {
  jar.delete(COOKIE.access());
  jar.delete(COOKIE.refresh());
}

/**
 * Resolve the signed-in user.
 * - Demo mode (development only): seeded users, role chosen by a dev-only cookie.
 * - Supabase mode: verify the access token; if it has expired, rotate it with the
 *   refresh token (route handlers may set cookies); then check membership of the
 *   pharmacy that owns this till. Throws AuthError (401/403) when not allowed.
 */
export async function getSessionUser(): Promise<SessionUser & { role: StaffRole }> {
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  if (authMode() === "demo") {
    const raw = jar.get("mtk_demo_role")?.value;
    const role: DemoRole = raw === "pharmacist" || raw === "owner" ? raw : "cashier";
    return { userId: DEMO_USERS[role], role, tenantId: DEMO.tenantId, branchId: DEMO.branchId, deviceId: DEMO.deviceId };
  }
  const deviceId = jar.get(COOKIE.device())?.value;
  if (!deviceId) throw new AuthError("sign in on this till first");
  const access = jar.get(COOKIE.access())?.value;
  let userId: string;
  try {
    if (!access) throw new AuthError("token expired");
    userId = (await verifyToken(access)).sub;
  } catch (err) {
    const refresh = jar.get(COOKIE.refresh())?.value;
    if (!(err instanceof AuthError) || err.message !== "token expired" || !refresh) throw err;
    const tokens = await refreshSession(authApi(), refresh); // rotates the refresh token
    userId = (await verifyToken(tokens.accessToken)).sub;
    try { setSessionCookies(jar, tokens, deviceId); } catch { /* read-only context: next request refreshes again */ }
  }
  return resolveStaffSession(await getDb(), userId, deviceId);
}

/**
 * For route handlers: the signed-in user, or the response to send instead
 * (401 sign in, 403 not allowed on this till, 503 auth or database unavailable).
 */
export async function requireUser(): Promise<(SessionUser & { role: StaffRole }) | Response> {
  try {
    return await getSessionUser();
  } catch (err) {
    if (err instanceof AuthError) return Response.json({ error: err.message, signIn: err.status === 401 }, { status: err.status });
    log.error("session check failed", err);
    return Response.json({ error: "server unavailable" }, { status: 503 });
  }
}

// ---------------------------------------------------------------- till entitlement signing key

let keysPromise: Promise<EntitlementKeys> | null = null;

/**
 * ECDSA P-256 key that signs till entitlement tokens.
 * Production: MTK_ENTITLEMENT_PRIVATE_JWK (JSON) is required, and the matching public
 * key should be baked into the till build as NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK.
 * Development: a key is generated once and kept in .data/ so restarts do not
 * invalidate tokens already on tills.
 */
export function entitlementKeys(): Promise<EntitlementKeys> {
  keysPromise ??= (async () => {
    const raw = process.env.MTK_ENTITLEMENT_PRIVATE_JWK;
    if (raw) return importEntitlementKeys(JSON.parse(raw) as JsonWebKey);
    if (process.env.NODE_ENV === "production") throw new Error("MTK_ENTITLEMENT_PRIVATE_JWK must be set in production");
    const file = join(repoRoot, ".data/entitlement-dev-key.json");
    if (existsSync(file)) return importEntitlementKeys(JSON.parse(readFileSync(file, "utf8")) as JsonWebKey);
    const { keys, privateJwk } = await generateEntitlementKeys();
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(privateJwk), { mode: 0o600 });
    return keys;
  })();
  keysPromise.catch(() => { keysPromise = null; });
  return keysPromise;
}

// ---------------------------------------------------------------- tenant exports

/** Full exports go to private file storage (lib/files.ts); the row keeps `<tenant>/<id>.json`. */
export async function storeExport(e: TenantExport): Promise<string> {
  const rel = `${e.tenantId}/${e.exportId}.json`;
  const body = JSON.stringify({ exportedAt: new Date().toISOString(), rowCounts: e.rowCounts, data: e.data });
  await putFile(`exports/${rel}`, new TextEncoder().encode(body), "application/json");
  return rel;
}

// ---------------------------------------------------------------- onboarding (invites, password links)

/**
 * Public address of this app, used in invitation and password-reset links.
 * Production: MTK_PUBLIC_URL (e.g. https://pos.mtkmeds.com); add `<url>/account/password`
 * to Supabase Auth → URL configuration → Redirect URLs.
 */
export function publicUrl(): string {
  const url = process.env.MTK_PUBLIC_URL;
  if (url) return url.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") throw new Error("MTK_PUBLIC_URL must be set in production");
  return "http://localhost:3100";
}
export const passwordLink = () => `${publicUrl()}/account/password`;

/**
 * Server-only Supabase admin access for sending invitations (SUPABASE_SERVICE_ROLE_KEY).
 * null in demo mode: invited accounts are created locally without e-mail.
 */
export function adminAuthApi(): AdminAuthApiOptions | null {
  if (authMode() === "demo") return null;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("SUPABASE_SERVICE_ROLE_KEY must be set to invite staff (server only, never NEXT_PUBLIC_)");
  return { url: authApi().url, serviceKey };
}
