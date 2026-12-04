import { AuthError, type AuthApiOptions, type StaffRole } from "./auth";
import { findUserByEmail } from "./admins";
import { asUser, type Database } from "./db";

export { findUserByEmail, grantPlatformAdmin } from "./admins";

/**
 * Production onboarding (previously only the demo seed could create a pharmacy):
 * inviting accounts by e-mail, creating a pharmacy with its owner and first till,
 * owner-managed staff, password set/reset, and authenticator enrolment for admins.
 */

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
/** Lower-cased e-mail, or null when it is not a plausible address. */
export const normaliseEmail = (raw: unknown): string | null => {
  const e = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return EMAIL.test(e) && e.length <= 254 ? e : null;
};

/** Server-only Supabase admin access (service-role key). Never sent to a browser. */
export interface AdminAuthApiOptions { url: string; serviceKey: string; fetchImpl?: typeof fetch }


export interface InviteResult { userId: string; invited: boolean }

/**
 * Find or invite an account. Existing accounts are reused (they sign in with their
 * current password). New accounts get the auth server's invitation e-mail, whose link
 * opens `redirectTo` to choose a password.
 * `api = null` is development only: creates a local account row without e-mail.
 */
export async function findOrInviteUser(db: Database, api: AdminAuthApiOptions | null, email: string, redirectTo: string): Promise<InviteResult> {
  const existing = await findUserByEmail(db, email);
  if (existing) return { userId: existing, invited: false };
  if (!api) {
    const { rows } = await db.query<{ id: string }>("insert into auth.users (id, email) values (gen_random_uuid(), $1) returning id", [email]);
    return { userId: rows[0]!.id, invited: false };
  }
  const res = await (api.fetchImpl ?? fetch)(`${api.url.replace(/\/$/, "")}/auth/v1/invite?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: "POST",
    headers: { apikey: api.serviceKey, authorization: `Bearer ${api.serviceKey}`, "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (res.status === 422) {
    // Created meanwhile (race) — use it.
    const again = await findUserByEmail(db, email);
    if (again) return { userId: again, invited: false };
  }
  if (res.status === 429) throw new AuthError("too many invitations, wait a minute and try again", 403);
  if (res.status === 400 || res.status === 422) {
    // Typically Supabase's built-in mailer refusing an address outside the project team (no custom SMTP yet).
    const j = (await res.json().catch(() => ({}))) as { msg?: string; message?: string; error_description?: string };
    const why = (j.msg ?? j.message ?? j.error_description ?? "").slice(0, 200);
    throw new AuthError(`the invitation e-mail could not be sent${why ? ` (${why})` : ""}; MTK Meds needs its e-mail (SMTP) set up — contact support`, 403);
  }
  if (!res.ok) throw new Error(`auth server answered ${res.status} to the invitation`);
  const j = (await res.json()) as { id?: string };
  if (!j.id) throw new Error("auth server returned no user id");
  return { userId: j.id, invited: true };
}

// ---------------------------------------------------------------- pharmacies (admin)

export interface NewTenantInput {
  name: string;
  branch: string;
  city: string;
  planId: string;
  ownerId: string;
  tillName: string;
  reason: string;
}
export interface NewTenant { tenantId: string; branchId: string; deviceId: string }

/** Verification admin or super admin. Creates pharmacy, branch, trial, owner membership and first till; audited. */
export async function createTenant(db: Database, adminId: string, i: NewTenantInput): Promise<NewTenant> {
  return asUser(db, adminId, async (tx) => (await tx.query<{ r: NewTenant }>(
    "select public.admin_create_tenant($1, $2, $3, $4, $5, $6, $7) as r",
    [i.name, i.branch, i.city, i.planId, i.ownerId, i.tillName, i.reason])).rows[0]!.r);
}

// ---------------------------------------------------------------- staff (owner)

export interface StaffMember { userId: string; email: string | null; role: StaffRole; active: boolean; createdAt: string }

export async function listStaff(db: Database, ownerId: string, tenantId: string): Promise<StaffMember[]> {
  return asUser(db, ownerId, async (tx) => (await tx.query<{ user_id: string; email: string | null; role: StaffRole; active: boolean; created_at: string }>(
    "select * from public.owner_list_staff($1)", [tenantId])).rows
    .map((r) => ({ userId: r.user_id, email: r.email, role: r.role, active: r.active, createdAt: new Date(r.created_at).toISOString() })));
}

export async function setStaff(db: Database, ownerId: string, tenantId: string, userId: string, role: StaffRole, active: boolean): Promise<void> {
  await asUser(db, ownerId, (tx) => tx.query("select public.owner_set_staff($1, $2, $3, $4)", [tenantId, userId, role, active]));
}

// ---------------------------------------------------------------- passwords

/**
 * Send a password-reset e-mail. Always resolves the same way whether or not the
 * account exists, so the form cannot be used to discover accounts.
 */
export async function requestPasswordReset(o: AuthApiOptions, email: string, redirectTo: string): Promise<void> {
  const res = await (o.fetchImpl ?? fetch)(`${o.url.replace(/\/$/, "")}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: "POST",
    headers: { apikey: o.anonKey, "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (res.status === 429) throw new AuthError("too many attempts, wait a minute and try again");
  if (!res.ok && res.status >= 500) throw new Error(`auth server answered ${res.status}`);
}

/** Proposed minimum: 10+ characters, not all one character class. */
export function passwordProblem(p: string): string | null {
  if (p.length < 10) return "use at least 10 characters";
  if (p.length > 200) return "use at most 200 characters";
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  if (classes < 2) return "mix letters with numbers or symbols";
  return null;
}

/** Set the password of the account holding `accessToken` (from an invite or reset link). */
export async function updatePassword(o: AuthApiOptions, accessToken: string, password: string): Promise<void> {
  const problem = passwordProblem(password);
  if (problem) throw new AuthError(problem, 401);
  const res = await (o.fetchImpl ?? fetch)(`${o.url.replace(/\/$/, "")}/auth/v1/user`, {
    method: "PUT",
    headers: { apikey: o.anonKey, authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (res.status === 401 || res.status === 403) throw new AuthError("this link has expired; ask for a new one");
  if (res.status === 422) {
    const j = (await res.json().catch(() => ({}))) as { msg?: string; message?: string };
    throw new AuthError(j.msg ?? j.message ?? "choose a different password", 401);
  }
  if (res.status === 429) throw new AuthError("too many attempts, wait a minute and try again");
  if (!res.ok) throw new Error(`auth server answered ${res.status}`);
}

// ---------------------------------------------------------------- admin authenticator enrolment

interface Factor { id: string; factor_type: string; status: string }

async function factors(o: AuthApiOptions, accessToken: string): Promise<Factor[]> {
  const res = await (o.fetchImpl ?? fetch)(`${o.url.replace(/\/$/, "")}/auth/v1/user`, {
    headers: { apikey: o.anonKey, authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new AuthError("session expired, sign in again");
  return ((await res.json()) as { factors?: Factor[] }).factors ?? [];
}

export async function hasVerifiedTotp(o: AuthApiOptions, accessToken: string): Promise<boolean> {
  return (await factors(o, accessToken)).some((f) => f.factor_type === "totp" && f.status === "verified");
}

export interface TotpEnrolment { factorId: string; qrCode: string; secret: string }

/**
 * Start authenticator setup for an admin who has none yet. Abandoned, unverified
 * attempts are removed first. Refused once a verified authenticator exists (changing
 * it needs a super admin to reset the factor in Supabase).
 */
export async function enrolTotp(o: AuthApiOptions, accessToken: string): Promise<TotpEnrolment> {
  const f = o.fetchImpl ?? fetch;
  const base = `${o.url.replace(/\/$/, "")}/auth/v1`;
  const headers = { apikey: o.anonKey, authorization: `Bearer ${accessToken}`, "content-type": "application/json" };
  const list = await factors(o, accessToken);
  if (list.some((x) => x.factor_type === "totp" && x.status === "verified")) throw new AuthError("an authenticator is already set up", 403);
  for (const stale of list.filter((x) => x.factor_type === "totp")) {
    await f(`${base}/factors/${encodeURIComponent(stale.id)}`, { method: "DELETE", headers }).catch(() => undefined);
  }
  const res = await f(`${base}/factors`, {
    method: "POST", headers, body: JSON.stringify({ factor_type: "totp", friendly_name: `MTK Meds admin ${new Date().toISOString().slice(0, 10)}` }),
  });
  if (res.status === 429) throw new AuthError("too many attempts, wait a minute and try again");
  if (!res.ok) throw new Error(`auth server answered ${res.status} to authenticator setup`);
  const j = (await res.json()) as { id?: string; totp?: { qr_code?: string; secret?: string } };
  if (!j.id || !j.totp?.qr_code || !j.totp.secret) throw new Error("auth server returned an incomplete authenticator setup");
  return { factorId: j.id, qrCode: qrImage(j.totp.qr_code), secret: j.totp.secret };
}

/**
 * The QR code as an inline image. Supabase returns raw SVG markup (older versions a data:
 * URI). Shown only through <img>, where SVG cannot run scripts; remote URLs are refused
 * (CSP allows data: images only).
 */
export function qrImage(raw: string): string {
  if (/^data:image\/(svg\+xml|png)[;,]/.test(raw)) return raw;
  const markup = raw.trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(markup)) return `data:image/svg+xml;base64,${Buffer.from(markup).toString("base64")}`;
  throw new Error("unexpected authenticator QR format");
}
