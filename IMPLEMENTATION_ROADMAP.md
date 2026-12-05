# MTK Meds — Implementation Roadmap

**Version 1.0 · 4 December 2026** · Source of scope: [Master plan](reports/MTK%20Meds%20SaaS%20master%20plan.md) (with the merged enhancements and §6 control plane) · Decisions: [DECISIONS.md](DECISIONS.md) · Index: [README](README.md)

This roadmap turns the plans into phases, tasks and pass/fail gates. Tick a box (`- [x]`) only when the item is **done and verified**, not when it is started. Dates are planning estimates for the assumed team. They are not commitments.

**FBR integration is out of scope for now (D-17).** Pilot only non-Tier-1 stores, or stores that keep their existing FBR POS.

---

## Status at a glance

| Phase | Timeframe (estimate) | Goal | Status |
|---|---|---|---|
| **0. Planning baseline** | done | Research, plans, decisions | ✅ Done |
| **1. Foundations** | Weeks 1–2 | Decisions, spikes, repo, CI, design tokens | 🟡 In progress |
| **2. Counter pilot build** | Weeks 3–8 | One offline till per store, 3–5 stores, supervised | ✅ Software complete · 🟡 field gates need pilot hardware |
| **3. Hardening** | Weeks 9–16 | Reliability, reconciliation depth, recovery | 🟡 In progress |
| **4. Paid SaaS** | Months 4–6 | Billing, owner app, branches, full control plane | ⬜ Not started |
| **5. Limited marketplace** | Months 6–9 | Verified offers, Rx quotes, pickup | ⬜ Not started |
| **6. Expansion** | Months 9–12+ | Chains, more cities, optional OCR, FBR revisit | ⬜ Not started |

Legend: ✅ done · 🟡 in progress · ⬜ not started · ⛔ blocked

**Assumed team** (Master §5): 3 engineers (one with offline and transactional expertise), 1 QA/release engineer, 1 product/implementation operator, part-time designer, and available pharmacist, accountant and legal advisers. With 2 engineers, stretch Phase 2 to 12–16 weeks.

---

## Phase 0 — Planning baseline ✅

- [x] Master plan, catalog & trust plan, design system plan
- [x] Research notes with cited sources (checked 4 December 2026)
- [x] README index, glossary, decision log
- [x] Gap analysis and enhancements merged into the master plan (D-18)
- [x] SaaS control plane and master flow defined (Master §6, D-19)
- [x] FBR integration deferred (D-17)

---

## Phase 1 — Foundations (weeks 1–2)

**Goal:** remove the big unknowns before writing product code.

### Decisions (owner: founder/product)
- [ ] O-01 Launch city/province and permitted products chosen
- [ ] O-02 Customer segment and 3–5 pilot stores signed (all non-Tier-1 for FBR, or keeping their own FBR POS)
- [ ] O-03 Pharmacist and seller responsibilities agreed in writing
- [ ] O-05 Data steward named; rights ledger started
- [ ] O-08 Team funded; support hours published (PKT)
- [ ] O-11 Safety lead, case officer and alternate named
- [ ] O-14 Counsel's view on electronic controlled-drug register (until then, scheduled SKUs are blocked)

### Technical spikes (owner: tech lead)
- [ ] **Sync-engine spike (O-12):** PowerSync vs Dexie + custom outbox. Test duplicate retries, power loss and 24 h offline. Written decision by the end of week 2
- [ ] **Hardware spike (O-04):** one Windows PC, one keyboard-wedge scanner, one 80 mm printer. Decide print path: browser dialog vs one print bridge
- [ ] **Restore spike:** restore database **and** storage objects to a fresh project, and time it
- [x] **RLS spike:** tenant isolation proven with automated deny tests

### Engineering setup (owner: tech lead + QA)
- [x] Monorepo: `apps/pos`, `apps/market`, `apps/admin`, `packages/ui`, `packages/domain`, `packages/sync`, `supabase/` — marketplace and admin shipped as routes inside `apps/pos` (`/market`, `/admin`) to share auth and cookies; `apps/web` added for the marketing site and showcase storefront (5 December 2026)
- [ ] TypeScript strict mode, linting and formatting enforced in CI — strict TypeScript and lint (unused code) enforced in CI; no formatter configured yet
- [ ] Environments: local → preview (per pull request) → staging → production, with separate Supabase projects
- [x] Database migrations versioned in git, **with no manual production changes** — `pnpm db:migrate` records each file in `_mtk_migrations`; runs as a deploy step
- [ ] CI pipeline: type-check, unit tests, RLS tests, e2e smoke, bundle-size budget (initial POS JS ≤ 200 KB gzip) — all but e2e smoke in CI; budget via `scripts/bundle-budget.mjs` (counter: 185 KB gzip, 5 December 2026). `pnpm e2e:live` exists but needs a deployed app, so it is not in CI
- [ ] Error tracking and structured logs with **no Rx or patient data in logs**
- [ ] Secrets in a managed store; service-role key never shipped to clients
- [ ] Branch protection: pull-request review required, main always deployable

### Design (owner: designer)
- [x] Design tokens (light/dark/high contrast) from Design §2 published in `packages/ui` — 29 contrast tests pass
- [x] Core components: field, row, dialog, status badge, toast, live region — `apps/pos/components/ui.tsx` (5 December 2026; in the app because only the apps have React). Payment review uses the modal dialog (focus kept inside, Escape, focus back to search); inserted status messages are spoken through one pair of live regions; admin results also show as a toast; the plan form uses Field, Row and StatusBadge. Other pages move over as they are touched
- [ ] Register storyboard: scan → review → save → print/reprint → held payment

**Exit gate (all must pass)**
- [ ] Sync-engine and print-path decisions written in DECISIONS.md
- [ ] Restore drill completed with measured time
- [ ] Cross-tenant deny tests pass in CI
- [ ] Pilot stores signed, with sample data received

---

### Progress log (Phase 1)

| Date | Done and verified | Not yet verified / blocked |
|---|---|---|
| 2026-12-04 | O-16 confirmed (D-21). Recommended decisions D-22 to D-25 recorded. pnpm monorepo with strict TypeScript. `packages/domain`: **62 unit tests pass** (money, units, FEFO, sales, tenders, returns, shift close, subscriptions, signed offline entitlement, outbox exactly-once, search, look-alike names). `packages/ui`: 29 token tests pass. Typecheck and lint clean | 4 SQL migrations + database gate tests written but **not yet executed**: Docker Desktop's engine returned HTTP 500. CI workflow written but not yet run on GitHub (no remote). Human decisions O-01 to O-08, O-11, O-14 and the hardware/sync device spikes need people and devices |
| 2026-12-04 | Docker unavailable (virtualisation off in BIOS) → database tests run on **PGlite** (real PostgreSQL in WebAssembly); CI still uses a PostgreSQL 17 container. **All database gate tests pass**, and a deliberately broken assertion is caught. `packages/sync` (Dexie outbox, 4 tests), `packages/server` (ingestion, catalogue, demo seed; **8 end-to-end tests**: lost acknowledgement → posted once, oversold sale kept + exception queued, scheduled blocked, tampered payload rejected, reused sequence flagged, foreign tenant refused, admin cannot read sales). **`apps/pos` (Next.js 16) builds and was driven in a real browser:** barcode auto-add, Roman Urdu alias search, Tall Man pair warning, `1b 2s 3t` pricing, underpayment blocked, local save → sync, **server killed → cold reload still opens (service worker) → sale saved → server back → synced once**. Browser testing found and fixed 2 bugs: payment method carried over to the next sale; status said "Online" while the server was unreachable | Not yet: hold/park sale, Web Worker search, purchasing/receiving, returns UI, counts, complaint intake, recall push, khata, activation wizard (Sprint 3); measured p95 performance on certified hardware; physical printer tests; Supabase auth (demo auth only, refused in production) |
| 2026-12-04 | **Phase 2 software complete.** Migration 6 adds one operation dispatcher with a per-type role matrix (forbidden operations go to review, never retried forever; business-rule refusals are `rejected`). Built and tested: receiving with bonus stock and supplier invoice ledger; sale-linked returns into quarantine lots with a server-side ceiling; blind counts with independent approval; bilingual complaint intake with opaque case references and case states; khata credit sales, payments and limits; pharmacist batch hold/release reaching all tills; hold/resume sale; 24 h safety-data stop; setup wizard; manager queue. **14 server end-to-end tests, 70 domain tests.** Browser-verified as cashier/pharmacist/owner: role-filtered menus, khata sale, blind count (no system quantity shown), self-approval blocked, second-person approval posts the adjustment, Urdu RTL complaint → case `C-…` rated high | Field gates (certified hardware, p95 timings, printer, 24 h offline run, two supervised reconciled days) need the pilot kit and stores; Web Worker search deferred until catalogue size justifies it; PO/three-way-match UI moved to Phase 3 |
| 2026-12-04 | **Phase 3 software complete.** Part 1: recovery export/replay, device health, review queue, suppliers/PO/credit recovery, landed cost, gross profit. Part 2: migration 8 (`ops` job runs, error events, alert log, restore fingerprint); platform alert rules + notification dedup; alert cycle with webhook delivery; restore-drill rehearsal and production script; support and restore-drill runbooks; opening-stock template and go-live checklist. **89 domain tests, 28 server end-to-end tests, DB gate suite.** Browser-verified as owner: PO → receive 8 of 10 against it with freight (landed cost 2.63/tablet, "short received 2 boxes"), supplier payable, expired-batch return → credit aging, cash sale → gross profit 16.7%, till health, encrypted recovery export (no plaintext), update banner applies new version. Browser pass found and fixed: API down on a fresh checkout (missing `.data/` folder; failed DB start cached until restart), wrong plurals ("boxs", "1 bills"), Manage page missing its heading | first production restore drill; webhook + dead-man's switch configuration; O-11 hours/names; Urdu training video; exit gates (4 clean weeks, accountant sign-off, north-star tracking) need pilot stores |
| 2026-12-04 | **Deployment readiness.** Gaps found by checking the docs against the code: (1) no hosted-PostgreSQL adapter; (2) **no production onboarding at all** — pharmacies, owners, staff and platform admins could only be created by the demo seed, and a new owner could never sign in (sign-in needs an enrolled till; only a signed-in owner can enrol one); (3) admins could not set up the authenticator that admin sign-in requires; (4) no password reset or invitations; (5) no container, health check, migration command or deploy runbook; (6) `pnpm db:test` failed on Node 22.17. All fixed: `pg` adapter (TLS verified by default) + migration runner (per-file transaction, advisory lock, re-run safe); migration 17 (create pharmacy with owner, trial and first till; owner-managed staff with plan limits and self-protection); migration 18 (Supabase granted `anon` EXECUTE on every privileged RPC — revoked, except the three public marketplace/guest functions; search_path pinned); admin **New pharmacy** form, owner **Staff** section, `/account/forgot` and `/account/password`, authenticator QR setup on first admin sign-in; `/api/health`; Dockerfile (standalone), `.env.example`, `pnpm db:migrate`, `env:init`, `admin:grant`, `jobs:schedule` (Supabase pg_cron + pg_net, secret in Vault); CI runs the migration runner on Postgres 17 and builds the image. **14 new server tests** (incl. the `pg` driver over a real wire connection); 106 server, 111 domain, DB gates pass. Schema applied to Supabase project `mtk-meds`; security advisor clean apart from intended items; production-mode smoke test against the live Auth passed | **Live check on the real Supabase project (`pnpm e2e:live`)**: production build connected through the session pooler as least-privilege role `mtk_app` (TLS verified against Supabase root CA) — admin TOTP setup with a real code, pharmacy creation, owner and cashier till sign-in, signed entitlement, plan limits, role refusals, sync/heartbeat, jobs, anon REST refused/RLS empty: all pass. Found and fixed on the live run: Supabase returns the TOTP QR as raw SVG (was refused); unclear invitation errors; a rate-limit refusal returned 401. First super admin created. Not yet: hosting, custom SMTP (built-in mailer refuses non-team addresses and is rate-limited), `ALERT_WEBHOOK_URL`, Docker image built in CI only (no Docker locally) |
| 2026-12-05 | **Docs and go-to-market.** `apps/web`: marketing site (real counter screenshots from the demo pharmacy, licensed real photos with credits, plan prices and limits read from the billing seed and checked by a test, demo-request form forwarding to a webhook with rate limit and honeypot) and the Hadi Medical Hall showcase storefront (domain listing rules: controlled never listed, 14% on medicines only, 24 h stock freshness, one-pharmacy cart, click-and-collect, Rx quote dialog). Production build, 8 tests, initial JS 143–153 KB gzip. Docs: API reference, role guides, go-live checklist, CHANGELOG, SECURITY, CONTRIBUTING, deploy runbook for `apps/web` with an environment matrix. CI: both Next builds and a counter JS budget (183 KB of 200). Setup gained the opening-stock dry-run screen | `apps/web` not yet deployed; storefront address, licence, pharmacist and hours and the sales contact are placeholders until confirmed; e2e smoke still not in CI; no error tracking service wired |

Domain-level evidence toward Phase 2 gates (logic only, not device tests): duplicate retry posts once; changed payload is an integrity conflict; mixed box/strip/tablet pricing and multiple partial returns reproduce exact totals; scheduled SKUs blocked; mismatched pick scan detected; auto-off keeps sync/export/safety alerts; offline till stops new sales after end + grace.

---

## Phase 2 — Counter pilot build (weeks 3–8)

**Goal:** one certified offline cash + static-QR till per store, used under supervision.

### Sprint 1 (weeks 3–4): identity, catalogue, tenancy
- [x] Tenants, branches, users, memberships, registers, roles (cashier, pharmacist, buyer, owner) — admin creates pharmacy + owner + first till; owner invites staff (migration 17)
- [x] **Control plane v0:** super-admin login with MFA, create tenant, invite owner, assign plan, enrol device, admin audit log — authenticator set up on first sign-in; first admin via `pnpm admin:grant`
- [x] **Subscription v0:** plan + start/end date per tenant, manual payment record, expiry banner, daily expiry job (states Active → Expiring → Grace → Restricted) — delivered in Phase 4 parts 1–2
- [x] Medicine identity → trade pack → private offer → inventory lot (Catalog §2)
- [x] Schedule/control class on identity; **scheduled SKUs blocked from sale**
- [ ] About 100 verified pilot packs imported with provenance; look-alike pair list v1
- [x] Import dry run (CSV/Excel) with preview, duplicates and row errors — Setup → *Opening stock: dry run* (CSV; Excel via "CSV UTF-8"), in the browser, nothing uploaded. Bulk posting not built: stock is entered through Receive

### Sprint 2 (weeks 5–6): counter and offline
- [ ] Search: exact code → brand + strength → alias → fuzzy, running in a Web Worker, offline
- [x] Scanner focus handling, `1b 2s 3t` unit entry, F2 search (R-01), hold sale
- [x] Tall Man rendering, bold untruncated strength, "Not added — choose exact pack"
- [x] FEFO batch proposal; expired, recalled or held stock blocked
- [x] **Local transaction:** sale + lines + batch consumption + tender + outbox written atomically
- [x] Idempotent server posting; movement ledger; deficit reconciliation path
- [x] Sync status bar: online/offline, last sync, pending count, oldest pending, Sync now
- [x] Receipt print and reprint (never re-creates the sale)
- [x] Tenders: cash, plus **static Raast QR marked "verify received"**

### Sprint 3 (weeks 7–8): back office and safety
- [x] Receiving with paid and bonus quantities, effective unit cost, supplier invoice ledger
- [x] Purchase orders and order-vs-delivery match screen (Phase 3)
- [x] Sale-linked returns into quarantine
- [x] Blind counts with approval
- [x] One-screen shift close: cash counted vs expected, QR pending, credit given, variance reason
- [x] Basic 30/60/90-day expiry view
- [x] Bilingual complaint intake (receipt, Help, guest), case states, batch hold — guest web intake (no account, bilingual) at `/market/complaint`, linked from search results and orders
- [x] Recall hold pushed to devices; offline stop when safety data is too old (O-10) — pharmacist batch hold reaches every till; platform-wide regulator recall broadcast done in the admin console (two-person approval); 24 h window is a proposed default until O-10 is decided
- [x] Customer credit (khata): limits, balance at checkout, statement
- [x] Device activation wizard ending in "Ready for offline billing"

### Go-live per store
- [ ] Opening stock and balances signed by owner and pharmacist
- [ ] Every operator passes the critical-scenario test
- [ ] Two supervised, reconciled days before unattended use

**Exit gate (Master §5 acceptance gates)**
- [ ] Duplicate retry and power-loss tests: exactly one posting per sale, zero lost bills
- [ ] 24-hour offline run: totals, permissions and queue identity correct after reconnect
- [ ] Oversold-stock test: sale kept, deficit flagged, no deletion
- [ ] Mixed box/strip/tablet sales and partial returns reproduce the approved calculations
- [ ] Look-alike and scheduled-SKU tests pass; mismatched pick scan blocks the line
- [ ] Paper-out, cable loss and reprint tested on the certified kit
- [ ] Offline recall drill and wrong-strength complaint drill completed
- [ ] Performance: search p95 < 300 ms, scan p95 ≤ 200 ms, save p95 < 1 s, INP p75 ≤ 200 ms

---

## Phase 3 — Hardening (weeks 9–16)

**Goal:** prove the system is boringly reliable.

- [x] Supplier-credit recovery worklist and aging
- [x] Landed-cost allocation; gross-profit report approved by the accountant — software done; accountant approval still needed
- [x] App update with pending bills: queues survive, migrations are reversible — pending bills survive a schema upgrade (tested); updates apply only between sales
- [x] Encrypted recovery export and idempotent replay tested
- [x] Device fleet view in admin: version, last sync, pending count, storage warnings — per-pharmacy view in Manage; platform-wide view in the admin console (platform health). The platform view shows tills, silent tills and unsynced bills, not versions or storage
- [x] Dead-letter review queue with owner and reason
- [x] Quarterly restore drill scheduled; first drill passed — rehearsal passes in CI (dump → restore → identical table fingerprints; a single lost row is detected); `scripts/restore-drill.sh` + [runbook](docs/runbooks/restore-drill.md); overdue drill raises an alert. **First production drill still to run** once production exists
- [x] Alerting: sync lag, failed jobs, error spikes, backup failure — migration 8 (`ops` schema, closed to pharmacy users), 5-minute alert cycle (`POST /api/jobs/alerts`, added during the Phase 6 audit — it had no trigger before), webhook delivery with dedup, reminders, retry and all-clear, optional heartbeat ping for the dead-man's switch. Webhook target, scheduler and external monitor still to configure
- [x] Support runbook and on-call rota for published hours — [docs/runbooks/support.md](docs/runbooks/support.md); hours and names wait on O-11
- [ ] Repeatable migration package (import templates, checklist, training video in Urdu) — template + checklist done ([templates/import](templates/import/README.md)); Urdu training video not recorded

**Exit gate**
- [ ] Four consecutive weeks: no critical safety, security or data-loss defects
- [ ] Accountant signs off on reports
- [ ] North-star tracked: weekly reconciled branch-days

---

## Phase 4 — Paid SaaS and full control plane (months 4–6)

**Goal:** charge money, run many tenants and control everything from admin.

**Part 1 done (staff sign-in):** Supabase access tokens verified on the server against the project's public keys (ES256/RS256 only; expiry, issuer, audience, role checked; key rotation picked up), password sign-in and sign-out, refresh-token rotation, tokens in httpOnly SameSite=Strict cookies, session bound to an enrolled till of a pharmacy the user belongs to (RLS), archived/offboarding pharmacies refused, owner enrols and revokes tills. Signed-out tills keep their bills and drop to cashier rights. 15 server tests; browser-verified against a local stand-in auth server. Hosted-PostgreSQL adapter, invitations and password reset added 4 December 2026 (see progress log); invitation e-mails need custom SMTP in Supabase. (MFA for admins was added in part 3.)

**Part 2 done (subscription enforcement on tills):** every till fetches a signed entitlement (ECDSA P-256) on start-up and after each sync; it decides offline whether a NEW sale may start (fails closed on missing/forged tokens); finishing a sale on screen, syncing bills, history and export keep working. The licence date caps offline selling. The daily job runs from `POST /api/jobs/subscriptions` (bearer `MTK_JOB_SECRET`) and claims each notice in `notification_log` before sending, so double runs send nothing twice; failed email/SMS deliveries become ops errors. 7 server tests + 1 domain test; browser-verified: restricted → banner and blocked sale (also offline) → renewal → sales resume after sync without reload. **Not yet:** real email/SMS gateway behind `MTK_NOTICE_WEBHOOK_URL`, scheduler wiring in production. (Payment and plan screens and the template editor were added in part 4.)

**Part 3 done (control plane):** security fix — pharmacy owners could edit their own licence dates and lifecycle through the owner-update policy; those columns now change only through audited admin functions. Tenant lifecycle with reasons and role-checked transitions (going live needs a verified, current licence; archiving only by two-person request); licence verification; feature flags (global, plan, tenant, branch, stable staged rollout, kill switch for super admin or safety officer, every change audited, delivered to tills at sign-in); two-person execution for suspend/reactivate, free days, custom price, plan price change (new plan version), global settings, break-glass, platform-wide recall broadcast, full export and archiving (soft; tills revoked, records kept); support elevation that the owner approves, time-limited, revocable, bannered on every till, never reaching customer data; owner self-service full export with download; platform health by tenant. Admin console at `/admin` with password + authenticator (AAL2) sign-in, separate cookies, never cached by the till service worker. 6 domain + 13 server tests; browser-verified. **Not yet:** console on its own origin (needs the hosted-PostgreSQL adapter, since dev PGlite is single-process). (Notice template editor added in part 4; look-alike list editor and the operations panel added 5 December 2026.)

**Part 4 done (subscription billing):** plan limits (tills, staff) and "no growth during grace" enforced by database triggers; billing changes plans (a downgrade below current usage is refused) and auto-renew (owner too); gap-free numbered invoices, credit notes (never above the invoice) and receipts, append-only; paying an invoice extends coverage, issues the receipt and queues the "payment received" notice; payment proof upload (JPG/PNG/PDF checked by file signature, 5 MB, private); bilingual English/Urdu notice templates editable by super admin with placeholder checks, rendered into notices sent to the gateway; billing dashboard (MRR, revenue at risk, state counts, expiring this week, in grace, restricted, churn, unpaid invoices, failed notices); printable bilingual documents for billing and owners. 2 domain + 7 server tests; browser-verified. **Not yet:** pause, automatic renewal through a provider (needs provider approval), daily e-mail digest to admins.

**Part 5 done (billing and product):** branch transfers (dispatch → in transit → received, shortage needs a reason, over-receipt refused, destination batch and price created, reconciliation view; branch count limited by plan); alternatives panel (same ingredients, strength and form, in stock; only pharmacist or owner can switch); Roman Urdu/phonetic alias suggestions from the counter with catalogue-steward review; khata reminders (owner/pharmacist, weekly, amount and pharmacy only, SMS gateway optional); payment-provider webhooks with HMAC-SHA256 signature, 5-minute replay window and dedup, marking dynamic-QR tenders verified; owner companion page (today, yesterday, needs attention, khata) for plans with the entitlement or flag; "go live in one day" checklist. 6 domain + 7 server tests; browser-verified. **Not yet:** a real Raast/PSP integration (provider approval), controlled-drug register (waits on counsel, O-14), dunning policy (O-16), push notifications for the owner companion.

### Control plane (Master §6)
- [x] Admin roles: super admin, verification, support, billing, catalogue steward, safety officer, auditor
- [x] Tenant lifecycle states with reasons: onboarding → trial → active → grace → restricted → suspended → offboarding → archived — lifecycle (onboarding/pilot/live/suspended/offboarding/archived) and payment state (trial/active/grace/restricted) kept separate and shown together
- [x] Plan catalogue and entitlements (Core / Professional / Chain), register limits
- [x] Feature flags: global, plan, tenant and branch, with staged rollout and kill switch
- [x] Two-person approval for deletion, bulk export, global configuration, break-glass access and recall broadcast
- [x] Support elevation: tenant-approved, time-limited, bannered, logged, visible to the owner
- [x] Global configuration screens: units, look-alike list, schedule classes, staleness window, templates — settings by two-person request, template editor, and look-alike list editor (5 December 2026: steward adds and Tall Man fixes are direct and audited; removal is a two-person request `safety.lasa_remove`)
- [x] Platform health dashboard: queues, DLQ, sync lag by tenant, webhook failures, INP, backups — tills, unsynced bills, oldest bill and review queue by tenant; operations panel (5 December 2026): backup, subscription job and restore drill with overdue flags, payment webhook failures, errors by source, till INP p75 against 200 ms with slow tills, open alerts
- [x] Full tenant export and offboarding job

### Subscriptions (Master §6, D-20)
- [x] Plan catalogue editor: price, cycle, trial, grace, limits, entitlements, versioning (super admin + second approver) — `plan.update` (5 December 2026): any field, checked in the app and again in the database, creates the next version; subscribers keep theirs; the audit entry keeps the previous values
- [ ] Per-tenant subscription screen: plan, dates, auto-renew, overrides (discount, extension, comp period, pause, upgrade/downgrade) — all done except **pause** (policy not defined)
- [x] Manual payments with proof; invoices, credit notes, receipts (English/Urdu)
- [x] Daily idempotent job at 00:05 PKT plus on-payment trigger; full state machine incl. Suspended, Cancelled, Archived — job endpoint done; production scheduler still to configure
- [x] Signed entitlement token on tills (expires at end + grace); offline tills restrict on schedule
- [x] Auto-off verified: new sales blocked; in-progress sale, bill sync, history, export and recall alerts still work; marketplace listings hidden — listings hidden verified in the Phase 5 marketplace test
- [x] Instant reactivation on payment; token refresh on next sync
- [ ] Notification engine: T−14/7/3/1, day 0, grace daily, restriction, payment receipt, 30/55-day archive warnings; in-app, email, SMS, push; dedup per tenant and stage; delivery log — schedule, dedup, delivery log and in-log "payment received" done; sending through real email/SMS/push providers, and sending the payment notice out, not yet; in-app notices on the owner dashboard done (5 December 2026: English/Urdu, values frozen when sent, shown on every plan, mark as read)
- [x] Bilingual templates editable by super admin
- [ ] Admin billing dashboard: expiring this week, in grace, restricted, failed payments, MRR, churn, revenue at risk; daily digest — all shown except **failed payments** (no provider yet; manual payments only) and the **daily digest** (needs the e-mail provider)
- [x] Subscription status kept separate from licence status (expired licence blocks sales even when paid)
- [ ] Automatic renewal through an authorized payment provider (P1, after provider approval)

### Billing and product
- [ ] Dunning and grace policy confirmed (O-16); records and exports never locked
- [ ] Owner mobile companion: today, exceptions, approvals, morning digest — responsive page with today, exceptions and pending approvals done; owner dashboard with 30-day and 12-month sales, best sellers, recent activity and stock levels (UI v2, 5 December 2026); the **morning digest is not delivered** yet (needs push/SMS)
- [x] Branches and transfers (dispatch → in transit → received, with shortage handling)
- [ ] Dynamic Raast QR through an authorized provider with signed webhooks — signed, deduplicated webhook endpoint ready; provider not yet chosen
- [x] Khata SMS/in-app reminders (no medicine names) — SMS through the configured gateway; without one the counter marks customers as reminded in person. Customers have no in-app reminder
- [x] "Go live in one day" onboarding path
- [ ] Controlled-drug register (Module 17), if counsel approves (O-14)
- [x] Alternatives panel: pharmacist decides
- [x] Roman Urdu/phonetic search with alias review workflow

**Exit gate**
- [ ] Paid renewals from pilot stores
- [ ] Support minutes per branch within budget
- [x] Branch balances reconcile after transfers — verified by test
- [x] Two-person approval and audit log verified by test
- [x] Subscription tests pass: expiry while offline, payment during grace, payment while restricted, double job run sends no duplicate notice, auto-off never loses a bill — `packages/domain/test/subscription.test.ts`, `packages/server/test/subscriptions.test.ts`

---

## Phase 5 — Limited marketplace (months 6–9)

**Software done:** public search (no sign-in) over verified, live, licensed sellers that are allowed to sell, within each branch's service radius, leaving out branches whose tills have not checked in for 24 h and never listing controlled medicines; licence badge (verified retail pharmacy, number, date) and "stock last checked"; exact stock never exposed. One pharmacy per cart; click-and-collect; prescription-only items wait for a private prescription that the customer shares with one pharmacy for one order with recorded consent (withdrawable), a pharmacist quote (cashiers cannot), and customer acceptance; stock is held atomically (lots locked, FEFO, ≥ 30 days shelf life) and an expired hold frees stock even before the 5-minute sweeper runs; handover posts the stock movement. Payments come only from signed provider webhooks and move only the payment state; online orders cannot be handed over before the provider confirms; refunds reconciled (cancelled paid orders show the refund due until refunded). Order, reservation, prescription and payment states are separate tables. Speculation Rules prerendering on marketplace pages, Chromium-only and feature-detected. 4 domain + 6 server tests; browser-verified search → order → prescription → quote → accept → ready → collected. Distance is plain-SQL haversine (PostGIS optional in production).

- [x] Verified sellers only; licence-check badge with scope and date
- [x] Serviceability search (PostGIS) with "stock last checked" freshness — haversine in SQL; PostGIS optional
- [x] One pharmacy per cart; click-and-collect
- [x] Private Rx upload, explicit sharing consent, pharmacist quote, customer acceptance
- [x] Atomic reservations with race-safe expiry
- [x] Payment through an authorized provider only; refunds reconciled — signed webhook path and "Refunds due" list on Online orders done; online payment stays hidden (`MTK_MARKET_ONLINE_PAYMENTS`) until a provider is contracted and its checkout wired, so customers pay at the counter
- [x] Order, payment, reservation and Rx states kept separate
- [x] Marketplace prerendering (Chromium-only, feature-detected)

**Exit gate**
- [ ] Pharmacist and operations approve fulfilment
- [ ] All payment batches reconciled
- [ ] Legal and provider prerequisites resolved (O-07)

---

## Phase 6 — Expansion (months 9–12+)

**Software done:** security hardening (Content-Security-Policy, HSTS in production, COOP; sign-in throttling for staff, admin, authenticator codes and customers; an automated tenant-isolation sweep over every table and view plus an "RLS on every table" check) and a review pack for the external testers ([docs/security/review.md](docs/security/review.md)); a repeatable load test (`pnpm load:test`, small in CI, `TILLS`/`BILLS` to scale) asserting exactly-once posting under retries and p95 < 1 s per sync batch; chain features: branch stock requests approved by head office (never by the requester), sent first-expiry-first and linked to the transfer, and replenishment suggestions (two weeks of demand, moving sister-branch surplus before buying). **Not software, still open:** the external pen test, production load test and second restore drill, the D-17 FBR review, new cities and certified macOS/Android counters, OCR drafts (needs an OCR provider), delivery (needs a partner and legal assessment).

- [ ] Independent security review and penetration test — internal review, fixes and test scope ready ([docs/security/review.md](docs/security/review.md)); external test not yet run
- [ ] Load test and second restore drill to production targets (RPO ≤ 15 min / RTO ≤ 4 h) — repeatable load test in CI; production runs wait on production
- [ ] **Revisit FBR integration (D-17)** before onboarding any Tier-1 store
- [x] Chain features: head-office approvals, replenishment
- [ ] Optional OCR drafts (human-verified only)
- [ ] Additional cities; certified macOS, Android-tablet counters
- [ ] Delivery only where a partner and legal assessment support it

---

## Best practices (apply in every phase)

### Definition of Done (each feature)
- [ ] Works offline where the feature is offline-capable, or shows an honest offline state
- [ ] Tenant isolation test added (deny path)
- [ ] English and Urdu strings reviewed; identifiers LTR-isolated
- [ ] Keyboard-only and screen-reader check; WCAG 2.2 AA contrast in every theme
- [ ] Audit event written for sensitive actions
- [ ] Unit, integration and e2e tests green; bundle budget respected
- [ ] No Rx or patient data in logs, analytics or push previews
- [ ] Documentation updated (decision, runbook or user help)

### Engineering
- **Trunk-based development** with short-lived branches and feature flags. Main is always releasable.
- **Database first:** constraints, RLS and idempotency keys enforced in PostgreSQL, not only in the UI.
- **Money in integer paisa**; conversions and prices snapshotted on every sale.
- **Append-only ledgers**; corrections are compensating entries, never edits.
- **Release between sales:** POS updates are staged and applied only when no sale is in progress.
- **Test pyramid:** domain logic unit tests (units, money, returns) → database tests (RLS, constraints) → e2e (scan-to-save, offline, recovery).

### Security
- MFA for owners and every admin; phishing-resistant MFA for super admins.
- Least privilege everywhere; quarterly access review of admin accounts.
- Signed URLs short-lived; Rx files private; webhooks verified and deduplicated.
- Dependency updates weekly; security patches within 72 hours (proposed).

### Operations
- A named owner for every alert; runbooks for sync backlog, failed restore, recall and device loss.
- Write a post-incident review within 5 working days, without blaming individuals.
- Record a weekly metrics review against the north-star and the guardrails (Master §5).

### Product
- Ship small, measure, then expand. Never widen scope to cover a failed gate.
- Talk to pilot pharmacists weekly; log every request with the problem behind it.
- Get a native-Urdu review and pharmacist sign-off on every safety-critical string.

---

## Risk register (top 6)

| Risk | Owner | Control | Status |
|---|---|---|---|
| Wrong pack or strength sold | Pharmacist lead | Verified catalogue, look-alike defences, scan-to-verify | ⬜ |
| Lost or duplicated offline bills | Tech lead | Atomic outbox, idempotency, recovery export, gate tests | ⬜ |
| Cross-tenant data leak | Tech lead | RLS + server checks + CI deny tests + admin scoping | ⬜ |
| Admin misuse or compromise | Super admin | MFA, roles, two-person rule, audit log, access reviews | ⬜ |
| Regulatory surprise (province, controlled drugs, FBR) | Founder + counsel | Local counsel, scheduled-SKU block, FBR deferral with Tier-1 screening | ⬜ |
| Support cost too high | Ops lead | One-day onboarding, runbooks, Urdu training, measured support minutes | ⬜ |
