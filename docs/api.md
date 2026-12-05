# API reference

**Applies to:** `apps/pos` (counter, owner, admin console, marketplace) and `apps/web` (marketing site).
**Last checked against the code:** 5 December 2026. Source of truth is each `route.ts`; update this file in the same pull request as any route change.

All endpoints are JSON over HTTPS on the app's own origin. Cookies are `httpOnly`, `SameSite=Strict`, and `__Host-`/`Secure` in production. Database reads and writes run **as the signed-in user**, so row-level security decides what each role sees even if a route has a bug.

## Who can call what

| Marker | Meaning | How it is checked |
|---|---|---|
| **Staff** | Signed-in pharmacy user on an enrolled till | `requireUser()` (`lib/server.ts`): Supabase access token (ES256/RS256) + till binding; role from the membership |
| **Admin** | Platform admin with password **and** authenticator (AAL2) | `requireAdmin()` (`lib/admin.ts`); admin sessions last at most 8 h |
| **Customer** | Marketplace customer account | `requireCustomer()` (`lib/customer.ts`) |
| **Job** | Scheduler | `Authorization: Bearer $MTK_JOB_SECRET` (`jobAuthorised()` in `lib/jobs.ts`) |
| **Signed** | Payment provider | `x-mtk-timestamp` + `x-mtk-signature` = hex HMAC-SHA256 of `timestamp.body` with `MTK_PSP_SECRET_<PROVIDER>`; 5-minute replay window; deduplicated |
| **Public** | Anyone | Rate-limited where it accepts input |
| **Dev** | Development only | Returns 404 unless demo auth is active; demo auth is refused in production |

Errors are `{ "error": "<plain sentence>" }` with a matching status: 400 bad input, 401 not signed in, 403 role not allowed, 404 unknown, 409 conflict, 429 throttled, 503 not configured.

## Counter and back office (`apps/pos`)

| Route | Methods | Caller | Purpose |
|---|---|---|---|
| `/api/auth/login` | POST | Public (throttled) | Staff sign-in with e-mail, password and Till ID; sets session cookies |
| `/api/auth/logout` | POST | Staff | Revokes refresh tokens and clears cookies. The till stays enrolled; unsynced bills stay on it |
| `/api/auth/password` | POST | Public (link token) | Set a password from an invitation or reset link |
| `/api/auth/recover` | POST | Public (throttled) | Send a password-reset e-mail |
| `/api/session` | GET | Staff | Who is signed in, role, pharmacy, branch and till |
| `/api/catalog` | GET | Staff | Everything a till needs offline: catalogue, lots with safety status, look-alike list, customers, suppliers |
| `/api/entitlement` | GET | Staff | Signed token (ECDSA P-256) saying whether this till may start new sales, and until when offline |
| `/api/sync` | POST | Staff | Receives queued till operations; each operation ID is applied **exactly once** |
| `/api/heartbeat` | POST | Staff | Till check-in: version, queue size, oldest pending bill, rejected count, free storage |
| `/api/alias` | POST | Staff | "Searched X, picked this pack" becomes an alias suggestion for the catalogue steward |
| `/api/customers` | GET, POST | Staff | Khata customers: list, create, credit limit |
| `/api/khata-reminders` | GET, POST | Staff (owner, pharmacist) | Customers due a reminder; send via the SMS gateway or mark "reminded in person". Text carries name, pharmacy and amount only |
| `/api/suppliers` | GET | Staff | Suppliers, purchase orders, payables and credit recovery |
| `/api/manage` | GET, POST | Staff (role-checked) | Manager queue: pending counts, complaints, stock exceptions, staff, tills, support elevation |
| `/api/transfers` | GET, POST | Staff (role-checked) | Branch transfers: dispatch, receive, shortage reasons, head-office stock requests |
| `/api/reports` | GET | Staff (owner) | Gross profit and related reports for a date range |
| `/api/owner` | GET | Staff (owner; `owner_mobile` entitlement or flag) | Owner companion: today, yesterday, khata outstanding, exceptions, go-live checklist |
| `/api/doc` | GET | Staff (owner/accountant) or Admin (billing) | One billing document (invoice, credit note, receipt) for printing |
| `/api/export/[id]` | GET | Staff (owner) or Admin | Download a prepared full export through a short-lived signed link |
| `/api/demo-role` | POST | Dev | Switch the demo user between cashier, pharmacist and owner |
| `/api/health` | GET | Public | `200 { ok: true }` when the database is reachable. Use for uptime checks |

## Marketplace (`apps/pos`, under `/market`)

| Route | Methods | Caller | Purpose |
|---|---|---|---|
| `/api/market/search` | GET | Public | Search verified, live, licensed sellers in range. No exact stock; controlled medicines never listed; branches silent for 24 h left out |
| `/api/market/auth` | POST | Public (throttled) | Customer sign-up, sign-in and sign-out. Staff and admin cookies are untouched |
| `/api/market/orders` | GET, POST | Customer | Place, accept a quote, cancel and list orders. One pharmacy per order; stock held atomically |
| `/api/market/rx` | POST, GET | Customer (upload), Staff (view for their order) | Private prescription upload with recorded consent; withdrawable until collection. Bodies capped at about 4.5 MB on serverless hosts |
| `/api/market/pharmacy` | GET, POST | Staff | The pharmacy's online orders (quote, ready, collected, refunds due) and its online-ordering settings |
| `/api/market/complaint` | POST | Public (throttled) | Guest complaint about a pharmacy, English or Urdu, without an account. Limited per pharmacy and sender; possible-harm reports get a looser limit, and branch-wide spikes raise an alert |

## Admin console (`apps/pos`, under `/admin`)

| Route | Methods | Caller | Purpose |
|---|---|---|---|
| `/api/admin/auth/login` | POST | Public (throttled) | Admin step 1: password. Only platform admins continue |
| `/api/admin/auth/mfa` | POST | Public (pending-MFA cookie) | Admin step 2: authenticator code, or first-time authenticator setup. Upgrades to AAL2 |
| `/api/admin/auth/logout` | POST | Admin | Sign out of the console |
| `/api/admin` | GET, POST | Admin (role-checked) | Console data and actions: pharmacies, lifecycle, licences, plans, billing, flags, two-person requests, recalls, platform health |
| `/api/admin/proof` | POST | Admin (billing) | Payment proof upload: JPG, PNG or PDF checked by file signature, 5 MB, private storage |
| `/api/admin/demo` | POST | Dev | Act as one of the seeded demo admins |

## Jobs and webhooks (`apps/pos`)

| Route | Methods | Caller | Schedule | Purpose |
|---|---|---|---|---|
| `/api/jobs/subscriptions` | POST | Job | 00:05 PKT daily | Subscription state changes and notices; idempotent (each notice claimed before sending) |
| `/api/jobs/alerts` | POST | Job | Every 5 min | Platform alert rules, webhook delivery with dedup, heartbeat ping |
| `/api/jobs/market` | POST | Job | Every 5 min | Release expired marketplace holds and expire their orders |
| `/api/webhooks/payments/[provider]` | POST | Signed | On event | Payment events: `subscription.*`, `market.payment.succeeded`, `market.payment.failed`, `market.refund.succeeded` |

`pnpm jobs:schedule` creates the three jobs in Supabase cron (see [deploy runbook §5](runbooks/deploy.md#5-scheduled-jobs-supabase-cron)).

## Marketing site (`apps/web`)

| Route | Methods | Caller | Purpose |
|---|---|---|---|
| `/api/lead` | POST | Public (5 per 10 min per address; honeypot) | Demo request `{ name, phone, pharmacy, city, tills, note }`. Forwarded to `MTK_LEADS_WEBHOOK_URL`; returns 503 if that is not set, so a lead is never silently dropped |

Pages: `/`, `/pricing`, `/security`, `/privacy`, `/terms`, `/credits`, `/hadi-medical-hall` (showcase storefront, `noindex`), plus `/robots.txt` and `/sitemap.xml`.
