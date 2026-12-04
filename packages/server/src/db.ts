/**
 * Minimal database contract so the same services run on PGlite (local dev/tests,
 * no Docker) and on hosted PostgreSQL/Supabase in production.
 */
export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export interface Database extends Queryable {
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<unknown>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Run `fn` as an authenticated end user, exactly as Supabase/PostgREST does:
 * inside a transaction, switch to the `authenticated` role and set the JWT subject.
 * Every query in `fn` is therefore subject to RLS.
 */
export async function asUser<T>(db: Database, userId: string, fn: (tx: Queryable) => Promise<T>): Promise<T> {
  if (!UUID.test(userId)) throw new Error("invalid user id");
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    await tx.query("set local role authenticated");
    return fn(tx);
  });
}
