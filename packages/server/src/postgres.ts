import { readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import pg from "pg";
import type { Database, Queryable } from "./db";

export interface PostgresOptions {
  /** postgres://user:pass@host:port/db — use Supabase's direct or session-pooler connection (not the transaction pooler). */
  connectionString: string;
  /** Max pooled connections per server process. */
  max?: number;
  /**
   * TLS: "verify" (default for remote hosts) checks the server certificate against `caCert`
   * (Supabase: download the project's CA from Database settings) or the system roots;
   * "no-verify" encrypts without checking (explicit opt-in only); "disable" for localhost/tests.
   */
  ssl?: "verify" | "no-verify" | "disable" | undefined;
  /** PEM CA certificate for "verify". */
  caCert?: string | undefined;
  /** Server-side statement timeout, ms. Protects the pool from runaway queries. */
  statementTimeoutMs?: number;
  /** Name shown in pg_stat_activity. */
  applicationName?: string;
}

/**
 * CA certificate from the environment: DATABASE_CA_CERT (PEM; "\n" escapes allowed) or
 * DATABASE_CA_CERT_FILE (path; relative paths resolve against `baseDir`). Supabase's public
 * root is kept in the repo at supabase/certs/supabase-root-2021.crt.
 */
export function caCertFromEnv(env: Record<string, string | undefined>, baseDir: string): string | undefined {
  if (env.DATABASE_CA_CERT) return env.DATABASE_CA_CERT.replace(/\\n/g, "\n");
  const file = env.DATABASE_CA_CERT_FILE;
  return file ? readFileSync(isAbsolute(file) ? file : join(baseDir, file), "utf8") : undefined;
}

const isLocal = (url: string) => /@(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(url);

/**
 * Hosted PostgreSQL (Supabase) for production. Same contract as the PGlite adapter:
 * `transaction` pins one pooled connection for BEGIN … COMMIT, so `asUser`'s
 * `set local role` and JWT claim stay inside that transaction and never leak to
 * another request.
 *
 * Migrations are NOT applied here: run `pnpm db:migrate` (or `supabase db push`)
 * as a deploy step, so a web process never changes the schema.
 */
export function openPostgres(opts: PostgresOptions): Database & { close(): Promise<void> } {
  const mode = opts.ssl ?? (isLocal(opts.connectionString) ? "disable" : "verify");
  const pool = new pg.Pool({
    connectionString: opts.connectionString,
    max: opts.max ?? 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: mode === "disable" ? undefined
      : mode === "no-verify" ? { rejectUnauthorized: false }
      : { rejectUnauthorized: true, ...(opts.caCert ? { ca: opts.caCert } : {}) },
    statement_timeout: opts.statementTimeoutMs ?? 30_000,
    application_name: opts.applicationName ?? "mtk-meds",
  });
  // An idle client losing its connection must not crash the process; the pool replaces it.
  pool.on("error", (err) => console.error("postgres pool client error", err.message));

  const run = <T>(c: pg.Pool | pg.PoolClient, sql: string, params?: unknown[]) =>
    c.query(sql, params as unknown[] | undefined) as unknown as Promise<{ rows: T[] }>;

  return {
    query: (sql, params) => run(pool, sql, params),
    // Simple-query protocol (no parameters) so multi-statement scripts run as one call.
    // A failed script that opened its own BEGIN would leave the connection inside an
    // aborted transaction, so roll back on the same connection before releasing it.
    async exec(sql) {
      const client = await pool.connect();
      let broken = false;
      try {
        return await client.query(sql);
      } catch (err) {
        try { await client.query("rollback"); } catch { broken = true; }
        throw err;
      } finally {
        client.release(broken);
      }
    },
    async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query("begin");
        const result = await fn({ query: (sql, params) => run(client, sql, params) });
        await client.query("commit");
        return result;
      } catch (err) {
        try { await client.query("rollback"); } catch { broken = true; }
        throw err;
      } finally {
        // A client whose rollback failed may hold a half-open transaction or role: discard it.
        client.release(broken);
      }
    },
    close: () => pool.end(),
  };
}
