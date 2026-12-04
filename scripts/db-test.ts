// Run all migrations + database gate tests in PGlite (real PostgreSQL compiled to
// WebAssembly) — no Docker or virtualization needed. CI also runs the same SQL on
// a real PostgreSQL 17 container (scripts/db-test-docker.sh).
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const read = (p: string) =>
  readFileSync(join(root, p), "utf8")
    .split("\n")
    .filter((line) => !line.startsWith("\\")) // drop psql meta-commands
    .join("\n");
const sqlFiles = (dir: string, prefix = "") =>
  readdirSync(join(root, dir)).filter((f) => f.endsWith(".sql") && f.startsWith(prefix)).sort().map((f) => `${dir}/${f}`);

const db = await PGlite.create();
try {
  await db.exec(read("supabase/tests/00_supabase_shim.sql"));
  for (const f of sqlFiles("supabase/migrations")) {
    console.log(`migrate: ${f}`);
    await db.exec(read(f));
  }
  for (const f of sqlFiles("supabase/tests", "1")) {
    console.log(`test:    ${f}`);
    const results = await db.exec(read(f));
    const passed = results.some((r) => r.rows.some((row) => Object.values(row).includes("ALL DATABASE TESTS PASSED")));
    if (!passed) throw new Error(`${f} did not reach its final assertion`);
  }
  console.log("ALL DATABASE TESTS PASSED");
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await db.close();
}
