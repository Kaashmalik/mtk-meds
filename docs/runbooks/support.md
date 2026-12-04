# Support runbook and on-call rota

**Status:** draft for the pilot · Owner: product/implementation operator · Review after every incident and each quarter.

Support hours, the safety lead, case officer and alternate are open decision **O-11** ([DECISIONS.md](../../DECISIONS.md)). Until O-11 is decided, the hours below are placeholders: publish only hours we actually staff. We do **not** promise 24/7.

## 1. Hours and rota

| | Proposed (to confirm in O-11) |
|---|---|
| Published support hours | Mon–Sat 09:00–23:00 PKT (counter hours of pilot stores) |
| Outside hours | Alerts still page the on-call phone for **critical** alerts only; warnings wait for the next staffed hour |
| Rota | One primary + one backup per week, handover Monday 09:00 PKT |
| Escalation | Primary → backup (15 min) → engineering lead (30 min) → safety lead for any safety issue |

Rota sheet (fill weekly, keep 12 weeks of history):

| Week starting | Primary | Backup | Engineering lead | Safety lead | Handover notes |
|---|---|---|---|---|---|
| | | | | | |

Rules: the primary acknowledges a critical alert within **15 minutes while covered**; updates an open critical incident at least every 4 hours while covered; writes a short incident note (what, impact, cause, fix, follow-up) within 2 working days.

## 2. Where alerts come from

`runAlertCycle` (`packages/server/src/alerting.ts`) runs every 5 minutes through `POST /api/jobs/alerts` (bearer `MTK_JOB_SECRET`, called by the scheduler) and posts to the on-call webhook (`ALERT_WEBHOOK_URL`, a chat channel or SMS/WhatsApp gateway). Each problem is sent once; critical reminders every 60 min, warnings every 24 h; an all-clear is sent when it clears. Alerts never contain medicine names or patient data.

**Dead-man's switch:** configure an external uptime monitor to expect a ping from every alert cycle (set `ALERT_HEARTBEAT_URL` to the monitor's ping URL). If pings stop for 20 minutes, the monitor pages the on-call phone — the alerting itself is down.

Alert history: `select * from ops.alert_log order by last_seen_at desc;` (service role only).

## 3. Playbooks

### sync-lag
`device:<id>:silent_with_pending` (critical), `sync_lag`, `low_storage`.
1. Find the pharmacy and till in the message. Call the branch (owner number in the tenant record).
2. Ask: is the till on, is there internet, what does the sync bar say (pending count, oldest bill)?
3. Internet down → bills are safe on the till; ask them to keep selling and press **Sync now** when back. Nothing else to do.
4. Till damaged, stolen or will not start → **do not reinstall the browser or clear data**. If the till still opens: Setup → *Recovery export* to a USB stick with the pharmacy's passphrase. Replay it on the replacement till (Setup → *Recovery replay*). Replays never duplicate bills.
5. Low storage → free space on the PC (downloads, other browsers' caches). Never clear the MTK site data.
6. Close only when the pending count reaches 0 or the bills are recovered on another till.

### backup-failed
`job:backup:failed` or `job:backup:overdue` (critical).
1. Check the backup job's log line in `ops.job_runs` (`detail`).
2. Check the Supabase dashboard backup status; the platform backup (logical dump + fingerprint to off-site storage) must also succeed.
3. Re-run the backup job by hand. If it fails again, escalate to the engineering lead; do not deploy migrations until a backup succeeds.
4. Remember: Supabase database backups do not include Storage objects (Rx files); both must succeed.

### job-failed
`job:<name>:failed` or `overdue` (e.g. `subscription_expiry`). Jobs are idempotent: fix the cause and re-run. For `subscription_expiry`, check that no pharmacy was wrongly restricted; reactivation is instant after a correct run.

### error-spike
`errors:spike` (critical). Look at `ops.error_events` grouped by `source` for the last 15 minutes. If it follows a deploy, roll back the deploy first, investigate second. If a single pharmacy, check their tills' app version and sync bar.

### restore-drill
`job:restore_drill:overdue` (warning): the quarterly drill is due. Follow [restore-drill.md](restore-drill.md).

## 4. Pharmacy-facing calls (common)

| Caller says | Do |
|---|---|
| "Bill printed but not in the report" | Check that till's pending count; it posts on sync. Never re-enter the bill. |
| "Operation needs review" (red badge) | Owner/pharmacist opens Manage → Review queue and resolves with a reason. Nothing is deleted. |
| "App says update ready" | Updates apply between sales only; tell them to finish the current sale and tap the banner. |
| Safety issue (wrong strength sold, suspected fake) | Register a complaint (receipt or Help). Pharmacist puts the batch on hold. Page the safety lead. |
| Medical emergency | Tell them to go to local emergency care. MTK support is not an emergency service. |
