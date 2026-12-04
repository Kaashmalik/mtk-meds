// Create (or rotate the password of) the least-privilege login role the app connects as,
// and write DATABASE_URL into the git-ignored .env.production.local:
//   pnpm db:app-role
// The app never needs the `postgres` password. The role can switch to `authenticated` /
// `anon` (RLS as the end user, exactly like Supabase's API) and bypasses RLS only for
// the server's own trusted steps (jobs, exports, session lookups), like `postgres` did.
// Run again after a migration adds a schema; table/function grants follow automatically.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect, repoRoot } from "./connect.ts";

const ROLE = "mtk_app";
const password = randomBytes(24).toString("base64url");
const { db, via, close } = connect();
try {
  console.log(`database: ${via}`);
  await db.exec(`
do $$ begin
  if not exists (select 1 from pg_roles where rolname = '${ROLE}') then
    create role ${ROLE} login bypassrls connection limit 40;
  end if;
end $$;
alter role ${ROLE} with login bypassrls password '${password}';
alter role ${ROLE} set statement_timeout = '30s';
grant authenticated, anon to ${ROLE};
grant usage on schema public, app, ops to ${ROLE};
grant select, insert, update, delete on all tables in schema public, app, ops to ${ROLE};
grant usage, select, update on all sequences in schema public, app, ops to ${ROLE};
grant execute on all functions in schema public, app, ops to ${ROLE};
grant usage on schema auth to ${ROLE};
grant select (id, email) on auth.users to ${ROLE};
alter default privileges for role postgres in schema public, app, ops grant select, insert, update, delete on tables to ${ROLE};
alter default privileges for role postgres in schema public, app, ops grant usage, select, update on sequences to ${ROLE};
alter default privileges for role postgres in schema public, app, ops grant execute on functions to ${ROLE};
revoke all on public._mtk_migrations from ${ROLE};
`);
  const ref = process.env.SUPABASE_PROJECT_REF;
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/database/pooler`, { headers: { authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}` } });
  const pool = ([] as { db_host: string; db_name: string }[]).concat(await res.json())[0];
  if (!pool?.db_host) throw new Error("could not read the pooler host");
  // Session mode (port 5432): the app pins one connection per transaction and sets the role inside it.
  const url = `postgres://${ROLE}.${ref}:${password}@${pool.db_host}:5432/${pool.db_name || "postgres"}`;

  const file = join(repoRoot, ".env.production.local");
  const lines = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("DATABASE_URL=")) : [];
  writeFileSync(file, `${[...lines, `DATABASE_URL=${url}`].join("\n")}\n`, { mode: 0o600 });
  console.log(`role ${ROLE} ready; DATABASE_URL (session pooler ${pool.db_host}:5432) written to ${file}`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await close();
}
