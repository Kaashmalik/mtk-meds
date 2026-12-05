# Security policy

MTK Meds holds pharmacy sales, stock, credit (khata) and prescription records. We treat reports about it seriously.

## Reporting a vulnerability

Please report privately, not in a public issue:

- E-mail: **security@mtkmeds.com** *(placeholder: confirm the mailbox exists before publishing this file)*
- Include what you found, how to reproduce it, and what data it exposes. Please do not access, change or keep real pharmacy or patient data beyond what proves the issue, and do not run load or denial-of-service tests.

We aim to acknowledge reports within 3 working days (PKT) and to tell you what we will do and when. *(Proposed target; confirm with the support hours, DECISIONS O-11.)*

## Scope

| In scope | Out of scope |
|---|---|
| The counter app, admin console and marketplace (`apps/pos`) | Social engineering of pharmacy staff or MTK Meds staff |
| The marketing site (`apps/web`) | Findings that need a rooted device or physical access to a till |
| Database policies and functions in `supabase/migrations` | Third-party services (Supabase, Vercel) themselves: report to them |

## How the system is protected

The controls, the issues fixed during the build and the known gaps are in the [security review](docs/security/review.md). In short: every database read runs as the signed-in user under row-level security; admins need password and authenticator; sensitive admin actions need a second admin; files are in a private bucket behind short-lived links; till entitlements are signed; the service-role key never reaches a browser.

## Supported versions

Only the latest deployment is supported. Tills update between sales.
