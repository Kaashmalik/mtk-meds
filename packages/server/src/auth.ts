import type { AdminRole } from "@mtk/domain";
import { asUser, type Database } from "./db";

/**
 * Production sign-in (Phase 4): verify Supabase access tokens on the server and
 * resolve the user's pharmacy, branch and role from the till they are using.
 *
 * Tokens are checked locally against the project's published public keys (JWKS),
 * so the counter never calls the auth server per request. Only asymmetric keys
 * (ES256, RS256) are accepted; "none" and shared-secret HS256 tokens are refused.
 */

export class AuthError extends Error {
  constructor(message: string, readonly status: 401 | 403 = 401) { super(message); }
}

export interface AccessClaims { sub: string; exp: number; role: string; aal?: string; sessionId?: string; email?: string }

interface Jwk { kid?: string; kty: string; alg?: string; crv?: string; use?: string; x?: string; y?: string; n?: string; e?: string }

const ALGS = {
  ES256: { import: { name: "ECDSA", namedCurve: "P-256" }, verify: { name: "ECDSA", hash: "SHA-256" } },
  RS256: { import: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, verify: { name: "RSASSA-PKCS1-v1_5" } },
} as const;
type Alg = keyof typeof ALGS;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const b64urlBytes = (s: string) => Uint8Array.from(Buffer.from(s, "base64url"));
const b64urlJson = (s: string): unknown => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

export interface VerifierOptions {
  /** e.g. https://<ref>.supabase.co/auth/v1 */
  issuer: string;
  audience?: string;
  /** Defaults to `${issuer}/.well-known/jwks.json`. */
  jwksUrl?: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** Allowed clock difference, seconds. */
  leewaySeconds?: number;
}

/** Keys are cached 10 min (Supabase's own edge cache); an unknown key id triggers at most one refetch per minute. */
export function createJwtVerifier(opts: VerifierOptions) {
  const audience = opts.audience ?? "authenticated";
  const jwksUrl = opts.jwksUrl ?? `${opts.issuer.replace(/\/$/, "")}/.well-known/jwks.json`;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const now = opts.now ?? (() => Date.now());
  const leeway = opts.leewaySeconds ?? 30;
  let keys: Map<string, { alg: Alg; key: CryptoKey }> = new Map();
  let fetchedAt = 0;

  async function loadKeys(): Promise<void> {
    const res = await fetchImpl(jwksUrl, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`signing keys unavailable (${res.status})`);
    const { keys: list } = (await res.json()) as { keys?: Jwk[] };
    const next = new Map<string, { alg: Alg; key: CryptoKey }>();
    for (const jwk of list ?? []) {
      const alg: Alg | null = jwk.kty === "EC" && jwk.crv === "P-256" ? "ES256" : jwk.kty === "RSA" ? "RS256" : null;
      if (!alg || !jwk.kid || (jwk.use && jwk.use !== "sig")) continue;
      next.set(jwk.kid, { alg, key: await crypto.subtle.importKey("jwk", jwk as JsonWebKey, ALGS[alg].import, false, ["verify"]) });
    }
    keys = next;
    fetchedAt = now();
  }

  async function keyFor(kid: string) {
    if (now() - fetchedAt > 10 * 60_000) await loadKeys();
    if (!keys.has(kid) && now() - fetchedAt > 60_000) await loadKeys();
    return keys.get(kid);
  }

  return async function verify(token: string): Promise<AccessClaims> {
    const parts = token.split(".");
    if (parts.length !== 3) throw new AuthError("malformed token");
    let header: { alg?: string; kid?: string; typ?: string };
    let claims: Record<string, unknown>;
    try {
      header = b64urlJson(parts[0]!) as typeof header;
      claims = b64urlJson(parts[1]!) as Record<string, unknown>;
    } catch {
      throw new AuthError("malformed token");
    }
    if (header.alg !== "ES256" && header.alg !== "RS256") throw new AuthError("token algorithm not accepted");
    if (!header.kid) throw new AuthError("token has no key id");
    const entry = await keyFor(header.kid);
    if (!entry || entry.alg !== header.alg) throw new AuthError("unknown signing key");
    const ok = await crypto.subtle.verify(ALGS[entry.alg].verify, entry.key, b64urlBytes(parts[2]!), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) throw new AuthError("bad signature");

    const t = Math.floor(now() / 1000);
    if (typeof claims.exp !== "number" || claims.exp + leeway < t) throw new AuthError("token expired");
    if (typeof claims.nbf === "number" && claims.nbf - leeway > t) throw new AuthError("token not yet valid");
    if (claims.iss !== opts.issuer) throw new AuthError("wrong issuer");
    const aud = claims.aud;
    if (!(aud === audience || (Array.isArray(aud) && aud.includes(audience)))) throw new AuthError("wrong audience");
    if (typeof claims.sub !== "string" || !UUID.test(claims.sub)) throw new AuthError("token has no user");
    if (claims.role !== "authenticated") throw new AuthError("not a signed-in user");
    return {
      sub: claims.sub, exp: claims.exp, role: claims.role,
      ...(typeof claims.aal === "string" && { aal: claims.aal }),
      ...(typeof claims.session_id === "string" && { sessionId: claims.session_id }),
      ...(typeof claims.email === "string" && { email: claims.email }),
    };
  };
}

export type StaffRole = "owner" | "pharmacist" | "cashier" | "buyer" | "accountant";
export interface StaffSession { userId: string; tenantId: string; branchId: string; deviceId: string; role: StaffRole }

/**
 * Which pharmacy, branch and role does this signed-in user act as on this till?
 * Runs under RLS as the user: a till of a pharmacy they do not belong to is invisible.
 * Refused: unknown or revoked till, inactive membership, pharmacy archived or offboarding.
 */
export async function resolveStaffSession(db: Database, userId: string, deviceId: string): Promise<StaffSession> {
  if (!UUID.test(deviceId)) throw new AuthError("this till is not enrolled", 403);
  const row = await asUser(db, userId, async (tx) => (await tx.query<{ tenant_id: string; branch_id: string; role: StaffRole; lifecycle: string }>(
    `select d.tenant_id, d.branch_id, m.role, t.lifecycle
       from public.devices d
       join public.memberships m on m.tenant_id = d.tenant_id and m.user_id = auth.uid() and m.active
       join public.tenants t on t.id = d.tenant_id
      where d.id = $1 and d.revoked_at is null`, [deviceId])).rows[0]);
  if (!row) throw new AuthError("you cannot use this till: it is not enrolled, was revoked, or belongs to a pharmacy you are not part of", 403);
  if (row.lifecycle === "archived" || row.lifecycle === "offboarding") throw new AuthError("this pharmacy's account is closed", 403);
  return { userId, tenantId: row.tenant_id, branchId: row.branch_id, deviceId, role: row.role };
}

// ---------------------------------------------------------------------------
// Password sign-in via the auth server's REST API (server-side only, so the
// tokens can live in httpOnly cookies and never reach page scripts).
// ---------------------------------------------------------------------------

export interface TokenSet { accessToken: string; refreshToken: string; expiresIn: number }

export interface AuthApiOptions { url: string; anonKey: string; fetchImpl?: typeof fetch }

async function tokenCall(o: AuthApiOptions, grant: "password" | "refresh_token", body: object): Promise<TokenSet> {
  const res = await (o.fetchImpl ?? fetch)(`${o.url.replace(/\/$/, "")}/auth/v1/token?grant_type=${grant}`, {
    method: "POST",
    headers: { apikey: o.anonKey, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 400 || res.status === 401) throw new AuthError(grant === "password" ? "wrong email or password" : "session expired, sign in again");
  if (res.status === 429) throw new AuthError("too many attempts, wait a minute and try again");
  if (!res.ok) throw new Error(`auth server answered ${res.status}`);
  const j = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!j.access_token || !j.refresh_token) throw new Error("auth server returned no tokens");
  return { accessToken: j.access_token, refreshToken: j.refresh_token, expiresIn: j.expires_in ?? 3600 };
}

export const signInWithPassword = (o: AuthApiOptions, email: string, password: string) => tokenCall(o, "password", { email, password });
export const refreshSession = (o: AuthApiOptions, refreshToken: string) => tokenCall(o, "refresh_token", { refresh_token: refreshToken });

/**
 * Second step for admins: prove a verified TOTP factor. Returns AAL2 tokens; the
 * AAL1 refresh token can no longer mint AAL2 sessions (auth server rule).
 */
export async function verifyTotp(o: AuthApiOptions, accessToken: string, code: string, enrollingFactorId?: string): Promise<TokenSet> {
  const f = o.fetchImpl ?? fetch;
  const base = `${o.url.replace(/\/$/, "")}/auth/v1`;
  const headers = { apikey: o.anonKey, authorization: `Bearer ${accessToken}`, "content-type": "application/json" };
  const user = await f(`${base}/user`, { headers });
  if (!user.ok) throw new AuthError("session expired, sign in again");
  const factors = ((await user.json()) as { factors?: { id: string; factor_type: string; status: string }[] }).factors ?? [];
  // A verified authenticator always wins; the enrolling factor is used only during first setup.
  const totp = factors.find((x) => x.factor_type === "totp" && x.status === "verified")
    ?? (enrollingFactorId ? factors.find((x) => x.factor_type === "totp" && x.id === enrollingFactorId) : undefined);
  if (!totp) throw new AuthError("set up an authenticator app for this admin account first", 403);
  const ch = await f(`${base}/factors/${encodeURIComponent(totp.id)}/challenge`, { method: "POST", headers, body: "{}" });
  if (ch.status === 429) throw new AuthError("too many attempts, wait a minute and try again");
  if (!ch.ok) throw new Error(`auth server answered ${ch.status}`);
  const challengeId = ((await ch.json()) as { id: string }).id;
  const v = await f(`${base}/factors/${encodeURIComponent(totp.id)}/verify`, { method: "POST", headers, body: JSON.stringify({ challenge_id: challengeId, code }) });
  if (v.status === 400 || v.status === 422) throw new AuthError("wrong code");
  if (v.status === 429) throw new AuthError("too many attempts, wait a minute and try again");
  if (!v.ok) throw new Error(`auth server answered ${v.status}`);
  const j = (await v.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!j.access_token || !j.refresh_token) throw new Error("auth server returned no tokens");
  return { accessToken: j.access_token, refreshToken: j.refresh_token, expiresIn: j.expires_in ?? 3600 };
}

// ---------------------------------------------------------------------------
// Platform admins (separate identities, never till-bound; D-19)
// ---------------------------------------------------------------------------

export interface AdminSession { userId: string; role: AdminRole }

/** The caller must be an active platform admin (checked under RLS as that user). */
export async function resolveAdminSession(db: Database, userId: string): Promise<AdminSession> {
  const row = await asUser(db, userId, async (tx) => (await tx.query<{ role: AdminRole }>(
    "select role from public.platform_admins where user_id = auth.uid() and active")).rows[0]);
  if (!row) throw new AuthError("this account is not an MTK Meds admin", 403);
  return { userId, role: row.role };
}

/** Revokes the user's refresh tokens. The access token stays valid until it expires (≤ 1 h). */
export async function signOut(o: AuthApiOptions, accessToken: string): Promise<void> {
  await (o.fetchImpl ?? fetch)(`${o.url.replace(/\/$/, "")}/auth/v1/logout`, {
    method: "POST", headers: { apikey: o.anonKey, authorization: `Bearer ${accessToken}` },
  }).catch(() => undefined);
}

// ---------------------------------------------------------------------------
// Till enrolment and revocation (owner only, enforced by RLS on devices).
// ---------------------------------------------------------------------------

/** Create a till for a branch; staff then sign in on it with its ID. */
export async function enrolTill(db: Database, userId: string, tenantId: string, branchId: string, name: string): Promise<string> {
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new AuthError("give the till a name", 403);
  return asUser(db, userId, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.devices (tenant_id, branch_id, name)
       select $1, b.id, $3 from public.branches b where b.id = $2 and b.tenant_id = $1 returning id`, [tenantId, branchId, clean]);
    if (!rows[0]) throw new AuthError("branch not found", 403);
    return rows[0].id;
  }).catch((err: unknown) => {
    // 42501 = row-level security refused the insert: not the owner.
    if ((err as { code?: string } | null)?.code === "42501") throw new AuthError("only the owner can enrol a till", 403);
    // P0001 = plan limit or subscription state refused it (message is for the owner).
    if ((err as { code?: string } | null)?.code === "P0001") throw new AuthError((err as Error).message, 403);
    throw err;
  });
}

/**
 * Lost or stolen till: it can no longer sign in or sync. Bills it never sent can
 * still be recovered from its encrypted recovery copy on a replacement till.
 */
export async function revokeTill(db: Database, userId: string, tenantId: string, deviceId: string): Promise<void> {
  const n = await asUser(db, userId, async (tx) => (await tx.query<{ id: string }>(
    "update public.devices set revoked_at = now() where id = $1 and tenant_id = $2 and revoked_at is null returning id", [deviceId, tenantId])).rows.length);
  if (n !== 1) throw new AuthError("only the owner can revoke a till", 403);
}
