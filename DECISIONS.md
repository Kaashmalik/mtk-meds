# MTK Meds — Decision Log

**Last updated:** 4 December 2026 · Index: [README](README.md) · Terms: [Glossary](GLOSSARY.md)

This file is the top of the [precedence rule](README.md#precedence-rule). It records three things: what has been decided, what is still open, and how disagreements between documents were reconciled. Add new entries at the end of each section. Never delete an entry: mark it **Superseded by D-xx** instead.

Status values: **Decided** · **Proposed** (the default until an owner confirms it) · **Open** · **Superseded**.

---

## 1. Decisions carried from the reports

| ID | Decision | Status | Source |
|---|---|---|---|
| D-01 | Position MTK as a pharmacy operating system first. The marketplace comes later. | Proposed | Master §1 |
| D-02 | Keep the three web addresses: `mtkmeds.com`, `pos.`, `admin.`. The owner companion lives inside `pos.` | Proposed | Master §1, Design §1 |
| D-03 | The 8-week deliverable is a **restricted supervised pilot** (3–5 stores, one city), not a full rollout | Proposed | Master §5, Catalog §5 |
| D-04 | PWA first. Certify one Windows till kit. Add at most **one** native wrapper or print bridge, and only after a hardware spike | Proposed | Master §3 |
| D-05 | **One active offline selling till per branch** by default | Proposed | Master §3, Catalog §5 |
| D-06 | A physically completed offline sale is never deleted. It posts once, and any stock deficit is reconciled afterwards | Proposed | Master §3, Catalog §4 |
| D-07 | Modular monolith on PostgreSQL with RLS. Use the current *supported* framework release, not a pinned version | Proposed | Master §4 |
| D-08 | Day-1 catalogue = about 100 verified, rights-cleared packs. **No production import** of ODP, Kaggle, GitHub or DRAP index data without cleared rights | Proposed | Catalog §1 |
| D-09 | Keep identity, trade pack, image, private offer and inventory lot as separate entities | Proposed | Catalog §2 |
| D-10 | Bilingual complaint intake, batch holds and a recall drill are **P0 before live use** | Proposed | Catalog §3 |
| D-11 | Pharmacist-reviewed quotes replace prescription "bidding". One pharmacy per cart, click-and-collect first | Proposed | Master §2 |
| D-12 | AI/OCR only drafts fields for human verification. No diagnosis, dosing advice or substitution | Proposed | Master §2 |
| D-13 | No MTK wallet, pooled funds or escrow. Payments go only through an authorized provider | Proposed | Master §4, Catalog §4 |
| D-14 | Never paywall expiry/recall blocks, security, audit or essential exports. Billing grace never extends a regulatory licence | Proposed | Master §5, Catalog §4 |
| D-15 | WCAG 2.2 AA in both languages and every theme. Themes: System / Light / Dark / High Contrast | Proposed | Design §2 |
| D-16 | North-star metric: **weekly active branch-days with completed cash and stock reconciliation** | Proposed | Master §5 |
| D-17 | **FBR POS/e-invoicing integration deferred** for now. Pilot only non-Tier-1 stores, or stores that keep their existing FBR POS for fiscal invoices. Revisit before onboarding any Tier-1 store | Decided (owner, 2026-12-04) | Owner instruction; gap analysis §2.1 |
| D-18 | Gap-analysis enhancements (except FBR) merged into the master plan; Module 17 controlled-drug register added | Decided (owner, 2026-12-04) | Master §1, §3, §5 |
| D-19 | MTK is a multi-tenant SaaS with a governed super-admin control plane: full operational control, no silent access to patient data, second approver for irreversible actions | Decided (owner, 2026-12-04) | Master §6 |
| D-20 | Super admin fully controls subscriptions (plans, prices, dates, overrides). Expiry is automatic: Expiring → Grace → Restricted. **Auto-off stops new sales only**: in-progress sales, sync of bills already made, history, export and safety alerts stay available; payment reactivates instantly. Bilingual reminders at T−14/7/3/1, day 0, grace and restriction | Decided (owner, 2026-12-04) | Master §6 |
| D-21 | O-16 confirmed: grace **7 days**, restricted → cancelled **60 days**, plan-price notice **30 days**, expiring window **14 days** | Decided (owner, 2026-12-04) | Master §6 |
| D-22 | **Sync: Dexie (IndexedDB) + custom operation outbox**, server-authoritative and idempotent. MTK syncs *business operations* (sales, receipts, counts), not generic table rows, so an outbox fits better than a row-replication engine and adds no vendor dependency. PowerSync stays the fallback if the device spike fails the gate tests | Proposed (recommended) | O-12, Master §3 |
| D-23 | **Print path for the pilot: browser print dialog** on the certified kit; silent printing via one signed bridge only after the hardware spike proves the need | Proposed (recommended) | O-04, Master §3 |
| D-24 | **Codebase:** pnpm monorepo, TypeScript strict; `packages/domain` holds pure, fully tested business rules (money, units, FEFO, returns, subscriptions, search, look-alike names, outbox); PostgreSQL migrations with RLS in `supabase/`; Next.js apps added in Phase 2 | Proposed (recommended) | Roadmap Phase 1 |
| D-25 | **Money:** integer paisa everywhere; round half-up once per line; largest-remainder allocation for splits; partial-return refunds computed cumulatively so full returns always equal the original line total | Proposed (recommended) | Master §4 |
| D-26 | **Primary domain is `mtkmeds.com`** (replaces `mtkcodex.tech`): `mtkmeds.com` marketplace, `pos.mtkmeds.com` staff and owner app, `admin.mtkmeds.com` control plane | Decided (owner, 2026-12-04) | Master §1 |
| D-27 | **Brand renamed to MTK Meds** (was MTK Pharmacy); counter app is "MTK Meds Counter". Repo folder and package scope `@mtk/*` unchanged | Decided (owner, 2026-12-04) | — |

## 2. Open decisions blocking the implementation specification

These are the eight decisions from Master plan §5. Assign each an owner and a due date before writing the specification.

| ID | Decision needed | Owner | Due | Depends on |
|---|---|---|---|---|
| O-01 | Launch province and city, and the permitted product scope (excluding controlled and cold-chain products) | _unassigned_ | | Counsel |
| O-02 | Initial customer segment and branch count | _unassigned_ | | Discovery interviews |
| O-03 | Pharmacist, licence and seller responsibilities, including who is the dispensing party | _unassigned_ | | O-01, counsel |
| O-04 | Certified hardware kit and the offline stock/risk policy (safety-data staleness window) | _unassigned_ | | Hardware spike |
| O-05 | Authorized catalogue and migration sources. Rights ledger signed | _unassigned_ | | Data steward, counsel |
| O-06 | Accounting, tax (FBR POS / e-invoicing scope), retention and hosting rules | _unassigned_ | | Tax adviser, counsel |
| O-07 | Payment, delivery and channel provider approvals, including WhatsApp eligibility | _unassigned_ | | O-01, providers |
| O-08 | Funded team, support coverage, pricing experiments and measurable release gates | _unassigned_ | | Founder |

Also open (raised during this review):

| ID | Question | Notes |
|---|---|---|
| O-09 | Default counter search shortcut | See R-01 |
| O-10 | Safety-data staleness window that stops new sales offline | Needed by Catalog §2 and Design §1. No number is set yet |
| O-11 | Named safety lead, case officer and alternate, plus published support hours (PKT) | Catalog §3, §5 |
| O-12 | Sync engine (recommendation D-22; confirm after device spike): PowerSync (or similar) vs Dexie + custom outbox. Decide after a 2-week spike, before week 3 | Gap analysis §3 |
| O-13 | ~~FBR adapter scope~~: **deferred by D-17**. Still screen pilot stores for Tier-1 status during discovery | Gap analysis §2.1 |
| O-14 | Does an electronic controlled-drug register satisfy the provincial rules, or must paper run in parallel? | Gap analysis §2.2. Counsel |
| O-16 | ~~Grace / cancel / notice defaults~~: **closed by D-21** | |
| O-15 | Is the 2026 retail QR-payment mandate confirmed, and what is its scope for pharmacies? | Gap analysis §2.3 |

## 3. Cross-document reconciliations

Disagreements and gaps found while reviewing all three reports together.

| ID | Topic | Disagreement or gap | Resolution |
|---|---|---|---|
| R-01 | Counter search shortcut | Master §1 proposes `/` for search. Design §1 proposes **F2**. Both say the shortcut must be tested for conflicts | **Proposed:** make F2 the default (it does not collide with typing in quantity or Urdu fields) and offer `/` as a configurable alternative. Confirm in the hardware/keyboard spike (O-09). Keep `Alt+H` hold and `Alt+P` payment review as candidates |
| R-02 | Touch-target size | Master §1 says a "minimum 44 CSS px". Design §2 says the WCAG floor is ≥24 px and the MTK target is 44–48 px for primary controls | Both hold. **24 px is the compliance floor. 44–48 px is MTK's requirement for primary touch and quantity controls.** Compact keyboard rows (32–36 px) are allowed only in the keyboard-first desktop density |
| R-03 | Complaint/case management module | Master §1 lists 15 modules and has none for complaints. The catalog addendum makes complaint intake P0 | Add **Module 16 — Complaints, safety cases and referrals** (P0: bilingual intake, case states, holds, appeal. P1: referral directory, triage automation). The master plan now carries a note |
| R-04 | Performance targets | The targets are spread over two reports, and the design plan adds a scan target | Consolidated in the [README](README.md#consolidated-performance-targets-proposed-certified-hardware-only). No values changed |
| R-05 | Catalogue seeding | Master §4 says "verified pilot coverage". The catalog addendum sets about 100 packs and rejects public datasets for production | Catalog addendum governs (D-08) |
| R-07 | Scheduled/controlled drugs at the counter | The plans exclude them online only. The counter has no register | Add **Module 17 — Controlled-drug register**. Block scheduled SKUs until it exists (gap analysis §2.2) |
| R-08 | Pilot tender | "Cash only" vs the 2026 Raast QR expansion | Add a static Raast QR tender marked "verify received" to P0, with no MTK custody (gap analysis §2.3) |
| R-09 | Substitution vs alternatives | "Never auto-substitute" left the counter with no help when stock runs out | An alternatives panel showing only identical ingredient, strength and form; the pharmacist decides (gap analysis §2.4) |
| R-06 | Sources format | The master and catalog plans have numbered source lists. The design plan cites inline only | Acceptable for now. Future addenda should end with a dated Sources section |

## 4. Change log

| Date | Change | By |
|---|---|---|
| 2026-12-04 | Phases 4–6 software built. **D-17 (FBR) is due for the owner's review before any Tier-1 store is onboarded** — no FBR code was added; onboarding still screens for Tier-1 status | Implementation |
| 2026-12-04 | Brand renamed to MTK Meds (D-27); reports, research folders and mockup renamed; links verified | Owner |
| 2026-12-04 | Domain changed to mtkmeds.com (D-26) | Owner |
| 2026-12-04 | Phase 1 started: D-21 to D-25; domain and UI packages built and tested; DB migrations written (execution pending) | Implementation |
| 2026-12-04 | Added subscription control and auto-expiry (D-20, O-16) | Documentation review |
| 2026-12-04 | Merged enhancements into the master plan (D-18); FBR deferred (D-17); added IMPLEMENTATION_ROADMAP.md | Documentation review |
| 2026-12-04 | Added gap analysis (addendum 3): R-07 to R-09, O-12 to O-15 | Documentation review |
| 2026-12-04 | Created the README index, glossary and this decision log. Reconciled R-01 to R-06. Recomputed every contrast ratio in the design plan (all 19 published pairs match; hover pairs added) | Documentation review |
