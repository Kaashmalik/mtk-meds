// Apply pending migrations: `pnpm db:migrate` (add --dry-run to list them).
// Connects as the operator: MIGRATION_DATABASE_URL (e.g. the postgres user), else the Supabase
// Management API token from .env.supabase.local — never the app's least-privilege DATABASE_URL.
// Each file runs in its own transaction and is recorded in public._mtk_migrations,
// so re-running is a no-op. Run it as a deploy step BEFORE starting the new app version.
import { applyMigrations, migrationFiles } from "../src/migrate.ts";
import { connect, repoRoot } from "./connect.ts";

const { db, via, close } = connect();
const shim = process.argv.includes("--shim"); // plain PostgreSQL test databases only, never Supabase
try {
  console.log(`database: ${via}`);
  if (process.argv.includes("--dry-run")) {
    const exists = (await db.query<{ t: string | null }>("select to_regclass('public._mtk_migrations')::text as t")).rows[0]?.t;
    const applied = new Set(exists ? (await db.query<{ name: string }>("select name from public._mtk_migrations")).rows.map((r) => r.name) : []);
    const pending = migrationFiles(repoRoot, shim).filter((f) => !applied.has(f));
    console.log(`${applied.size} applied, ${pending.length} pending`);
    for (const f of pending) console.log(`would apply: ${f}`);
  } else {
    const done = await applyMigrations(db, repoRoot, { shim, log: console.log });
    console.log(done.length ? `applied ${done.length} migration(s)` : "migrations up to date");
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await close();
}
