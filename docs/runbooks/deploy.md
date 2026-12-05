# Runbook — deploy MTK Meds to production

**Applies to:** `apps/pos` (counter, owner pages, admin console at `/admin`, marketplace at `/market`) on one container host + one Supabase project.
**Last verified:** 4 December 2026 against Supabase project `mtk-meds` (Postgres 17, ES256 auth keys).

## 0. What you need

| Item | Notes |
|---|---|
| Supabase project | Asymmetric JWT signing key (ES256/RS256) **in use** — HS256 tokens are refused by the app |
| Host | **Vercel** (current: project `mtk-meds`, team `mtkcodex297`, region `icn1` next to the database) or any container host (Dockerfile). Prescriptions, payment proofs and exports go to the private Supabase Storage bucket `mtk-private` (`pnpm storage:setup`), so no server disk is needed |
| Domain with HTTPS | e.g. `pos.mtkmeds.com`; cookies are `__Host-` + `Secure`, so plain HTTP will not sign in |
| SMTP provider for Supabase Auth | Supabase's built-in mailer only sends to your own team and is rate-limited: invitations and password resets **need** custom SMTP (Authentication → Emails → SMTP) |
| Operator machine | Node ≥ 22, pnpm 12, this repo, `.env.supabase.local` with `SUPABASE_ACCESS_TOKEN` + `SUPABASE_PROJECT_REF` (git-ignored) |

## 1. Database (once, then on every release)

```bash
pnpm db:migrate --dry-run   # what would change
pnpm db:migrate             # apply; safe to re-run (each file once, in its own transaction)
```

Uses `DATABASE_URL` if set, otherwise the Management API token. Run it **before** starting a new app version; the web process never changes the schema.
After the first run, check **Advisors → Security** in Supabase: the only expected notices are the three public marketplace/guest functions (`market_search`, `pharmacy_public_name`, `guest_complaint`), `authenticated` access to role-checked RPCs, and RLS-without-policy on `payment_events` / `_mtk_migrations` (server-only tables).

## 2. Environment

```bash
pnpm env:init     # creates/completes .env.production.local (git-ignored, mode 600)
```

It generates the till-licence key pair and the job secret **once** (never rotated by re-running), and fetches the Supabase URL, anon and service-role keys. Then fill in by hand:

- `MTK_PUBLIC_URL` — e.g. `https://pos.mtkmeds.com`
- `DATABASE_URL` — Supabase → **Connect** → *Session pooler* (port 5432) or *Direct*. Not the transaction pooler (6543): the app pins a connection per transaction and sets the role inside it.
- `DATABASE_CA_CERT_FILE=supabase/certs/supabase-root-2021.crt` — Supabase's public root CA (in the repo; the image sets it). TLS is verified by default.
- Prefer `pnpm db:app-role` over the `postgres` password: it creates the least-privilege `mtk_app` login role and writes `DATABASE_URL` (session pooler) for you.

See [`.env.example`](../../.env.example) for every variable. Copy the values into the host's secret store; do not ship the file in the image.

## 3. Supabase Auth settings

- **URL configuration:** Site URL = `MTK_PUBLIC_URL`; Redirect URLs include `MTK_PUBLIC_URL/account/password`.
- **SMTP:** custom provider (see §0).
- **MFA:** TOTP enrol + verify enabled (default). Admins set up their authenticator on first sign-in.
- **Password minimum:** 10 (set 4 December 2026, matches the app).
- Sign-ups stay **enabled**: marketplace customers create their own accounts. Staff and owners are only ever *invited*.

## 4a. Vercel (current production: https://mtk-meds.vercel.app)

- Project root directory `apps/pos`; `apps/pos/vercel.json` pins region `icn1` (Seoul, same as Supabase) and installs from the repo root. pnpm 12 comes from `packageManager` via `ENABLE_EXPERIMENTAL_COREPACK=1`.
- Environment (Production only; secrets marked *sensitive*): `MTK_AUTH_MODE`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MTK_ENTITLEMENT_PRIVATE_JWK`, `NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK`, `MTK_JOB_SECRET`, `DATABASE_URL`, `DATABASE_CA_CERT` (the PEM text: functions cannot read repo files), `DATABASE_POOL_MAX=2`, `MTK_TRUSTED_PROXY_HOPS=1`, `MTK_STORAGE_BUCKET`, `MTK_PUBLIC_URL`.
- Deploy: `vercel deploy --prod --scope mtkcodex297` from the repo root (token in git-ignored `.env.vercel.local`; `.vercelignore` keeps `.env*` and `.data` out of the upload).
- Limits that follow from serverless: uploads are capped at 4 MB (the order page shrinks phone photos first); exports download through a 60-second signed storage link; sign-in throttling is per instance (weaker than on one server).

## 4b. Marketing site and showcase storefront (`apps/web`)

A **separate** Vercel project from the counter app: it has no database, no secrets beyond the lead webhook, and can be redeployed at any time without touching tills.

- Vercel → New project from this repo → **Root directory `apps/web`**. `apps/web/vercel.json` installs from the repo root (`pnpm install --frozen-lockfile`) and pins region `bom1` (Mumbai, closest to Pakistani visitors).
- Domain: `mtkmeds.com` (+ `www` redirect). The counter app keeps `pos.mtkmeds.com`.
- Before pointing the domain at it, confirm the placeholders the site marks with a dotted underline: sales WhatsApp/e-mail and support hours (`lib/site.ts`); for Hadi Medical Hall, address, licence number, pharmacist and hours (`lib/shop.ts`). `/hadi-medical-hall` stays `noindex` and out of the sitemap until those are confirmed and the owner has approved it in writing.
- Photos are licensed (CC0, public domain, CC BY, CC BY-SA). Their credits are on `/credits` and next to captions; keep `lib/photo-credits.json` complete — `pnpm --filter @mtk/web test` fails if a photo has no licence record.
- Check after deploy: `/`, `/pricing`, `/hadi-medical-hall`, `/robots.txt`, `/sitemap.xml`; submit the demo form once and see it arrive at the webhook.

### Environment matrix

| Variable | `apps/pos` | `apps/web` | Secret | Notes |
|---|---|---|---|---|
| `MTK_AUTH_MODE`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` | ✓ | | | `supabase` in production |
| `SUPABASE_SERVICE_ROLE_KEY` | ✓ | | **yes** | Invitations and private storage. Never `NEXT_PUBLIC_` |
| `DATABASE_URL`, `DATABASE_CA_CERT(_FILE)`, `DATABASE_POOL_MAX` | ✓ | | **yes** (URL) | Session pooler, not 6543 |
| `MTK_ENTITLEMENT_PRIVATE_JWK` | ✓ | | **yes** | Never rotated by `env:init` |
| `NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK` | ✓ (build time) | | | Baked into the till build |
| `MTK_JOB_SECRET` | ✓ | | **yes** | Also stored in Supabase Vault for cron |
| `MTK_PUBLIC_URL`, `MTK_STORAGE_BUCKET`, `MTK_TRUSTED_PROXY_HOPS` | ✓ | `MTK_TRUSTED_PROXY_HOPS` | | Proxy hops = 1 on Vercel |
| `ALERT_WEBHOOK_URL`, `ALERT_HEARTBEAT_URL`, `MTK_NOTICE_WEBHOOK_URL`, `MTK_SMS_WEBHOOK_URL`, `MTK_PSP_SECRET_<P>` | ✓ | | **yes** | Optional integrations |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_POS_URL` | | ✓ | | Canonical URLs, links to the counter app and `/market/complaint` |
| `NEXT_PUBLIC_SALES_WHATSAPP`, `NEXT_PUBLIC_SALES_EMAIL` | | ✓ | | Shown publicly |
| `MTK_LEADS_WEBHOOK_URL` | | ✓ | **yes** | Unset → demo form answers 503, never drops a lead |

## 4. Build and run (container host)

```bash
docker build -t mtk-meds \
  --build-arg NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK="$(grep ^NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK= .env.production.local | cut -d= -f2-)" .
docker run --env-file .env.production.local -p 3100:3100 -v mtk-data:/data mtk-meds
```

- One instance for now: sign-in throttling is in memory per instance (security review §4).
- `MTK_TRUSTED_PROXY_HOPS` (default `1`): how many proxies sit in front of the app (platform load balancer = 1). Throttling uses the address that many hops from the right of `X-Forwarded-For`, so a client cannot fake it. Use `0` if the app is reached directly.
- Health check: `GET /api/health` → 200 `{ ok: true }` when the database is reachable.
- The till public key is **baked in at build time**: rebuild the image if it ever changes (it should not).

## 5. Scheduled jobs (Supabase cron)

```bash
pnpm jobs:schedule --dry-run
pnpm jobs:schedule
```

Creates `pg_cron` jobs that call the app with the bearer secret from Supabase Vault:

| Job | Schedule (UTC) | Endpoint |
|---|---|---|
| `mtk_subscriptions` | `5 19 * * *` (00:05 PKT) | `/api/jobs/subscriptions` |
| `mtk_alerts` | every 5 min | `/api/jobs/alerts` |
| `mtk_market` | every 5 min | `/api/jobs/market` |

Check: `select * from cron.job_run_details order by start_time desc limit 20;` and `select status_code, created from net._http_response order by created desc limit 20;`.
Set `ALERT_WEBHOOK_URL` (on-call channel) and optionally `ALERT_HEARTBEAT_URL` (external dead-man's switch) before relying on alerts.

## 6. First admin and first pharmacy

1. Supabase → Authentication → **Add user** for the operator (a separate account from any pharmacy account), or invite them.
2. `pnpm admin:grant ops@mtkmeds.com super_admin`
3. Sign in at `MTK_PUBLIC_URL/admin/login` → scan the QR code with an authenticator app → enter the code. Every admin does this on first sign-in.
4. Grant a **second** super admin the same way — two-person approvals need two people.
5. Admin console → **New pharmacy**: name, owner's e-mail, plan, first till. The owner gets an invitation e-mail; the console shows the **Till ID** to hand to the owner.
6. Owner: opens the invitation → chooses a password → on the counter computer opens `MTK_PUBLIC_URL/login` → e-mail, password, Till ID.
7. Owner: **Manage → Staff** to invite cashiers/pharmacists; **Manage → Tills** to enrol more tills (plan limits apply).
8. Verification admin: **Record licence**, then move the pharmacy to *pilot* (going live needs a verified, current licence).

## 6b. Verify against the real project

```bash
pnpm e2e:live                                   # app running locally on :3101 with .env.production.local
E2E_APP=https://pos.mtkmeds.com pnpm e2e:live   # the deployed app
```

Creates throwaway accounts and a test pharmacy, checks admin authenticator setup (real TOTP code), pharmacy creation, owner/cashier sign-in on the till, signed entitlement, staff limits and roles, jobs, and the public REST surface, then deletes them (audit-log entries stay). Last run 4 December 2026 against https://mtk-meds.vercel.app: private file upload, all onboarding, sign-in, permission, RLS and job checks passed; the alerts job needs `ALERT_WEBHOOK_URL`; e-mail checks hit Supabase's built-in mailer limits (custom SMTP needed).

## 7. Release checklist

- [ ] CI green (typecheck, lint, unit, database gates, migration runner on Postgres 17, both Next builds, counter JS budget ≤ 200 KB gzip, container build)
- [ ] `pnpm db:migrate --dry-run` reviewed, then applied
- [ ] Security advisor shows nothing new
- [ ] New image deployed; `/api/health` 200
- [ ] Tills pick up the update **between sales** (update banner); no pending bills lost — check *Platform health*
- [ ] `cron.job_run_details` shows the jobs succeeding after the deploy

## 8. Rollback

The app is stateless: redeploy the previous image. Migrations are forward-only; a bad migration is fixed with a new migration, never by editing an applied file. Restore procedures: [restore-drill.md](restore-drill.md).
