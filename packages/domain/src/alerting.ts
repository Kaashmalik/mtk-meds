import { deviceAlerts, type DeviceHealth } from "./hardening";

// ---------------------------------------------------------------------------
// Platform alerting (Phase 3): sync lag, failed jobs, error spikes, backups,
// restore drills. Pure rules here; the server loads the snapshot and delivers.
// ---------------------------------------------------------------------------

export interface JobSpec {
  job: string;
  /** Alert when no successful run within this many minutes. */
  expectEveryMinutes: number;
  /** Runbook section an on-call person should open. */
  runbook: string;
}

const DAY = 24 * 60;

/**
 * Jobs the platform must run. Thresholds are proposed defaults; tune after the pilot.
 * The alert cycle itself is watched by an external dead-man's switch (runbook), not here.
 */
export const OPS_JOBS: readonly JobSpec[] = [
  { job: "backup", expectEveryMinutes: DAY + 120, runbook: "support.md#backup-failed" },
  { job: "subscription_expiry", expectEveryMinutes: DAY + 60, runbook: "support.md#job-failed" },
  { job: "restore_drill", expectEveryMinutes: 92 * DAY, runbook: "restore-drill.md" },
];

export interface JobState { job: string; lastOkAt: string | null; lastFailedAt: string | null; lastDetail: string | null }

export interface OpsSnapshot {
  now: string;
  jobs: JobState[];
  /** Error events in the last `errorWindowMinutes`. */
  errorsInWindow: number;
  /** Average errors per window over the previous 24 h (baseline). */
  errorBaselinePerWindow: number;
  devices: (DeviceHealth & { tenantName: string })[];
  currentAppVersion: string | null;
}

export const OPS_THRESHOLDS = { errorWindowMinutes: 15, errorSpikeMin: 20, errorSpikeFactor: 5, repeatCriticalMinutes: 60, repeatWarningMinutes: 24 * 60 } as const;

export interface OpsAlert { key: string; level: "critical" | "warning"; message: string; runbook: string }

export function opsAlerts(s: OpsSnapshot, jobs: readonly JobSpec[] = OPS_JOBS): OpsAlert[] {
  const now = Date.parse(s.now);
  const alerts: OpsAlert[] = [];

  for (const spec of jobs) {
    const st = s.jobs.find((j) => j.job === spec.job);
    const okAt = st?.lastOkAt ? Date.parse(st.lastOkAt) : null;
    const failedAt = st?.lastFailedAt ? Date.parse(st.lastFailedAt) : null;
    const critical = spec.job === "backup";
    if (failedAt !== null && (okAt === null || failedAt > okAt)) {
      alerts.push({ key: `job:${spec.job}:failed`, level: critical ? "critical" : "warning", runbook: spec.runbook,
        message: `${spec.job} failed at ${st!.lastFailedAt}${st!.lastDetail ? `: ${st!.lastDetail}` : ""}` });
    } else if (okAt === null || (now - okAt) / 60_000 > spec.expectEveryMinutes) {
      alerts.push({ key: `job:${spec.job}:overdue`, level: critical ? "critical" : "warning", runbook: spec.runbook,
        message: okAt === null ? `${spec.job} has never succeeded` : `${spec.job} last succeeded ${Math.round((now - okAt) / 3_600_000)} h ago` });
    }
  }

  const t = OPS_THRESHOLDS;
  if (s.errorsInWindow >= t.errorSpikeMin && s.errorsInWindow >= t.errorSpikeFactor * Math.max(1, s.errorBaselinePerWindow)) {
    alerts.push({ key: "errors:spike", level: "critical", runbook: "support.md#error-spike",
      message: `${s.errorsInWindow} errors in ${t.errorWindowMinutes} min (normal ≈ ${s.errorBaselinePerWindow.toFixed(1)})` });
  }

  for (const d of s.devices) {
    for (const a of deviceAlerts(d, new Date(now), s.currentAppVersion)) {
      // Fleet-wide paging only for what risks lost bills; the rest stays in the pharmacy's Manage screen.
      if (a.kind !== "silent_with_pending" && a.kind !== "sync_lag" && a.kind !== "low_storage") continue;
      alerts.push({ key: `device:${d.deviceId}:${a.kind}`, level: a.level, runbook: "support.md#sync-lag", message: `${d.tenantName} · ${a.message}` });
    }
  }
  return alerts;
}

export interface AlertLogEntry { key: string; level: "critical" | "warning"; lastSentAt: string | null; resolvedAt: string | null }

export interface NotificationPlan {
  /** Alerts to send now: new, escalated, reopened, or due a reminder. */
  send: OpsAlert[];
  /** Keys that were open and are now clear: send an "all clear" once. */
  resolve: string[];
}

/** Decide what to deliver so the on-call phone gets each problem once, with spaced reminders. */
export function planNotifications(alerts: readonly OpsAlert[], log: readonly AlertLogEntry[], now: string): NotificationPlan {
  const at = Date.parse(now);
  const byKey = new Map(log.map((l) => [l.key, l]));
  const send = alerts.filter((a) => {
    const prev = byKey.get(a.key);
    if (!prev || prev.resolvedAt || !prev.lastSentAt) return true;
    if (a.level === "critical" && prev.level === "warning") return true;
    const repeat = a.level === "critical" ? OPS_THRESHOLDS.repeatCriticalMinutes : OPS_THRESHOLDS.repeatWarningMinutes;
    return (at - Date.parse(prev.lastSentAt)) / 60_000 >= repeat;
  });
  const active = new Set(alerts.map((a) => a.key));
  const resolve = log.filter((l) => !l.resolvedAt && !active.has(l.key)).map((l) => l.key);
  return { send, resolve };
}
