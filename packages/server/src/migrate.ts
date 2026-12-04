import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "./db";

const stripMeta = (sql: string) => sql.split("\n").filter((l) => !l.startsWith("\\")).join("\n");
const SHIM = "supabase/tests/00_supabase_shim.sql";

export interface MigrateOptions {
  /**
   * Apply the local Supabase shim (auth schema, roles) first. Only for PGlite and
   * plain PostgreSQL test databases — NEVER on Supabase, which provides the real
   * `auth` schema (the shim would replace `auth.uid()`).
   */
  shim: boolean;
  log?: (line: string) => void;
}

/** Migration files in apply order. */
export function migrationFiles(repoRoot: string, shim: boolean): string[] {
  const files = readdirSync(join(repoRoot, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()
    .map((f) => `supabase/migrations/${f}`);
  return shim ? [SHIM, ...files] : files;
}

/**
 * Apply every migration this database has not had yet, each in its own transaction,
 * recorded in `public._mtk_migrations`. Safe to run on every deploy; a failed file
 * rolls back completely and stops the run. Holds an advisory lock so two deploys
 * cannot migrate at once.
 */
export async function applyMigrations(db: Database, repoRoot: string, opts: MigrateOptions): Promise<string[]> {
  const log = opts.log ?? (() => undefined);
  if (!opts.shim) {
    const { rows } = await db.query<{ ok: boolean }>(
      "select exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'auth' and p.proname = 'uid') as ok");
    if (!rows[0]?.ok) throw new Error("auth.uid() is missing: this is not a Supabase database (use the shim only for local/test databases)");
  }
  await db.exec("create table if not exists public._mtk_migrations (name text primary key, applied_at timestamptz not null default now())");
  await db.exec("revoke all on public._mtk_migrations from public");
  const isApplied = async (file: string) =>
    (await db.query("select 1 from public._mtk_migrations where name = $1", [file])).rows.length > 0;
  const done: string[] = [];
  for (const file of migrationFiles(repoRoot, opts.shim)) {
    if (await isApplied(file)) continue;
    log(`migrate: ${file}`);
    const sql = stripMeta(readFileSync(join(repoRoot, file), "utf8"));
    const name = file.replace(/'/g, "''");
    // One simple-protocol call on one connection: BEGIN, a transaction-scoped lock (a
    // concurrent deploy waits here), the bookkeeping row first (a second runner then
    // fails on its primary key instead of applying the file twice), the file, COMMIT.
    try {
      await db.exec(`begin;\nselect pg_advisory_xact_lock(727274);\ninsert into public._mtk_migrations (name) values ('${name}');\n${sql}\n;\ncommit;`);
    } catch (err) {
      await db.exec("rollback").catch(() => undefined);
      if (await isApplied(file)) { log(`skip:    ${file} (applied by another runner)`); continue; }
      throw new Error(`${file} failed and was rolled back: ${err instanceof Error ? err.message : String(err)}`);
    }
    done.push(file);
  }
  return done;
}
