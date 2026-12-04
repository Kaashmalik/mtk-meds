import type { AdminRole } from "@mtk/domain";
import type { Database } from "./db";

// Type-only imports: operator scripts load this file directly with Node.

/** The user's id if an account with this e-mail exists. Runs with the server's own database role. */
export async function findUserByEmail(db: Database, email: string): Promise<string | null> {
  const { rows } = await db.query<{ id: string }>("select id from auth.users where lower(email) = lower($1) limit 1", [email]);
  return rows[0]?.id ?? null;
}

/**
 * Deploy-time bootstrap: make an existing account a platform admin. Runs with the
 * server's own database role (not through the app), so only someone holding the
 * database URL can do it. Later admins are added the same way by an operator.
 */
export async function grantPlatformAdmin(db: Database, email: string, role: AdminRole): Promise<string> {
  const userId = await findUserByEmail(db, email);
  if (!userId) throw new Error(`no account with e-mail ${email}: create it in Supabase Auth first`);
  const member = await db.query("select 1 from public.memberships where user_id = $1 and active", [userId]);
  if (member.rows.length) throw new Error("this account is pharmacy staff; admins must use a separate account (D-19)");
  await db.query(
    `insert into public.platform_admins (user_id, role, active) values ($1, $2, true)
     on conflict (user_id) do update set role = excluded.role, active = true`, [userId, role]);
  await db.query(
    "insert into public.admin_audit_log (actor, action, reason, after) values (null, 'admin.granted', 'granted by operator with database access', $1::jsonb)",
    [JSON.stringify({ userId, role })]);
  return userId;
}

