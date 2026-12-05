import { OPS_JOBS, OPS_THRESHOLDS, opsAlerts, planNotifications, type AlertLogEntry, type OpsAlert, type OpsSnapshot } from "@mtk/domain";
import type { Database } from "./db";

/**
 * Platform alerting. These run with the platform's own service credentials
 * (schema `ops` is closed to pharmacy users), never as an end user.
 */

export async function recordJobRun(db: Database, job: string, status: "ok" | "failed", detail?: string, startedAt?: string): Promise<void> {
  await db.query("select ops.record_job_run($1, $2, $3::timestamptz, $4)", [job, status, startedAt ?? null, detail ?? null]);
}

/** Run a job and record its outcome; the error is re-thrown after it is recorded. */
export async function trackedJob<T>(db: Database, job: string, fn: () => Promise<T>): Promise<T> {
  const startedAt = new Date().toISOString();
  try {
    const result = await fn();
    await recordJobRun(db, job, "ok", undefined, startedAt);
    return result;
  } catch (err) {
    await recordJobRun(db, job, "failed", err instanceof Error ? err.message : String(err), startedAt);
    throw err;
  }
}

export async function recordError(db: Database, source: string, detail?: string): Promise<void> {
  await db.query("insert into ops.error_events (source, detail) values (left($1, 60), left($2, 2000))", [source, detail ?? null]);
}

export async function loadOpsSnapshot(db: Database, now: Date, currentAppVersion: string | null): Promise<OpsSnapshot> {
  const iso = now.toISOString();
  const jobs = (await db.query<{ job: string; last_ok_at: string | null; last_failed_at: string | null; last_detail: string | null }>(
    `select job,
            max(finished_at) filter (where status = 'ok')::text as last_ok_at,
            max(finished_at) filter (where status = 'failed')::text as last_failed_at,
            (array_agg(detail order by finished_at desc) filter (where status = 'failed'))[1] as last_detail
       from ops.job_runs where finished_at <= $1::timestamptz group by job`, [iso],
  )).rows.map((r) => ({ job: r.job, lastOkAt: r.last_ok_at, lastFailedAt: r.last_failed_at, lastDetail: r.last_detail }));

  const w = OPS_THRESHOLDS.errorWindowMinutes;
  const e = (await db.query<{ recent: string; day: string }>(
    `select count(*) filter (where at > $1::timestamptz - make_interval(mins => $2)) as recent,
            count(*) filter (where at <= $1::timestamptz - make_interval(mins => $2)) as day
       from ops.error_events where at > $1::timestamptz - interval '24 hours' - make_interval(mins => $2) and at <= $1::timestamptz`, [iso, w],
  )).rows[0]!;

  const devices = (await db.query<{ id: string; name: string; tenant_name: string; last_seen_at: string | null; pending_count: number;
    oldest_pending_at: string | null; rejected_count: number; storage_free_mb: number | null; app_version: string | null }>(
    `select d.id, d.name, t.name as tenant_name, d.last_seen_at::text, d.pending_count, d.oldest_pending_at::text,
            d.rejected_count, d.storage_free_mb, d.app_version
       from public.devices d join public.tenants t on t.id = d.tenant_id
      where d.revoked_at is null and d.last_seen_at is not null order by t.name, d.name`,
  )).rows.map((r) => ({ deviceId: r.id, name: r.name, tenantName: r.tenant_name, lastSeenAt: r.last_seen_at, pendingCount: r.pending_count,
    oldestPendingAt: r.oldest_pending_at, rejectedCount: r.rejected_count, storageFreeMb: r.storage_free_mb, appVersion: r.app_version }));

  return { now: iso, jobs, errorsInWindow: Number(e.recent), errorBaselinePerWindow: Number(e.day) / ((24 * 60) / w), devices, currentAppVersion };
}

export type Notice = { kind: "alert"; alert: OpsAlert } | { kind: "resolved"; key: string; message: string };
export type Notifier = (n: Notice) => Promise<void>;

/**
 * Posts `{ text }` JSON to a webhook (chat channel or SMS/WhatsApp gateway that
 * the on-call rota watches). Medicine names and patient data never go in alerts.
 */
export function webhookNotifier(url: string, fetchImpl: typeof fetch = fetch): Notifier {
  return async (n) => {
    const text = n.kind === "alert"
      ? `${n.alert.level === "critical" ? "🔴 CRITICAL" : "🟠 WARNING"} ${n.alert.message}\nRunbook: ${n.alert.runbook}`
      : `✅ Resolved: ${n.message}`;
    const res = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    if (!res.ok) throw new Error(`alert webhook answered ${res.status}`);
  };
}

export interface AlertCycleResult { active: number; sent: number; resolved: number; failedDeliveries: number }

/**
 * One alerting pass (schedule every 5 min). Idempotent: running it twice in a row
 * sends nothing new. A failed delivery is not marked sent, so it is retried next pass.
 */
export async function runAlertCycle(db: Database, notify: Notifier, now: Date = new Date(), currentAppVersion: string | null = null): Promise<AlertCycleResult> {
  return trackedJob(db, "alert_cycle", async () => {
    const iso = now.toISOString();
    const alerts = opsAlerts(await loadOpsSnapshot(db, now, currentAppVersion), OPS_JOBS);
    const log = (await db.query<{ key: string; level: AlertLogEntry["level"]; message: string; last_sent_at: string | null; resolved_at: string | null }>(
      "select key, level, message, last_sent_at::text, resolved_at::text from ops.alert_log",
    )).rows;
    const plan = planNotifications(alerts, log.map((l) => ({ key: l.key, level: l.level, lastSentAt: l.last_sent_at, resolvedAt: l.resolved_at })), iso);
    const toSend = new Set(plan.send.map((a) => a.key));
    let sent = 0;
    let failedDeliveries = 0;

    for (const a of alerts) {
      let delivered = false;
      if (toSend.has(a.key)) {
        try { await notify({ kind: "alert", alert: a }); delivered = true; sent++; } catch { failedDeliveries++; }
      }
      await db.query(
        `insert into ops.alert_log as l (key, level, message, first_seen_at, last_seen_at, last_sent_at, send_count)
         values ($1, $2, $3, $4, $4, case when $5 then $4::timestamptz end, case when $5 then 1 else 0 end)
         on conflict (key) do update set
           level = excluded.level, message = excluded.message, last_seen_at = excluded.last_seen_at,
           first_seen_at = case when l.resolved_at is not null then excluded.first_seen_at else l.first_seen_at end,
           resolved_at = null,
           last_sent_at = case when $5 then excluded.last_seen_at
                               when l.resolved_at is not null then null else l.last_sent_at end,
           send_count = l.send_count + case when $5 then 1 else 0 end`,
        [a.key, a.level, a.message, iso, delivered]);
    }

    let resolved = 0;
    for (const key of plan.resolve) {
      const entry = log.find((l) => l.key === key)!;
      if (entry.last_sent_at) {
        try { await notify({ kind: "resolved", key, message: entry.message }); } catch { failedDeliveries++; continue; }
      }
      await db.query("update ops.alert_log set resolved_at = $2 where key = $1", [key, iso]);
      resolved++;
    }
    return { active: alerts.length, sent, resolved, failedDeliveries };
  });
}

export interface FingerprintRow { tableName: string; rowCount: number; contentMd5: string }

/** Content fingerprint of every business table; equal fingerprints = faithful restore. */
export async function restoreFingerprint(db: Database): Promise<FingerprintRow[]> {
  return (await db.query<{ table_name: string; row_count: string; content_md5: string }>("select * from ops.restore_fingerprint()"))
    .rows.map((r) => ({ tableName: r.table_name, rowCount: Number(r.row_count), contentMd5: r.content_md5 }));
}

// ---------------------------------------------------------------- platform health panels (admin console)

/** INP target from the roadmap: p75 at or under 200 ms. */
export const INP_TARGET_MS = 200;

export interface OpsPanels {
  jobs: { job: string; lastOkAt: string | null; lastFailedAt: string | null; lastDetail: string | null; overdue: boolean; runbook: string }[];
  webhooks: {
    byProvider: { provider: string; events7d: number; lastAt: string | null }[];
    failures24h: number;
    recentFailures: { at: string; detail: string | null }[];
  };
  errors24h: { source: string; count: number }[];
  inp: { tillsReporting: number; p75Ms: number | null; overTarget: { tenantName: string; till: string; inpP75Ms: number }[] };
  openAlerts: { key: string; level: string; message: string; firstSeenAt: string }[];
}

/**
 * Operations data for platform health: jobs (backups, restore drills, subscriptions), payment
 * webhooks, error sources, till responsiveness and open alerts. Reads the `ops` schema, which
 * only the platform itself can reach: callers must have checked the admin's role first.
 * Error details never contain medicine or patient data (they are written by our own code).
 */
export async function loadOpsPanels(db: Database, now: Date = new Date()): Promise<OpsPanels> {
  const snap = await loadOpsSnapshot(db, now, null);
  const jobs = OPS_JOBS.map((spec) => {
    const j = snap.jobs.find((x) => x.job === spec.job);
    const lastOk = j?.lastOkAt ? Date.parse(j.lastOkAt) : null;
    return {
      job: spec.job, lastOkAt: j?.lastOkAt ?? null, lastFailedAt: j?.lastFailedAt ?? null, lastDetail: j?.lastDetail ?? null, runbook: spec.runbook,
      overdue: lastOk === null || now.getTime() - lastOk > spec.expectEveryMinutes * 60_000,
    };
  });
  const byProvider = (await db.query<{ provider: string; n: string; last_at: string | null }>(
    `select provider, count(*) filter (where received_at > now() - interval '7 days') as n, max(received_at)::text as last_at
       from public.payment_events group by provider order by provider`)).rows
    .map((r) => ({ provider: r.provider, events7d: Number(r.n), lastAt: r.last_at }));
  const wf = (await db.query<{ at: string; detail: string | null; n: string }>(
    `select at::text, detail, count(*) over () as n from ops.error_events
      where source like 'webhook%' and at > now() - interval '24 hours' order by at desc limit 5`)).rows;
  const errors24h = (await db.query<{ source: string; n: string }>(
    `select source, count(*) as n from ops.error_events where at > now() - interval '24 hours'
      group by source order by count(*) desc limit 8`)).rows.map((r) => ({ source: r.source, count: Number(r.n) }));
  const inpRows = (await db.query<{ tenant_name: string; till: string; inp: number }>(
    `select t.name as tenant_name, d.name as till, d.inp_p75_ms as inp from public.devices d join public.tenants t on t.id = d.tenant_id
      where d.revoked_at is null and d.inp_p75_ms is not null and d.last_seen_at > now() - interval '24 hours'
      order by d.inp_p75_ms desc`)).rows;
  const sorted = inpRows.map((r) => r.inp).sort((a, b) => a - b);
  const p75 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.75) - 1)]! : null;
  const openAlerts = (await db.query<{ key: string; level: string; message: string; first_seen_at: string }>(
    `select key, level, message, first_seen_at::text from ops.alert_log where resolved_at is null
      order by (level = 'critical') desc, first_seen_at limit 20`)).rows
    .map((r) => ({ key: r.key, level: r.level, message: r.message, firstSeenAt: r.first_seen_at }));
  return {
    jobs,
    webhooks: { byProvider, failures24h: Number(wf[0]?.n ?? 0), recentFailures: wf.map((r) => ({ at: r.at, detail: r.detail })) },
    errors24h,
    inp: { tillsReporting: inpRows.length, p75Ms: p75,
      overTarget: inpRows.filter((r) => r.inp > INP_TARGET_MS).slice(0, 10).map((r) => ({ tenantName: r.tenant_name, till: r.till, inpP75Ms: r.inp })) },
    openAlerts,
  };
}
