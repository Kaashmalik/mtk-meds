# Changelog

Notable changes, newest first. Dates are absolute (README convention 2). Detailed evidence for each step is in the [roadmap progress log](IMPLEMENTATION_ROADMAP.md#progress-log-phase-1).

## Unreleased

### Added
- Core UI components (`apps/pos/components/ui.tsx`): `Dialog`, `UiProvider` with live regions and toasts (`useAnnounce`, `useToast`), `Notice`, `Field`, `Row`, `StatusBadge`.
  - The counter's payment review is now a real modal: the page behind is inert, Tab and Shift+Tab stay inside, F2 no longer reaches the search box behind it, Escape closes it, and focus returns to the search box (also after saving, so the next scan lands there).
  - Counter messages are spoken every time, including repeats ("Added …" for the same pack twice).
  - Status messages that appear on a page (saved, received, reconciled…) are spoken through live regions present from page load; before, many were `role="status"` elements inserted together with their text, which screen readers often skip.
  - Admin console results also show as a toast where the admin is, not only at the top of the page.
  - Plan form: each out-of-range value is marked invalid with its error attached to that field.
- Admin console **Plans** panel: super admins propose changes to any plan field (name, price, cycle, trial, grace, expiring window, restricted-to-cancel, limits, entitlements). A second super admin approves; running it creates the next plan version and retires the old one. Pharmacies already subscribed keep their version. The panel shows subscribers per version; billing and auditors can view it. Migration `20261205000400_plan_editor.sql`. The old "Change a plan price" prompt is replaced by the form.
- Admin console **Operations** panel (platform health): backup, subscription job and restore drill with overdue flags and runbook links; payment webhook events and failures (rejected or failed webhooks are now recorded in `ops.error_events`); errors by source; till responsiveness (INP p75, measured on each till and sent with its heartbeat) against the 200 ms target, with slow tills listed; open alerts. Support, super admin and auditor only. Migration `20261205000300_ops_panels.sql` (heartbeat keeps its six-argument form working).
- Owner dashboard **Notices**: subscription notices (renewal dates, grace period, payment received) in English or Urdu, unread first, *Mark all read*. Shown on every plan, since they matter most when a plan lapses. Each notice keeps the dates and amounts it was sent with (`notification_log.vars`, filled by a trigger; earlier notices backfilled from their keys). Migration `20261205000200_in_app_notices.sql`.
- Admin console **Look-alike names**: catalogue stewards add names and fix Tall Man forms (direct, audited, spelling checked in the database); removing a name, or moving it to another group, is a two-person request (`safety.lasa_remove`). Direct table writes are revoked. Migration `20261205000100_lasa_editor.sql`.
- Counter **UI v2** (reference: `docs/design/reference/mtk-dashboard-reference.png`): navy sidebar shell (menu button on phones), and the **owner dashboard** (`/owner`, now labelled "Dashboard"): gradient stat cards, sales chart (7 days, 30 days, 12 months), top five medicines with sparklines, recent sales and goods received, stock ring (in stock, low, out), monthly bars, needs-attention list. Charts are plain SVG with keyboard focus and a screen-reader table, no chart library. New tokens: sidebar colours, card border, stat-card gradients (contrast tested on both stops).
- `ownerDigest` returns the 30-day trend, the 30 days before it, 12 months, top medicines, recent activity and stock levels. Demo mode seeds a year of sample sales (`seedDemoHistory`; set `MTK_DEMO_HISTORY=0` to skip it).
- `apps/web`: marketing site for MTK Meds with real counter screenshots, licensed photos (credits at `/credits`), pricing from the billing seed, security, privacy and terms pages (privacy and terms are drafts for legal review), and a demo-request form forwarded to `MTK_LEADS_WEBHOOK_URL`.
- `apps/web/hadi-medical-hall`: showcase storefront using the marketplace listing rules (controlled medicines never listed, medicine-only discount, 24-hour stock freshness, one pharmacy per order, click-and-collect, prescription quote). Unconfirmed shop details are marked as placeholders and the page is `noindex`.
- Counter **Setup → Opening stock: dry run**: checks `opening_stock.csv` in the browser with row errors, duplicates and a printout for signing.
- Docs: [API reference](docs/api.md), [role guides](docs/guides/), [go-live checklist](docs/go-live-checklist.md), deploy runbook section for `apps/web` with an environment matrix, SECURITY.md, CONTRIBUTING.md.
- CI: production builds of both Next apps and an initial-JS budget for the counter (`scripts/bundle-budget.mjs`, 200 KB gzip).

### Changed
- Fixed: the UI v2 sidebar layout had also been applied to the marketplace and admin console, breaking their top bar; the sidebar now applies to the till only. Notice templates in the admin console are stacked again.
- README status, document map and quick start; roadmap items that were already done are now ticked, with notes.

## 2026-12-05
- Single-file Hadi Medical Hall storefront mockup (`hadi-medical-hall.html`), now superseded by `apps/web`.

## 2026-12-04
- Guest complaints are limited per pharmacy and sender; possible-harm reports get a looser limit, and branch-wide spikes raise an alert.
- Deployed on Vercel with private Supabase Storage for prescriptions, payment proofs and exports; security fixes.
- First version: counter POS with offline sales and exactly-once sync, inventory with batches and FEFO, khata, suppliers, transfers, owner companion, admin console with MFA and two-person approvals, subscriptions with signed till entitlement, marketplace, deployable on Supabase.
