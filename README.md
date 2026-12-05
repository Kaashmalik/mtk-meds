# MTK Meds — Planning Documentation

**Status:** Planning baseline v1.0 · **Evidence date:** 5 December 2026 · **Stage:** Phases 1–6 software built and tested; counter app **deployed** on Vercel + Supabase (https://mtk-meds.vercel.app, private Supabase Storage for files). Marketing site and the Hadi Medical Hall showcase storefront added in `apps/web` (5 December 2026, not yet deployed). Live use still waits on custom SMTP, the people/provider items in the [go-live checklist](docs/go-live-checklist.md) and the open decisions in [DECISIONS.md](DECISIONS.md)

MTK Meds is a Pakistan-first **pharmacy operating system** with three main parts: an offline-capable counter POS and inventory, an owner companion, and later a verified-pharmacy marketplace. This folder holds the plans, the research behind them, and an interactive UI mockup.

> **The one-line promise:** every sale, strip, batch, supplier credit and order has a traceable outcome.

> **Not legal, clinical or tax advice.** Every regulatory statement must be checked by qualified Pakistan counsel, a pharmacist and a tax adviser before launch. Prices, timelines and performance numbers are **proposals to test**, not observed facts.

---

## Start here

| If you are… | Read, in this order | Time |
|---|---|---|
| **New to the project** | This README → [Master plan §1 and §5](reports/MTK%20Meds%20SaaS%20master%20plan.md) → [Gap analysis §6 backlog](reports/MTK%20Meds%20gap%20analysis%20and%20enhancements.md) → [Decisions](DECISIONS.md) | 25 min |
| **Product / founder** | [Master plan](reports/MTK%20Meds%20SaaS%20master%20plan.md) → [Catalog & trust plan](reports/MTK%20Meds%20catalog%20and%20trust%20plan.md) → [Decisions](DECISIONS.md) | 60 min |
| **Engineer** | Master plan §3–§4 → Catalog plan §2 → [devices_offline](research_notes/MTK%20Meds%20SaaS%20master%20plan/devices_offline.md) → [saas_strategy](research_notes/MTK%20Meds%20SaaS%20master%20plan/saas_strategy.md) | 90 min |
| **Designer** | [Design system plan](reports/MTK%20Meds%20design%20system%20plan.md) → [mockup](mtk-meds-mockup.html) → the three design research notes | 60 min |
| **Pharmacist / compliance / legal** | Master plan §4 → Catalog plan §1, §3 → [pakistan_compliance](research_notes/MTK%20Meds%20SaaS%20master%20plan/pakistan_compliance.md) → [complaints_fraud](research_notes/MTK%20Meds%20catalog%20and%20trust%20plan/complaints_fraud.md) | 90 min |

Unfamiliar terms (FEFO, GTIN, MRP, RLS, RPO, outbox, …) are in the [Glossary](GLOSSARY.md).

---

## Document map

```
mtk_pharmacy/
├── README.md                      ← you are here: index, summary, conventions
├── DECISIONS.md                   ← decided items, open decisions, cross-document reconciliations
├── IMPLEMENTATION_ROADMAP.md      ← phases, checklists, gates, best practices, risk register
├── GLOSSARY.md                    ← domain, technical and English/Urdu terms
├── CHANGELOG.md · SECURITY.md · CONTRIBUTING.md
├── mtk-meds-mockup.html           ← interactive UI mockup (open in a browser; illustrative only)
├── hadi-medical-hall.html         ← first single-file storefront mockup; superseded by apps/web /hadi-medical-hall
├── docs/
│   ├── api.md                     every HTTP endpoint, who may call it
│   ├── go-live-checklist.md       software vs people/provider items before a real pharmacy
│   ├── guides/                    cashier, pharmacist, owner, platform admin
│   ├── runbooks/                  deploy, restore drill, support
│   └── security/review.md         security review and fixes
├── reports/                       ← approved syntheses: the source of truth for decisions
│   ├── MTK Meds SaaS master plan.md          (baseline)
│   ├── MTK Meds catalog and trust plan.md    (addendum 1 — amends the baseline)
│   ├── MTK Meds design system plan.md        (addendum 2 — UI/UX spec on top of both)
│   └── MTK Meds gap analysis and enhancements.md (addendum 3 — 2026 market/UX gaps, prioritised backlog)
└── research_notes/                ← evidence behind each report (cited findings vs. inferences)
    ├── MTK Meds SaaS master plan/
    │   ├── pharmacy_workflows.md     competitors, counter/purchasing/returns workflows
    │   ├── saas_strategy.md          architecture, security, pricing, roadmap
    │   ├── devices_offline.md        PWA install, peripherals, offline sync design
    │   └── pakistan_compliance.md    DRAP/provincial rules, FBR, SBP, privacy, WhatsApp
    ├── MTK Meds catalog and trust plan/
    │   ├── dataset_verification.md   public Pakistani medicine datasets checked
    │   ├── catalog_images.md         catalogue model, images, licensing, GS1
    │   └── complaints_fraud.md       complaint intake, referral routes, fraud controls
    └── MTK Meds design system plan/
        ├── screen_workflows.md       POS/storefront/owner/admin screen behaviour
        ├── themes_accessibility.md   tokens, contrast, WCAG 2.2, Urdu typography
        └── feedback_notifications.md sound, haptics, push, notification centre
```

### Precedence rule

When documents disagree: **[DECISIONS.md](DECISIONS.md) → latest addendum → earlier addendum → master plan → research notes.** Research notes are evidence, not decisions. Reconciled conflicts are listed in [DECISIONS.md §3](DECISIONS.md#3-cross-document-reconciliations).

---

## Plan on one page

### What we build first (pilot, weeks 1–8)

- **One city, 3–5 pharmacies, one offline-capable cash till per branch** on one certified Windows + USB scanner + 80 mm printer kit.
- **Counter sales** with exact pack identity (brand · strength · form · pack), box/strip/tablet conversion, batch/expiry with eligible FEFO, and blocking of expired or recalled stock.
- **Purchasing, receiving with bonus stock, supplier returns and credits**, plus sale-linked returns that go to quarantine.
- **Blind stock counts, cash shift close and a durable offline outbox** that never loses or duplicates a bill.
- **About 100 verified, rights-cleared packs** (sample target) checked by a pharmacist. No mass import of public spreadsheets.
- **Bilingual complaint intake (English/Urdu), batch hold and a recall drill.** These are P0 for live use.

### What we deliberately postpone

FBR integration (D-17), marketplace transactions, delivery and COD, multi-till offline, native wrappers, OCR/AI, chains, forecasting, WhatsApp. Each one has an explicit gate in [Master plan §5](reports/MTK%20Meds%20SaaS%20master%20plan.md#5-earn-expansion-through-paid-evidence-and-explicit-gates).

### What we never build first

Our own wallet or pooled funds, diagnostic or dosing AI, automatic substitution, a nationwide rider fleet, unvalidated cold chain, multi-seller baskets, or microservices.

### Surfaces

| Address | Who | Mode (design plan) |
|---|---|---|
| `mtkmeds.com` | Patients and caregivers | Calm Care |
| `pos.mtkmeds.com` | Pharmacy staff + owner mobile companion | Clinical Precision / Operations |
| `admin.mtkmeds.com` | Super-admin control plane: tenants, plans, flags, devices, billing, health ([Master §6](reports/MTK%20Meds%20SaaS%20master%20plan.md#6-run-mtk-as-a-multi-tenant-saas-with-a-governed-super-admin-control-plane)) | Operations (online only, MFA, two-person rule) |

### Proposed stack (subject to the kickoff review)

PostgreSQL (modular monolith, RLS) on **Supabase** · PostGIS for serviceability · current **supported** Next.js release · installable **PWA** · IndexedDB (Dexie) local transactions + service worker (Serwist) · an append-only inventory movement ledger · idempotent operation IDs · durable workers with outbox and dead-letter queue. See [Glossary](GLOSSARY.md) for the terms.

### Consolidated performance targets (proposed, certified hardware only)

| Measure | Target | Source |
|---|---|---|
| Cached search, input → usable results | p95 < 300 ms | Master §5, Design §3 |
| Exact cached scan → visible line | p95 ≤ 200 ms | Design §3 |
| Durable local sale save (excludes printing and payment processor) | p95 < 1 s | Master §5, Design §3 |
| Queued commands accepted or visibly flagged after stable reconnect | 99% within 5 min | Master §5 |
| Cloud RPO / RTO (paid production, only after drills prove it) | ≤ 15 min / ≤ 4 h | Master §4 |
| Lost or duplicated bills in scripted recovery tests | 0 | Master §5, Catalog §5, Design §5 |

---

## Developer quick start

Needs Node ≥ 22 and pnpm 12. No Docker needed: local database tests and the dev server use PGlite (embedded PostgreSQL).

```bash
pnpm install
pnpm check          # typecheck + lint + unit tests (all packages)
pnpm db:test        # migrations + RLS/integrity gate tests (PGlite; CI also runs them on Postgres 17)
pnpm --filter @mtk/pos dev   # counter app on http://localhost:3100 with a seeded demo pharmacy
pnpm --filter @mtk/web dev   # marketing site on http://localhost:3200 (storefront showcase at /hadi-medical-hall)
# The offline service worker runs in production builds; in dev set NEXT_PUBLIC_MTK_SW_DEV=1 to test offline.
pnpm --filter @mtk/ui gen   # regenerate tokens.css after editing tokens.ts
```

**Deploying:** follow [docs/runbooks/deploy.md](docs/runbooks/deploy.md). In short: `pnpm db:migrate` (schema), `pnpm env:init` (secrets file), `docker build` (image), `pnpm jobs:schedule` (Supabase cron), `pnpm admin:grant <email>` (first admin), then create pharmacies from the admin console. Every variable is listed in [.env.example](.env.example).

**Staff sign-in (production auth).** Development uses demo users. To run with real sign-in set `MTK_AUTH_MODE=supabase`, `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the project's public key; never the service key). The Supabase project must use an **asymmetric JWT signing key** (ES256/RS256); shared-secret HS256 tokens are refused. Tokens live in httpOnly, SameSite=Strict cookies. The owner enrols each till in Manage → Tills and gives staff its Till ID for the sign-in screen.

**Subscriptions on tills.** Production also needs `MTK_ENTITLEMENT_PRIVATE_JWK` (a P-256 private key in JWK form that signs till entitlements; bake the matching public key into the till build as `NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK`), `MTK_JOB_SECRET` (32+ characters) and a scheduler that calls `POST /api/jobs/subscriptions` with `Authorization: Bearer $MTK_JOB_SECRET` at 00:05 PKT (19:05 UTC) daily. `MTK_NOTICE_WEBHOOK_URL` (optional) receives subscription notices with rendered English/Urdu text; without it notices are only recorded in the notification log (owners and admins can read it; there is no in-app notice screen yet). "Payment received" notices are recorded on payment but not yet sent to the gateway. Development generates a signing key in `.data/`.

**Admin console.** `/admin` (demo mode lets you switch between seeded admin roles). In production every admin signs in with password **and** an authenticator app (Supabase MFA, AAL2 required); admin sessions last at most 8 hours. Full exports go to the private Supabase Storage bucket (`MTK_STORAGE_BUCKET`) and download through a short-lived signed link.

**Ops alerts.** Schedule `POST /api/jobs/alerts` every 5 minutes (bearer `MTK_JOB_SECRET`) with `ALERT_WEBHOOK_URL` set to the on-call channel; `ALERT_HEARTBEAT_URL` (optional) is pinged after each successful cycle for the external dead-man's switch.

**Gateways (optional).** `MTK_SMS_WEBHOOK_URL` receives khata reminders as `{ to, text }`. Payment providers post to `/api/webhooks/payments/<provider>` with `x-mtk-timestamp` and `x-mtk-signature` (hex HMAC-SHA256 of `timestamp.body`) using the secret in `MTK_PSP_SECRET_<PROVIDER>`.

**Marketplace.** Public at `/market`; staff handle orders under **Online orders** on the till. Schedule `POST /api/jobs/market` every 5 minutes (same bearer secret) to release expired holds. Guests can report a problem about a pharmacy at `/market/complaint` without an account. Prescriptions are stored in the same private storage bucket, never on a public URL. Provider payment events use the webhook above with kinds `market.payment.succeeded`, `market.payment.failed` and `market.refund.succeeded` (`reference` = order id). Online payment is offered to customers only when `MTK_MARKET_ONLINE_PAYMENTS=1` (set it once a licensed provider is contracted and its checkout is wired); until then customers pay at the counter.

| Path | What it holds |
|---|---|
| `packages/domain` | Pure, fully tested business rules: money (paisa), units, FEFO, sales, tenders, returns, shift close, subscriptions, signed offline entitlement, outbox, search, look-alike names, control plane (lifecycle, flags, elevation), billing helpers, alternatives, webhook signatures, marketplace rules, replenishment, rate limiting |
| `packages/sync` | Till-side offline store (IndexedDB/Dexie): atomic sale + outbox, push with safe retries, queue status |
| `packages/server` | Server services: PGlite (dev) and hosted PostgreSQL (`pg`) adapters, migration runner, onboarding (invites, staff, password set/reset, admin authenticator enrolment), operator scripts in `scripts/`, user-scoped DB access (RLS), exactly-once ingestion, branch catalogue, auth (staff, admin MFA), subscriptions and entitlement, control plane, billing, transfers, marketplace, chain, demo seed, PGlite adapter |
| `apps/pos` | Next.js 16 app: counter (scan/search, unit entry, look-alike warnings, alternatives, cash/QR, local save, sync bar, expiry, shift close, offline service worker), Manage, Transfers, Online orders, Owner; admin console at `/admin`; marketplace at `/market` |
| `apps/web` | Next.js 16 marketing site (real app screenshots, licensed photos listed at `/credits`, pricing from the billing seed, demo-request form) and the Hadi Medical Hall showcase storefront built on the same listing rules as the marketplace. Separate Vercel project |
| `packages/ui` | Design tokens (light/dark/high contrast) with automatic WCAG contrast tests |
| `supabase/migrations` | PostgreSQL schema with RLS: tenancy, catalogue, append-only stock ledger, exactly-once operation ingestion, subscriptions, admin audit, two-person approvals, control plane, billing documents, transfers, marketplace, chain |
| `supabase/tests` | Database gate tests (tenant isolation, exactly-once, append-only, auto-off, two-person rule) |
| `.github/workflows/ci.yml` | CI that runs everything above on every pull request |

## Documentation conventions

1. **Evidence labels.** Research notes separate *Cited findings* (backed by a linked source) from *Inferences/recommendations* (MTK proposals). Keep the two apart in new notes too.
2. **Dates are absolute.** Write "4 December 2026", never "last week". Every external claim carries the date it was checked.
3. **Numbers are labelled.** Prices, timelines, SLAs and performance numbers say *proposed*, *hypothetical* or *illustrative* unless they were measured.
4. **No overclaiming.** Avoid "100% offline", "all devices", "compliant", "genuine" or "instant" unless a tested gate proves it.
5. **Bilingual strings.** Safety-critical UI text needs a native-Urdu reviewer and a pharmacist sign-off. Keep identifiers such as `500 mg`, `PKR 1,250.00` and barcodes LTR-isolated.
6. **Change control.** A material change goes into [DECISIONS.md](DECISIONS.md) with a date, an owner and the documents it touches. Then update the affected report and this README's status line.
7. **Re-verification cadence.** Recheck regulatory, provider and platform-capability sources **before each release gate**, and at least quarterly. Before relying on a legal or vendor claim, check its date.

## Next actions

The eight pre-specification decisions are tracked in [DECISIONS.md §2](DECISIONS.md#2-open-decisions-blocking-the-implementation-specification). Nothing should go into an implementation specification until owners and dates are assigned to them.
