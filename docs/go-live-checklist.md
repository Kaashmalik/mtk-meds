# Go-live checklist

**Last updated:** 5 December 2026. What stands between the deployed software and a real pharmacy selling on it. Items are split by who can close them, so it is clear which are code and which are not.

Legend: ✅ done and verified · ⬜ open · 🔶 partly done (see note).

## A. Software (engineering can close)

| | Item | Evidence / note |
|---|---|---|
| ✅ | Counter app deployed on Vercel + Supabase, private storage for files | [deploy runbook §4a](runbooks/deploy.md); `pnpm e2e:live` passed 4 December 2026 |
| ✅ | Schema via `pnpm db:migrate`, least-privilege `mtk_app` role, TLS verified | runbook §1–2 |
| ✅ | Admin MFA, two-person approvals, audit log | [security review](security/review.md) §2 |
| ✅ | CI: typecheck, lint, unit, DB gates on PostgreSQL 17, both Next builds, counter JS ≤ 200 KB gzip, container build | `.github/workflows/ci.yml` |
| ✅ | API reference and role guides | [api.md](api.md), [guides/](guides/) |
| ✅ | Opening-stock dry run on Setup | [templates/import](../templates/import/README.md) |
| ⬜ | Deploy `apps/web` to `mtkmeds.com` | runbook §4b |
| ⬜ | Scheduled jobs created in production (`pnpm jobs:schedule`) and seen succeeding | runbook §5 |
| ⬜ | Error tracking service and log drain | Not wired. Vercel runtime logs only; no Rx or patient data is logged |
| ⬜ | e2e smoke in CI | `pnpm e2e:live` needs a deployed app; add a preview-deploy job |
| 🔶 | Security known gaps | CSP `'unsafe-inline'`, per-instance rate limits, admin on the till origin — [review §4](security/review.md#4-known-gaps-accepted-for-now-re-test-after) |
| ⬜ | Bulk opening-stock import | Dry run only; stock entered through Receive |
| ⬜ | In-app notice screen for subscription notices | Notices are recorded; only shown via webhook |

## B. Providers and accounts (founder / operations)

| | Item | Note |
|---|---|---|
| ⬜ | Custom SMTP in Supabase Auth | Without it invitations and password resets do not reach real addresses |
| ⬜ | Domains `mtkmeds.com`, `pos.mtkmeds.com` with HTTPS | Update `MTK_PUBLIC_URL` and Supabase redirect URLs |
| ⬜ | `ALERT_WEBHOOK_URL` (on-call channel) and `ALERT_HEARTBEAT_URL` (dead-man's switch) | |
| ⬜ | `MTK_LEADS_WEBHOOK_URL` for demo requests | Form answers 503 until set |
| ⬜ | SMS gateway (`MTK_SMS_WEBHOOK_URL`) for khata reminders | Optional; staff can mark reminded in person |
| ⬜ | Payment provider for online orders | Customers pay at the counter until `MTK_MARKET_ONLINE_PAYMENTS=1` |
| ⬜ | Supabase plan with point-in-time recovery; production restore drill timed | [restore-drill.md](runbooks/restore-drill.md) |
| ⬜ | External penetration test | Scope in security review §1 |

## C. People and decisions

| | Item | Where |
|---|---|---|
| ⬜ | Open decisions O-01 to O-08, O-10, O-11, O-14, O-15 owned and dated | [DECISIONS.md §2](../DECISIONS.md) |
| ⬜ | Counsel review of the privacy notice and terms (`apps/web` drafts) | Marked "Draft for legal review" on the site |
| ⬜ | Native-Urdu and pharmacist review of safety-critical strings and the guides | README convention 5 |
| ⬜ | Second super admin named | Two-person approvals need two people |
| ⬜ | Sales WhatsApp, sales e-mail and support hours published | `apps/web/lib/site.ts` placeholders |

## D. Per pharmacy (repeat for each store)

| | Item |
|---|---|
| ⬜ | Licence recorded and verified by the verification admin |
| ⬜ | Owner and pharmacist named; staff invited; tills enrolled; Setup shows "Ready for offline billing" |
| ⬜ | Opening stock dry run: 0 errors, 0 duplicates; signed by owner and pharmacist |
| ⬜ | Supplier and khata opening balances entered |
| ⬜ | Every operator passes the critical-scenario test (scan, look-alike block, hold, return, shift close) |
| ⬜ | Two supervised, reconciled days before unattended use |
| ⬜ | For a storefront: address, hours, pharmacist and licence confirmed in writing by the owner before the page is indexed |

**Hadi Medical Hall showcase** (`/hadi-medical-hall`): owner name and WhatsApp are confirmed; address, licence number, pharmacist and hours are placeholders. The page is `noindex` until all are confirmed.
