# MTK Meds — Gap Analysis and Recommended Enhancements

**Addendum 3 · Web research checked 4 December 2026.** This addendum compares the three plans ([master](MTK%20Meds%20SaaS%20master%20plan.md), [catalog & trust](MTK%20Meds%20catalog%20and%20trust%20plan.md), [design system](MTK%20Meds%20design%20system%20plan.md)) with what Pakistani pharmacy POS vendors advertise in late 2026, with 2026 payment and tax developments, with medication-safety UX evidence, and with current web-performance practice. Decisions: [DECISIONS.md](../DECISIONS.md) · Terms: [GLOSSARY.md](../GLOSSARY.md) · Index: [README](../README.md)

> **Evidence quality.** Most competitor information comes from **vendor marketing** and has not been independently verified. Several tax and payment points come from **news or consultancy summaries**, not primary FBR or SBP texts. Each such item is labelled *verify* and must be confirmed by counsel or a tax adviser before it drives scope. None of this is legal advice.

## Summary

The plans are strong on safety, offline integrity and honesty. Compared with the Pakistani market in 2026, they have **six material gaps**:

1. **FBR POS integration is deferred to P1,** but competitors sell it as a headline feature and Tier-1 pharmacies face tax consequences without it.
2. **There is no controlled/scheduled-drug register** for counter dispensing.
3. **The pilot is cash-only,** while Raast QR acceptance has scaled fast and was reportedly made mandatory for retail outlets in 2026.
4. **There is no pharmacist-facing "same salt" alternatives view.** Competitors offer one, and blocking substitution is not the same as hiding alternatives.
5. **There are no look-alike/sound-alike (LASA) display defences** such as Tall Man lettering, strength emphasis and pick-time scan verification.
6. **Search has no Roman Urdu or phonetic matching,** which is how many Pakistani users actually type brand names.

Speed and UX need four upgrades:

- Measure **INP** in the field.
- Evaluate a **managed sync engine** against the custom outbox.
- Keep **customer data capture optional** at the counter.
- Offer a **"live in one day" onboarding path**.

## 1. Market check: what Pakistani competitors advertise (late 2026)

| Feature advertised by PK vendors *(vendor claims)* | Status in MTK plans | Gap? |
|---|---|---|
| Batch/expiry tracking, FEFO, **30/60/90-day expiry reports** ([LookPOS](https://lookpos.com/pk/pharmacy), [PaakiShop](https://paakishop.com/blog/pharmacy-pos-software-pakistan)) | Batch/FEFO are P0. Shelf-life worklists are **P1** | **Minor.** Promote a basic 30/60/90 expiry view to P0. It is cheap, and buyers expect it in a demo |
| Offline billing + cloud sync, scanner and printer support ([Mint POS](https://www.mintpos.pk/pos-for/pharmacy)) | Covered, with stronger integrity guarantees | No. This is MTK's differentiator: prove it in demos |
| **FBR Tier-1 POS / digital invoicing**, QR on receipt ([Mint POS](https://www.mintpos.pk/pos-for/pharmacy), [PharNix](https://pharnix.com/), [FBR POS](https://www.fbrpos.com/industries/fbr-pos-Pharmacy/)) | "Conditional fiscal adapter", **P1** | **Yes, material.** See §2.1 |
| **Narcotic/scheduled-drug registers** ([MedicsPK](https://medicspk.com/pharmacy), [LookPOS](https://lookpos.com/pk/pharmacy)) | Not present. Controlled medicines are excluded only from *online* sale | **Yes, material.** See §2.2 |
| Brand ↔ generic search, **suggest equivalents when out of stock** ([PaakiShop](https://paakishop.com/blog/pharmacy-pos-software-pakistan)) | Salt search exists. Substitution is forbidden. No alternatives view | **Yes.** See §2.4 |
| WhatsApp billing and **due-recovery reminders** ([PharNix](https://pharnix.com/)) | WhatsApp deferred on policy grounds. Customer credit aging is P0 | **Partial.** See §2.3 |
| Urdu UI, multi-branch central dashboard ([Switcher Techno](https://www.switchertechno.com/products/pos-software/pharmacy/), [MedicsPK](https://medicspk.com/pharmacy)) | Covered (bilingual P0, chains later) | No |

**Positioning implication.** Feature lists are converging. MTK should not try to out-list competitors. It should win on three provable claims: *no lost or duplicate bills offline*, *every strip traceable to a batch and supplier credit*, and *FBR-ready without breaking offline*. The third claim is the one no vendor page explains.

## 2. Material gaps and recommended fixes

### 2.1 FBR integration: design it into P0 data, ship the adapter by P1 — *deferred by owner decision D-17; kept for reference*

- **Evidence:** FBR's FAQ requires Tier-1 retailers to integrate POS, and a vendor page states that pharmacies meeting the Tier-1 definition are included ([FBR FAQ](https://download1.fbr.gov.pk/Docs/20201201313212651FAQs-POSIntegration.pdf), [FBR POS](https://www.fbrpos.com/industries/fbr-pos-Pharmacy/)). Sources disagree on the input-tax penalty: 15% in the 2020 FAQ, 40% in a 2026 consultancy guide ([BACO](https://bacoconsultants.com/blogs/fbr-pos-integration-tier-1-retailers-2026)). About 13.7k retailers were reportedly integrated by August 2026 ([Pakera](https://pakera.pk/fbr-pos-integrated-retailers-13731-august-2026/)). *Verify all of this with a tax adviser.*
- **Gap:** P1 timing is acceptable for non-Tier-1 pilot stores. Retrofitting fiscal numbering onto an offline ledger is expensive, though.
- **Recommendation (P0 data, P1 adapter):**
  - Reserve fiscal fields on the sale now: FBR invoice number, POS ID, submission state, QR payload and fiscal response.
  - Treat submission to FBR as **another outbox operation**, using the same idempotent ID and a separate state: `local saved → synced → fiscal submitted → fiscal acknowledged/rejected`.
  - Print the receipt immediately. If the fiscal number is unavailable offline, mark it *"FBR invoice pending"* and offer a reprint or e-receipt once it is acknowledged. Confirm with the tax adviser that this deferred pattern is acceptable.
  - Screen pilot stores for Tier-1 status during discovery. If any pilot store is Tier-1, the adapter moves to P0 for that store.

### 2.2 Controlled/scheduled-drug register at the counter (P0 gate)

- **Evidence:** Provincial Drug Sale Rules require registers for narcotic and controlled sales, with serial number, date and prescriber, producible to inspectors ([Sialkot procedure rules](https://sialkot.punjab.gov.pk/system/files/Procedure-Rules-for-Drug-Sale-License.pdf), [Punjab Drug Sale Rules](https://www.dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf)). A records-retention period of at least three years is cited for sale and purchase records. Whether an electronic register satisfies the rules is **not established**. *Verify per province.*
- **Gap:** The plans exclude controlled medicines from the marketplace, but pilot pharmacies will still sell them over the counter.
- **Recommendation:** Add a schedule/control class to the medicine identity. At sale, require the prescriber, Rx reference, named pharmacist and quantity, and write an immutable register entry. Provide a printable inspector view and keep the paper register in parallel until counsel confirms otherwise. **Until this is built, block scheduled SKUs in MTK** and keep those sales on the store's existing register. Add this as Module 17 (see [DECISIONS](../DECISIONS.md)).

### 2.3 Payments and credit: Raast QR and digital *udhaar*

- **Evidence:**
  - More than 2.6 million merchants were onboarded to Raast P2M by March 2026 ([Tribune](https://tribune.com.pk/story/2630109/digital-payments-target-merchant-growth)).
  - QR codes were reportedly made mandatory for retail outlets in January 2026 ([Dawn](https://www.dawn.com/news/1968923)). *Verify scope and enforcement.*
  - Dynamic Raast QR is available through providers, including at the doorstep ([Dawn/PayFast](https://www.dawn.com/news/1962818)).
  - Shopkeepers widely use khata apps for credit reminders ([Udhaar Book](https://apps.apple.com/app/1542333203)).
- **Gap:** The pilot is "cash only", and credit reminders depend on deferred WhatsApp.
- **Recommendation:**
  - **P0:** Record the store's own static Raast QR as a tender type *"QR — verify received"*. The cashier confirms receipt in their banking app. Show it as unverified in the shift close until it is reconciled. MTK holds no funds.
  - **P1:** Generate dynamic QR with the amount and reference through an authorized provider, with signed webhook confirmation. This uses the idempotency pattern from Master §4.
  - **Credit (khata):** Add a customer statement, limit warnings at checkout, and SMS or in-app due reminders. Use WhatsApp only after the policy check (Master §4). Show reminder text in Urdu and English, and never include medicine names in reminders.

### 2.4 "Same salt" alternatives: visible to the pharmacist, never automatic

- **Gap:** Competitors suggest equivalents, but MTK's rule "never auto-substitute" leaves the counter with no help when stock runs out.
- **Recommendation:** When an item is out of stock or blocked, show an **"Alternatives — pharmacist decides"** panel. It lists in-stock packs with an **identical ingredient(s), strength, dosage form and release type**, each with price and batch. Different strengths or forms are never listed. Choosing one is a pharmacist action, recorded with a reason. For Rx orders it requires customer consent (Master §2). Hide the panel for narrow-therapeutic-index and scheduled items unless pharmacist policy allows it.

### 2.5 Look-alike/sound-alike (LASA) defences

- **Evidence:** Tall Man lettering, barcode verification and read-back are standard layered defences against LASA errors. The evidence for Tall Man alone is mixed, so it should be one layer among several ([AHRQ PSNet](https://psnet.ahrq.gov/web-mm/medication-mix-bad-worse), [ACSQHC standard](https://www.safetyandquality.gov.au/sites/default/files/migrated/National-Standard-for-the-Application-of-Tall-Man-Lettering-Project-Report-with-appendices-PDF-700KB.pdf), [PubMed review](https://pubmed.ncbi.nlm.nih.gov/32198938/)).
- **Recommendation:**
  1. Keep a **pharmacist-curated LASA pair list** for the Pakistani market and render those names in Tall Man (e.g. *glipiZIDE / glyBURIDE*) in search results, the cart and receipts.
  2. Show the **strength in bold** next to the name, and never truncate it on narrow screens.
  3. When a search returns a LASA pair, show both with a "check name and strength" badge instead of auto-selecting.
  4. **Scan-to-verify at pick** for Rx and quote orders. A picked barcode that does not match the selected pack blocks the line (this extends Master §1, workflow 1).
  5. Avoid a typeface where `l/I/1` or `0/O` look alike, especially for batch codes.

### 2.6 Search that matches how people type

- **Gap:** The plans specify brand, salt and code search. Pakistani staff and customers often type brand names in **Roman Urdu or phonetically**, with misspellings and mixed scripts.
- **Recommendation:** Build a local (offline) search index with typo tolerance, phonetic normalisation and an alias table reviewed by the data steward. Each alias maps to an exact pack and is never a fuzzy auto-select. Rank by exact code, then exact brand and strength, then alias, then fuzzy. Fuzzy hits always need explicit selection. Log misses so stewards can add aliases weekly. Target: **zero-result rate below 3%** on the pilot catalogue (proposed).

## 3. Speed: what to measure and how to stay fast

| Recommendation | Why | Where |
|---|---|---|
| Add **INP ≤ 200 ms (p75, field)** as a release metric on every surface, with RUM on certified tills ([web.dev INP](https://web.dev/articles/inp), [optimize INP](https://web.dev/articles/optimize-inp)) | The existing targets measure tasks, not general responsiveness. INP catches slow handlers, long tasks and large DOMs | All surfaces |
| **Virtualise long lists** (inventory, ledgers, case queues). Keep the cart DOM small. Move search indexing to a **Web Worker** | Large DOMs and main-thread work are the main INP killers | POS, admin |
| Run a 2-week **sync-engine spike**: PowerSync (Postgres → local SQLite, Supabase integration, first-class offline writes) vs the planned Dexie + custom outbox ([PowerSync + Supabase](https://www.powersync.com/blog/offline-first-apps-made-simple-supabase-powersync), [local-first overview](https://smashingmagazine.com/2026/05/architecture-local-first-web-development/)) | Building and hardening an outbox is the riskiest engineering item. A managed engine may cut weeks. Note that the sources are vendor-adjacent | Architecture (new O-12) |
| Whatever engine is chosen, keep the **server-authoritative movement ledger, idempotent operation IDs and deficit reconciliation** (Master §3) | These rules are product guarantees, not engine features | Non-negotiable |
| Use **Speculation Rules prerendering** for marketplace browsing only, behind feature detection; it is Chromium-only and not Baseline ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API), [Chrome](https://developer.chrome.com/docs/web-platform/prerender-pages)) | Navigation feels instant for customers on Android Chrome. Never prerender POS or anything that changes state | Marketplace |
| Set **performance budgets in CI**: initial POS JS ≤ 200 KB gzip (proposed), no animation library in checkout (Design §5), image thumbnails ≈ 150 KB WebP (Catalog §2) | Low-spec Windows tills and Android phones on slow networks | All |
| Do **predictive pre-sync** at shift start: prefetch today's likely SKUs, prices, recalls and customer-credit balances | The first sale after opening is fast even on a cold cache | POS |

## 4. User-friendliness: friction to remove

| Enhancement | Rationale |
|---|---|
| **Customer details are optional at the counter.** Ask only for credit, Rx, controlled sales or a complaint | One retailer found that capturing customer details nearly doubled transaction time, and staff stopped doing it ([Shopify](https://www.shopify.com/blog/pos-experience)) |
| A **"Go live in one day" onboarding path**: Excel import from the previous POS, opening stock by scanning shelves, a 15-minute role-based first-sale tutorial, and a printed shortcut card in Urdu and English | Switching cost is the main adoption barrier in a converging market. Extends Module 15 |
| A **one-screen shift close**: expected vs counted cash, QR pending verification, credit given, returns, then *Explain variance* | Turns the north-star metric (reconciled branch-days) into a 3-minute task |
| **E-receipt via SMS link** as an alternative to paper, with no medicine names in the SMS | Saves paper, provides a later FBR QR, and gives an independent complaint entry point (Catalog §3) |
| An **owner morning digest** (in-app/push): yesterday's sales, cash variance, expiring stock (30/60/90), overdue supplier credits, unverified QR | The owner gets value without opening dashboards |
| **Unit-aware quantity entry**: type `1b 2s 3t` for box/strip/tablet, with the live total in tablets shown | Matches Master §1, workflow 1 (123 tablets) and is faster than three fields |
| **Consistent empty and error states** that always say what happened, what is safe, and the next action | Extends Design §3–4 to every screen |

## 5. Marketplace positioning (from the 2026 landscape)

Delivery-led players already exist and are expanding: Dawaai ([App Store](https://apps.apple.com/pk/app/dawaai/id1338629177)), Tabba Pharmacy in Karachi ([ProPakistani](https://propakistani.pk/2026/02/12/tabba-pharmacy-expands-access-to-medicines-online-with-doorstep-delivery-service-across-karachi/)), and Getz Pharma × Daraz with 24–72 h delivery ([Getz](https://getzpharma.com/articles/getz-pharma-and-daraz-sign-mou-to-bring-essential-medicines-to-doorsteps-across-pakistan-within-24-to-72-hours/)). A 2025 JMIR study found persistent **legitimacy concerns** about Pakistani online-pharmacy apps ([JMIR mHealth](https://mhealth.jmir.org/2025/1/e59884/PDF)).

**Recommendation:** Do not compete on delivery speed. Compete on **verified local stock you can collect today from a licence-checked pharmacy**, which only an operating POS can supply. This confirms D-01 and D-11 and makes the scoped trust badges (Design §1) the main marketing asset.

## 6. Prioritised backlog

| Priority | Item | Section | Effort (rough) |
|---|---|---|---|
| **P0** | Block scheduled SKUs until the register exists, or build the register | §2.2 | S / M |
| ~~P0~~ **Deferred (D-17)** | ~~Reserve fiscal fields and a fiscal outbox state~~. Still screen pilot stores for Tier-1 status | §2.1 | — |
| **P0** | Static Raast QR tender with "verify received" and reconciliation in the shift close | §2.3 | S |
| **P0** | LASA list, Tall Man rendering, bold strength, pick-time scan verification | §2.5 | M |
| **P0** | Basic 30/60/90 expiry view | §1 | S |
| **P0** | INP field metric and CI performance budgets | §3 | S |
| **P0** | Sync-engine spike (decision before week 3) | §3 | M |
| **P1** | FBR adapter, dynamic QR through a provider, khata reminders | §2.1, §2.3 | M / L |
| **P1** | Alternatives panel (pharmacist decides) | §2.4 | M |
| **P1** | Roman Urdu/phonetic search and alias workflow | §2.6 | M |
| **P1** | One-day onboarding, one-screen close, e-receipt, owner digest, unit-aware entry | §4 | M |
| **P2** | Marketplace speculation-rules prerendering | §3 | S |

## Sources

Checked 4 December 2026. Vendor pages show advertised claims only. News, consultancy and vendor tax summaries are secondary: confirm against FBR, SBP and provincial primary texts.

- Competitors: [SoftwareSuggest PK list](https://www.softwaresuggest.com/pharmacy-software/pakistan) · [LookPOS](https://lookpos.com/pk/pharmacy) · [Mint POS](https://www.mintpos.pk/pos-for/pharmacy) · [PharNix](https://pharnix.com/) · [MedicsPK](https://medicspk.com/pharmacy) · [Switcher Techno](https://www.switchertechno.com/products/pos-software/pharmacy/) · [PaakiShop guide](https://paakishop.com/blog/pharmacy-pos-software-pakistan) · [Jantrah](https://jantrah.com/pharmacy-management-software)
- FBR: [POS integration FAQ](https://download1.fbr.gov.pk/Docs/20201201313212651FAQs-POSIntegration.pdf) · [BACO 2026 guide](https://bacoconsultants.com/blogs/fbr-pos-integration-tier-1-retailers-2026) · [Pakera integration count](https://pakera.pk/fbr-pos-integrated-retailers-13731-august-2026/) · [URCA](https://urcapk.com/taxation/tier-1-retailer-pos-integration-pakistan-tax-compliance/)
- Controlled drugs: [Punjab Drug Sale Rules](https://www.dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf) · [Sialkot procedure rules](https://sialkot.punjab.gov.pk/system/files/Procedure-Rules-for-Drug-Sale-License.pdf) · [Tribune — DRAP enforcement (2018)](https://tribune.com.pk/story/1639371/enforce-drug-sales-rules-drap?amp=1)
- Payments/credit: [Tribune — merchant growth](https://tribune.com.pk/story/2630109/digital-payments-target-merchant-growth) · [Dawn — QR mandatory](https://www.dawn.com/news/1968923) · [Dawn — PayFast Raast QR](https://www.dawn.com/news/1962818) · [Profit — JazzCash 1M QR merchants](https://profit.pakistantoday.com.pk/2026/03/31/jazzcash-hits-1-million-raast-qr-merchants-advancing-pm-shahbaz-sharifs-cashless-economy-initiative) · [Udhaar Book](https://apps.apple.com/app/1542333203)
- Medication safety: [AHRQ PSNet](https://psnet.ahrq.gov/web-mm/medication-mix-bad-worse) · [ACSQHC Tall Man standard](https://www.safetyandquality.gov.au/sites/default/files/migrated/National-Standard-for-the-Application-of-Tall-Man-Lettering-Project-Report-with-appendices-PDF-700KB.pdf) · [PubMed LASA review](https://pubmed.ncbi.nlm.nih.gov/32198938/) · [Pharmacy Times](https://www.pharmacytimes.com/view/look-alike-soundalike-drugs-why-confusion-happens-and-how-health-systems-can-prevent-it)
- Performance/offline: [web.dev INP](https://web.dev/articles/inp) · [web.dev optimize INP](https://web.dev/articles/optimize-inp) · [MDN Speculation Rules](https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API) · [Chrome prerender](https://developer.chrome.com/docs/web-platform/prerender-pages) · [PowerSync + Supabase](https://www.powersync.com/blog/offline-first-apps-made-simple-supabase-powersync) · [Smashing — local-first architecture](https://smashingmagazine.com/2026/05/architecture-local-first-web-development/)
- UX/market: [Shopify — POS experience](https://www.shopify.com/blog/pos-experience) · [Dawaai](https://apps.apple.com/pk/app/dawaai/id1338629177) · [Tabba Pharmacy](https://propakistani.pk/2026/02/12/tabba-pharmacy-expands-access-to-medicines-online-with-doorstep-delivery-service-across-karachi/) · [Getz × Daraz](https://getzpharma.com/articles/getz-pharma-and-daraz-sign-mou-to-bring-essential-medicines-to-doorsteps-across-pakistan-within-24-to-72-hours/) · [JMIR mHealth 2025](https://mhealth.jmir.org/2025/1/e59884/PDF)
