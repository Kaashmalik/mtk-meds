// Shared by the operator scripts. Loaded directly by Node (type stripping), so only
// files with type-only relative imports are imported from ../src.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "../src/db.ts";
import { caCertFromEnv, openPostgres } from "../src/postgres.ts";

export const repoRoot = join(import.meta.dirname, "../../..");

/** Fill process.env from the git-ignored .env.supabase.local / .env.production.local without overriding real env. */
export function loadEnvFiles(): void {
  for (const name of [".env.supabase.local", ".env.production.local"]) {
    const file = join(repoRoot, name);
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2]!.replace(/^"(.*)"$/, "$1");
    }
  }
}

/** Literal for the Management API, which takes plain SQL text (standard_conforming_strings is on). */
function literal(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  const s = typeof v === "string" ? v : JSON.stringify(v);
  if (s.includes("\0")) throw new Error("NUL byte in parameter");
  return `'${s.replace(/'/g, "''")}'`;
}

/**
 * Database over the Supabase Management API (personal access token; no database password).
 * Every call is its own session, so `transaction` sends BEGIN…COMMIT as one script.
 */
export function managementApiDb(token: string, ref: string): Database {
  async function run<T>(sql: string): Promise<{ rows: T[] }> {
    const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ query: sql }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Management API ${res.status}: ${text.slice(0, 2000)}`);
    return { rows: text ? (JSON.parse(text) as T[]) : [] };
  }
  const bind = (sql: string, params: unknown[] = []) => sql.replace(/\$(\d+)/g, (_, n: string) => literal(params[Number(n) - 1]));
  return {
    query: (sql, params) => run(bind(sql, params)),
    exec: (sql) => run(sql),
    transaction: () => { throw new Error("transactions are not supported over the Management API; use exec with BEGIN/COMMIT"); },
  };
}

/**
 * Operator scripts (migrate, grants, cron) connect as the OPERATOR: MIGRATION_DATABASE_URL, else the
 * Management API token. They never use the app's DATABASE_URL, whose least-privilege role may not
 * change the schema. `{ as: "app" }` (e2e checks) uses DATABASE_URL like the running app.
 */
export function connect(opts: { as?: "operator" | "app" } = {}): { db: Database; via: string; close(): Promise<void> } {
  loadEnvFiles();
  const url = opts.as === "app" ? process.env.DATABASE_URL : process.env.MIGRATION_DATABASE_URL;
  if (url) {
    const ssl = process.env.DATABASE_SSL;
    const db = openPostgres({
      connectionString: url, max: 1,
      ssl: ssl === "disable" || ssl === "no-verify" || ssl === "verify" ? ssl : undefined,
      caCert: caCertFromEnv(process.env, repoRoot),
      statementTimeoutMs: 10 * 60_000,
      applicationName: "mtk-meds-ops",
    });
    return { db, via: opts.as === "app" ? "DATABASE_URL" : "MIGRATION_DATABASE_URL", close: () => db.close() };
  }
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  const ref = process.env.SUPABASE_PROJECT_REF;
  if (!token || !ref) throw new Error(`set ${opts.as === "app" ? "DATABASE_URL" : "MIGRATION_DATABASE_URL"}, or SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF (e.g. in .env.supabase.local)`);
  return { db: managementApiDb(token, ref), via: `Supabase Management API (${ref})`, close: async () => undefined };
}
