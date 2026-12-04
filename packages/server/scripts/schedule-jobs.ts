// Schedule the app's background jobs inside Supabase (pg_cron + pg_net); no other scheduler needed.
//   pnpm jobs:schedule            create or update the three jobs
//   pnpm jobs:schedule --dry-run  show what would be scheduled
//   pnpm jobs:schedule --remove   remove them
// Needs MTK_PUBLIC_URL (https) and MTK_JOB_SECRET (from .env.production.local), and the
// Management API token or DATABASE_URL. The secret is kept in Supabase Vault, not in the job text.
import { connect, loadEnvFiles } from "./connect.ts";

const JOBS = [
  { name: "mtk_subscriptions", schedule: "5 19 * * *", path: "/api/jobs/subscriptions", note: "daily 00:05 PKT (19:05 UTC): expiry states, notices" },
  { name: "mtk_alerts", schedule: "*/5 * * * *", path: "/api/jobs/alerts", note: "every 5 min: ops alert cycle + heartbeat" },
  { name: "mtk_market", schedule: "*/5 * * * *", path: "/api/jobs/market", note: "every 5 min: release expired marketplace holds" },
] as const;

loadEnvFiles();
const remove = process.argv.includes("--remove");
const dry = process.argv.includes("--dry-run");
const base = (process.env.MTK_PUBLIC_URL ?? "").replace(/\/$/, "");
const secret = process.env.MTK_JOB_SECRET ?? "";
if (!remove && (!/^https:\/\/[^\s/]+/.test(base) || secret.length < 32)) {
  console.error("set MTK_PUBLIC_URL (https://…) and MTK_JOB_SECRET (32+ chars) in .env.production.local first (pnpm env:init creates the secret)");
  process.exit(2);
}
for (const j of JOBS) console.log(`${remove ? "remove" : dry ? "would schedule" : "schedule"}: ${j.name} [${j.schedule}] → ${remove ? "" : base}${j.path}  (${j.note})`);
if (dry) process.exit(0);

const { db, via, close } = connect();
try {
  console.log(`database: ${via}`);
  if (remove) {
    for (const j of JOBS) await db.query("select cron.unschedule(jobname) from cron.job where jobname = $1", [j.name]);
  } else {
    await db.exec("create extension if not exists pg_cron; create extension if not exists pg_net with schema extensions;");
    // Upsert the secret in Vault.
    await db.query(
      `select case when exists (select 1 from vault.secrets where name = 'mtk_job_secret')
                   then (select vault.update_secret(id, $1) from vault.secrets where name = 'mtk_job_secret')::text
                   else vault.create_secret($1, 'mtk_job_secret', 'Bearer secret for MTK Meds /api/jobs/*')::text end`, [secret]);
    for (const j of JOBS) {
      // The command reads the secret from Vault at run time; cron.schedule with an existing name replaces it.
      await db.query(
        `select cron.schedule($1, $2, format($f$select net.http_post(
            url := %L,
            headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
                         'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'mtk_job_secret')),
            body := '{}'::jsonb,
            timeout_milliseconds := 60000)$f$, $3::text))`, [j.name, j.schedule, `${base}${j.path}`]);
    }
  }
  const { rows } = await db.query<{ jobname: string; schedule: string; active: boolean }>(
    "select jobname, schedule, active from cron.job where jobname like 'mtk\_%' order by jobname");
  console.log(rows.length ? rows.map((r) => `  ${r.jobname} ${r.schedule} ${r.active ? "active" : "inactive"}`).join("\n") : "  (no MTK jobs scheduled)");
  if (!remove) console.log("Check runs later: select * from cron.job_run_details order by start_time desc limit 20; and net._http_response for HTTP status codes.");
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await close();
}
