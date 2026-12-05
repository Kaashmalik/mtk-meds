# Platform admin guide

For MTK Meds staff using the console at `/admin`. Set-up of the first admins is in the [deploy runbook §6](../runbooks/deploy.md#6-first-admin-and-first-pharmacy).

## Signing in
Password, then the 6-digit code from your authenticator app. On first sign-in you scan a QR code to set the authenticator up. Sessions end after 8 hours. Never share an account: two-person approvals depend on two real people.

## Roles
| Role | Can |
|---|---|
| Super admin | Everything below; global settings and plan prices by two-person request |
| Verification | Record and verify drug-sale licences; move pharmacies to pilot or live |
| Support | Request time-limited, owner-approved access to a pharmacy |
| Billing | Payments, proofs, invoices, credit notes, receipts, renewals |
| Catalogue steward | Review alias suggestions and catalogue entries |
| Safety officer | Recall broadcast (with a second approver), kill switch on feature flags |
| Auditor | Read-only access to the audit log |

## Onboard a pharmacy
1. **New pharmacy**: name, owner's e-mail, plan, first till. The owner gets an invitation e-mail (needs custom SMTP in Supabase). Give the owner the **Till ID** shown.
2. **Record licence** (verification role) with number and expiry. A pharmacy cannot go live without a verified, current licence.
3. Move lifecycle **onboarding → pilot → live**, with a reason each time.

## Billing
Record a manual payment with its proof (JPG, PNG or PDF; checked by file signature). Paying an invoice extends coverage and issues a receipt. Credit notes can never exceed the invoice. Every document is numbered without gaps and never deleted.

## Two-person requests
Suspend or reactivate, free days, custom price, plan price change, global settings, break-glass access, platform-wide recall, full export and archiving all create a **request**. A second admin (not the requester) approves it before it runs.

## Recall broadcast
Safety officer creates the recall (product, batches, reason); a second admin approves. It reaches every till at its next sync and blocks the batches from sale.

## Platform health
Tills, silent tills (no check-in in 24 h), unsynced bills, oldest unsynced bill and review queue per pharmacy. Alerts go to the on-call channel (`ALERT_WEBHOOK_URL`); follow the [support runbook](../runbooks/support.md).
