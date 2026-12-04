# MTK Meds — security review pack (Phase 6)

Prepared for the **independent security review and penetration test**. This is the
internal review and the scope for the external testers; it does not replace them.

## 1. Scope for the external test

| Area | Entry points | Roles to test with |
|---|---|---|
| Till (counter) | `/`, `/manage`, `/transfers`, `/online`, `/owner`, `/api/*` (session, sync, catalog, manage, transfers, market/pharmacy, khata-reminders, export, doc) | owner, pharmacist, cashier, buyer, accountant of two pharmacies |
| Admin console | `/admin`, `/api/admin*` | each platform role: super admin ×2, verification, support, billing, catalogue steward, safety officer, auditor |
| Marketplace | `/market*`, `/api/market/*` | anonymous, two customers |
| Machine-to-machine | `/api/jobs/*` (bearer secret), `/api/webhooks/payments/<provider>` (HMAC) | none / forged |
| Public forms | `/market/complaint` → `/api/market/complaint` (throttled, no account) | anonymous |
| Database | Supabase PostgREST with the anon key and a signed-in user's token, directly | as above |

Out of scope without separate written permission: denial-of-service, social engineering, the hosting provider and Supabase themselves.

## 2. Controls in place (verify each)

- **Tenant isolation** in PostgreSQL row-level security on every table; an automated sweep (`packages/server/test/chain-security.test.ts`) checks every table and view with a `tenant_id` against a member of another pharmacy and against anonymous users, and that RLS is enabled on every public table.
- **Staff sessions**: Supabase access tokens verified on the server (ES256/RS256 only, expiry, issuer, audience, role); bound to an enrolled, unrevoked till of a pharmacy the user belongs to; httpOnly, SameSite=Strict, `__Host-` cookies.
- **Admin sessions**: separate cookies, 8-hour limit, **AAL2 required** (password + authenticator); admin pages never cached by the till service worker.
- **Two-person rule** for suspension, reactivation, free days, custom prices, plan prices, global settings, break-glass, recall broadcast, bulk export and archiving; the requester can never approve; approvals lapse after 7 days.
- **Support access** only after the owner approves, time-limited, bannered on every till, never customer data.
- **Sign-in throttling**: 30 attempts per address and 8 per account per 10 minutes (staff, admin, authenticator code, customer).
- **Headers**: Content-Security-Policy (no third-party origins, `frame-ancestors 'none'`, `object-src 'none'`), HSTS in production, X-Content-Type-Options, Referrer-Policy, X-Frame-Options DENY, Permissions-Policy, COOP.
- **Uploads** (payment proof, prescriptions, exports): file type by signature, size caps, random names, private directories, served only after an RLS check, `no-store`.
- **Webhooks**: HMAC-SHA256 over `timestamp.body`, 5-minute replay window, constant-time compare, deduplicated by provider event id; events move payment state only.
- **Jobs**: bearer secret of 32+ characters, constant-time compare; disabled when unset.
- **Audit**: append-only audit log for every admin action; append-only ledgers, sales, receipts, credit notes.
- **Privacy**: no medicine or patient data in notices, khata reminders, alerts or logs.

## 3. Issues found and fixed during the build

| # | Issue | Fix |
|---|---|---|
| 1 | The owner-update policy on `tenants` let a pharmacy owner change its own licence dates and lifecycle, bypassing the licence block on sales | Trigger refuses those columns to pharmacy users; only audited admin functions change them (Phase 4 part 3) |
| 2 | Any cashier could list customers who owe money | Reminder list restricted to owner and pharmacist (Phase 4 part 5) |
| 3 | Customer order list joined `tenants`, which customers cannot read, hiding every order | Public-name helper; test now asserts non-empty results (Phase 5) |
| 4 | Prescription viewer checked only the staff session when both a staff and a customer session existed | Each identity is checked separately under RLS (Phase 5) |
| 5 | `geolocation=()` would have blocked the marketplace location button | `geolocation=(self)` (Phase 6) |
| 6 | Notice-template edits were audited under a "feature flag change" label | Own `config.*` audit label (migration 15) |
| 7 | An approved bulk export was never built, so it could not be downloaded | Built on execution; super admin / auditor download under RLS |
| 8 | The ops alert cycle had no trigger, so no alert could ever be sent | `POST /api/jobs/alerts` (bearer secret) with heartbeat ping |
| 9 | On hosted Supabase every privileged SECURITY DEFINER RPC was executable by `anon` through `/rest/v1/rpc/*` (Supabase's default grant on new functions). Each refused anonymous callers internally, but the surface was public | Migration 18 revokes `anon`/`public` EXECUTE on all public functions except `market_search`, `pharmacy_public_name`, `guest_complaint`, and removes the default grant for future functions; verified: anonymous RPC call → 401 |
| 10 | Admin sign-in required an authenticator but there was no way to set one up | First sign-in enrols TOTP (QR, inline image only); the first code confirms it; refused once a verified factor exists |
| 11 | Production database connections would have needed TLS verification switched off | `pg` adapter verifies certificates by default (`DATABASE_CA_CERT`); `no-verify` is an explicit opt-in |

## 4. Known gaps (accepted for now, re-test after)

- Script CSP still needs `'unsafe-inline'` (Next.js inline bootstrap); move to per-request nonces in `proxy.ts`.
- Rate limits are per server instance (in memory); add a shared store when running more than one instance.
- The admin console shares an origin with the till. The hosted-PostgreSQL adapter now allows it to run as a separate deployment (`admin.` origin) of the same image; not done yet.
- Authenticated users can call role-checked RPCs through Supabase's REST API directly (bypassing the till binding the app adds). The app never uses the REST API; consider exposing no schemas in Supabase → API settings after the external test confirms nothing relies on it.
- First authenticator enrolment trusts the password alone: grant admin rights only right before the person signs in.
- Migrations 9–15 were verified on PGlite locally; CI also runs them on PostgreSQL 17 (`scripts/db-test-docker.sh`), which must pass before release.
- The second restore drill against production targets (RPO ≤ 15 min, RTO ≤ 4 h) waits on production.

## 5. Re-test checklist

1. Cross-tenant reads and writes through PostgREST with a real token from pharmacy B.
2. Role escalation: cashier calling owner/pharmacist RPCs; support calling super-admin RPCs.
3. Session fixation and cookie flags on all three session types.
4. Upload bypass (polyglot files, path traversal in stored paths).
5. Webhook replay, signature stripping, oversized bodies.
6. Two-person bypass (same person with two roles, expired approvals).
