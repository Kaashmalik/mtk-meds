import { PGlite } from "@electric-sql/pglite";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "./db";

const stripMeta = (sql: string) => sql.split("\n").filter((l) => !l.startsWith("\\")).join("\n");

/**
 * Embedded PostgreSQL for local development and tests (no Docker needed).
 * `dataDir` persists between runs; omit it for an in-memory database.
 * Production uses hosted PostgreSQL/Supabase with the same migrations.
 */
export async function openPglite(repoRoot: string, dataDir?: string): Promise<Database> {
  // PGlite does not create parent folders; a fresh checkout has no .data/ yet.
  if (dataDir && !/^[a-z]+:\/\//i.test(dataDir)) mkdirSync(dataDir, { recursive: true });
  const pg = await PGlite.create(dataDir);
  await migratePglite(pg, repoRoot);
  return wrapPglite(pg);
}

/** Apply any migrations this PGlite database has not had yet. */
export async function migratePglite(pg: PGlite, repoRoot: string): Promise<void> {
  // Track applied migrations so an existing local database receives new ones.
  await pg.exec("create table if not exists public._mtk_migrations (name text primary key, applied_at timestamptz not null default now())");
  const applied = new Set((await pg.query<{ name: string }>("select name from public._mtk_migrations")).rows.map((r) => r.name));
  const files = [
    "supabase/tests/00_supabase_shim.sql",
    ...readdirSync(join(repoRoot, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort().map((f) => `supabase/migrations/${f}`),
  ];
  for (const file of files) {
    if (applied.has(file)) continue;
    await pg.transaction(async (tx) => {
      await tx.exec(stripMeta(readFileSync(join(repoRoot, file), "utf8")));
      await tx.query("insert into public._mtk_migrations (name) values ($1)", [file]);
    });
  }
}

export function wrapPglite(pg: PGlite): Database {
  return {
    query: (sql, params) => pg.query(sql, params) as never,
    exec: (sql) => pg.exec(sql),
    transaction: (fn) => pg.transaction((tx) => fn({ query: (sql, params) => tx.query(sql, params) as never })),
  };
}
