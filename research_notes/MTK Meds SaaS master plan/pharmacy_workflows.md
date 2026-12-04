# Premium pharmacy workflows and credible competitor benchmarks for MTK Meds

Research cut-off and access date: **4 December 2026**. Planning only; no implementation or project-code changes. Scope: Pakistan-first multi-tenant pharmacy POS, ERP, B2B procurement, marketplace and delivery.

Evidence labels: **Vendor claim** means a capability described by its supplier, not independently tested. **Product documentation** is stronger evidence of described behavior, but still not an independent performance evaluation. **Regulator fact** means a statement in a primary regulator publication. **Recommendation/inference** means a proposed MTK design, not a verified competitor capability or legal requirement.

## 1. What do credible competitors establish as baseline and premium capability?

### Takeaway

Four verified benchmarks—two Pakistan pharmacy systems, one international pharmacy system, and one international ERP/retail platform—make pack breaking, expiry-aware inventory, purchasing and chain visibility baseline expectations. Premium value should come from trustworthy operational closure, not an ever-longer module list.

### Cited Findings

#### Source register: ten precise primary-source links

All ten pages below were fetched and read on **2026-12-04**. Undated marketing pages establish what the vendor advertised when accessed, not when a feature launched. No future event or projected benefit is treated as an accomplished fact.

1. **S1 — Candela Pharmacy feature list. Vendor claims:** generic-name search within sales; controlled-item restrictions and movement reports; batch/expiry capture with configurable mandatory entry; batch numbers on invoices; manufacturer-grouped purchase orders; sale-based ordering; loose sales and supplier returns in packs or loose quantities. The shelf/rack paragraph duplicates pack/loose text, so detailed bin behavior is not established by that paragraph. [Candela Pharmacy features](https://www.candelapharmacy.com/pharmacy-retail-pos-features/)
2. **S2 — Candela Pharmacy home. Vendor claims:** missed-sales capture and outlet-to-head-office restocking requests; delivery order handling, route planning, proof of delivery and returns; a packaged medicine database. Customer quotes about audits, synchronizing outlets and transfers are vendor-hosted testimonials, not independent evidence. [Candela Pharmacy](https://www.candelapharmacy.com/)
3. **S3 — LumenSoft home. Vendor claims:** pharmacy is offered “on-premise only for now”; separate Nimbus offerings serve cloud retail/restaurant use. Therefore do not describe Candela Pharmacy itself as verified cloud-native SaaS or assume every CandelaRMS integration applies to pharmacy. [LumenSoft products](https://lumensoft.biz/)
4. **S4 — Oscar pharmacy solution. Vendor claims:** tablet/strip/box sales with automatic stock updates; FEFO enforcement; 30/60/90-day expiry alerts; distributor-return planning reports; generic-formula search; supplier/PO management; branch inventory/transfers; role-based owner/pharmacist/cashier permissions; digital prescriptions; patient history; controlled-medicine tracking; profit/loss and dead-stock analysis. Its DRAP/FBR-compliance statements are vendor assertions, not regulatory certification established here. [Oscar pharmacy POS](https://oscar.pk/solutions/pharmacy)
5. **S5 — PioneerRx pharmacy software. Vendor claims:** customizable intake/pre-check workflows; will-call bins and bagging; medication synchronization and automatic refills; loyalty; accounts receivable; recommended ordering/returns; multiple-wholesaler EDI; central-office sharing of pricing, dispensing, patient and receivables information; POS delivery/drawer reconciliation. US payer, Medicare, DEA and 340B functionality is jurisdiction-specific and not evidence of Pakistan readiness. [PioneerRx software features](https://www.pioneerrx.com/pharmacy-software)
6. **S6 — PioneerRx mobile/add-on page. Vendor claims:** RxLocal refill requests enter the fill queue; patient reminders, family information and two-way messaging; mobile inventory sync; delivery tracking, messaging, signatures and routing via RxMile. The page identifies apps/add-ons; do not assume identical inclusion, availability, price or service coverage in Pakistan. [PioneerRx mobile apps and add-ons](https://www.pioneerrx.com/pioneerrx-mobile-apps)
7. **S7 — Odoo 19 FEFO documentation. Product documentation:** FEFO allocation uses assigned removal dates; lots/serials and expiration-date settings must be enabled; category removal rules can override location rules. Its worked example illustrates selection across more than one lot. This is a generic inventory benchmark, not evidence of pharmacist validation. [Odoo FEFO removal](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/shipping_receiving/removal_strategies/fefo.html)
8. **S8 — Odoo 19 units documentation. Product documentation:** different purchase/sales units convert to an inventory unit; large-pack purchases and individual-unit sales are an explicit use case; purchase units must share the appropriate unit category. [Odoo units of measure](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/product_management/configure/uom.html)
9. **S9 — Odoo 19 inventory-adjustment documentation. Product documentation:** counts can be assigned by user/date; expected quantities can be hidden; adjustments create stock-movement history; changes between count and posting prompt confirmation; reversing an adjustment adds history rather than deleting the original entry. [Odoo inventory adjustments](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/warehouses_storage/inventory_management/count_products.html)
10. **S10 — DRAP recall, action date 26 November 2026. Regulator fact:** Preva-28F batches 8186 and 8181 were identified as substandard; pharmacies/medical stores are instructed to check stock, stop supplying the affected batches, quarantine remaining stock and return it to supplier/company. This establishes a real batch-specific recall workflow, not merely an inventory optimization rationale. [DRAP Preva-28F recall alert](https://www.dra.gov.pk/safety_info/product_recalls/recall_alerts/65-recall-alert-substandard-preva-28f-batch-8186-8181-by-aries-pharmaceuticals-pvt-ltd-peshawar/)

#### Comparison: supported capabilities, not feature inventions

| Benchmark | Relevance | Verified advertised/documented scope | What MTK should learn | Important uncertainty |
|---|---|---|---|---|
| **Candela Pharmacy / LumenSoft — Pakistan** | Pharmacy-specific local incumbent benchmark | Loose/pack sales and supplier returns; generic search; controlled-item controls; batch invoices; manufacturer/sales-based POs; missed-sales and delivery claims. [S1](https://www.candelapharmacy.com/pharmacy-retail-pos-features/), [S2](https://www.candelapharmacy.com/) | Fit real pharmacy purchasing and pack-breaking behavior before broad marketplace expansion. | On-premise-only pharmacy positioning; bonus-stock valuation, recall closure and offline conflict handling not demonstrated. [S3](https://lumensoft.biz/) |
| **Oscar — Pakistan** | Local cloud-positioned POS/pharmacy benchmark | Explicit tablet/strip/box sales; FEFO and expiry alerts; distributor-return planning; branches, permissions, prescriptions and financial reporting. [S4](https://oscar.pk/solutions/pharmacy) | These headline features alone are not a defensible premium moat. | No independent confirmation of compliance, enforcement edge cases or claimed revenue-loss figures; financial reporting does not establish a complete accounting ledger. |
| **PioneerRx — international/US** | Deep dispensing and patient-workflow benchmark | Intake/pre-check, bags/will-call, refill/med-sync, wholesaler ordering, central office, loyalty, receivables and delivery reconciliation. [S5](https://www.pioneerrx.com/pharmacy-software), [S6](https://www.pioneerrx.com/pioneerrx-mobile-apps) | Coordinate queues, pharmacist decisions and handoffs; use patient engagement to reduce friction, not to automate prescribing. | Pakistan localization, local medicine data, payment/courier connectivity and box-strip handling are not established by these pages. |
| **Odoo 19 — international ERP/retail platform** | Inventory/control benchmark, not a pharmacy dispensing product in this evidence | Purchase/sales/inventory UoM conversion; lot/removal-date FEFO; assigned/blind counts; auditable adjustments and reversals. [S7](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/shipping_receiving/removal_strategies/fefo.html), [S8](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/product_management/configure/uom.html), [S9](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/warehouses_storage/inventory_management/count_products.html) | Productize configuration-sensitive controls into safer pharmacy defaults. | These pages do not establish prescription validation, Pakistan pharmacy compliance, or recall management out of the box. |

### Inferences

- **Premium wedge hypothesis:** “Every sale, strip, batch, supplier credit and delivery reconciles” is a clearer position than “POS + ERP + AI + marketplace.” Validate willingness to pay with pharmacists and owners before treating this as established demand.
- Transparent exception queues—unreceived transfers, unsettled supplier credits, stock variances, missed sales and delivery/COD mismatches—are likely more useful than dozens of isolated dashboard charts.
- Match local dispensing depth while borrowing international queue management and ERP-grade movement history. Do not copy US reimbursement infrastructure merely because it appears in a mature vendor’s feature list.
- Treat catalog quality, migration and assisted onboarding as part of premium delivery, not just screen design.
- **Owner-value ordering, as a hypothesis to validate:** first prevent unsafe/incorrect sales and stock loss; next recover supplier credits and control customer debt; then reduce buying/closing/counting effort; then improve owner visibility and repeat-service convenience. Forecasting and AI rank after these outcomes, not above them.

### Gaps

- No independent head-to-head implementation tests, market-share evidence, service reliability measurements or audited ROI were obtained. Vendor superlatives, testimonials, customer counts and Oscar’s “2–5%” manual-tracking revenue-loss assertion are deliberately not used as market facts.
- Marg’s site could not be retrieved; it is excluded rather than assigned remembered or invented features. DVAGO’s fetched homepage yielded no useful text and is not used to assert a marketplace workflow.
- Bonus schemes, valuation methods, pack-level independent price policies, actual recall blocking and supplier-credit recovery require scripted vendor demonstrations; “not established” does not mean “not offered.”
- Applicable provincial pharmacy licensing, qualified-person requirements, scheduled-drug rules, records retention, e-pharmacy permission, tax/invoicing applicability and medicine-pricing rules need separate legal verification. A vendor’s “DRAP compliant” phrase is not an adequate legal source.

## 2. Which personas, end-to-end workflows and safety gates should MTK support?

### Takeaway

Design one traceable stock-and-money lifecycle, with a distinct pharmacist authorization boundary. The workflows below are **MTK recommendations**, not assertions that every competitor or Pakistani pharmacy already follows them.

### Cited Findings

- Local benchmarks explicitly describe loose/pack handling, supplier returns and tablet/strip/box sales. These justify investigating conversion correctness as a first-class acceptance test. [S1](https://www.candelapharmacy.com/pharmacy-retail-pos-features/), [S4](https://oscar.pk/solutions/pharmacy)
- DRAP’s cited recall requires a sequence of stock checking, stop-supply, quarantine and supplier return for named batches. Expiry alerts alone do not cover that sequence. [S10](https://www.dra.gov.pk/safety_info/product_recalls/recall_alerts/65-recall-alert-substandard-preva-28f-batch-8186-8181-by-aries-pharmaceuticals-pvt-ltd-peshawar/)
- PioneerRx describes separate intake, pre-check and pickup/bagging steps, plus pharmacy-linked refill requests and delivery reconciliation. These are primary vendor evidence for studying handoff-oriented workflows. [S5](https://www.pioneerrx.com/pharmacy-software), [S6](https://www.pioneerrx.com/pioneerrx-mobile-apps)
- Odoo explicitly documents the stale-count problem when stock moves between physical count and posting. This is a documented operational failure mode, not a speculative MTK edge case. [S9](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/warehouses_storage/inventory_management/count_products.html)

### Inferences

#### Personas and authority boundaries — recommended

| Persona | Main jobs | Recommended restrictions |
|---|---|---|
| Owner / tenant administrator | Commercial setup, branches, prices, permissions, exception review | No invisible edits to completed movements; patient access should follow role and purpose, not ownership alone. |
| Pharmacist / authorized dispenser | Prescription review, clinical clarification, final verification, counseling, recall action | Named sign-off; cashier, rider and AI cannot impersonate this role. |
| Cashier / sales assistant | Search, assemble sale, take payment, receipt, shift close | Cannot silently bypass Rx controls, recalled stock or below-policy discount limits. |
| Buyer / storekeeper | PO, goods receipt, bonus schemes, returns, expiry review, counts | Separate count entry from significant variance approval; separate receipt from supplier-payment authority where staffing permits. |
| Chain operations manager | Replenishment, interbranch transfers, catalog policies and cross-branch exceptions | Explicit branch/legal-entity scope; dispatch does not count as destination receipt. |
| Accountant | Supplier/customer ledgers, credit notes, expenses, settlement, reconciliation | Corrections through linked reversals/adjustments, with closed-period controls. |
| Customer / caregiver | Submit Rx, request refill, approve quote, collect/receive, consent | Shared phone number is not sufficient proof of access to every family member’s medicines. |
| Supplier / licensed B2B buyer | Quote, confirm availability, fulfill PO, resolve short receipt/return | Tenant data is private; buyer eligibility and supplier credentials require checks. |
| Marketplace support / picker / rider | Order coordination, picking, delivery exception and proof | Minimum necessary data; riders do not need diagnoses or unrestricted prescription images. |
| SaaS support operator | Onboarding, troubleshooting, recovery | Time-limited, logged support access; no default cross-tenant patient visibility. |

#### A. Counter dispensing: request to completed sale

1. Select correct tenant, branch, cashier session and patient where required. Search brand/generic/barcode with **strength, formulation, manufacturer and pack size visibly distinct**.
2. Classify OTC/Rx/restricted items using a reviewed product/rules catalog; collect and link prescription evidence as applicable. Preserve source image separately from entered data.
3. Route relevant items to pharmacist review: prescription legibility, patient, medicine, strength/form, quantity, directions, contraindication concerns and required prescriber clarification. Unknown or missing clinical information must not appear as a reassuring “safe” result.
4. Reserve eligible branch stock, propose FEFO batches, enforce recall/quarantine/expiry blocks, show pack/strip/unit quantity and exact price before payment.
5. Picker confirms product and actual batch; pharmacist performs final verification as required. Barcode mismatch, changed strength, changed batch or altered directions resets the relevant approval.
6. Finalize invoice, payment and stock movement once; print label/receipt and pharmacist-approved instructions. Link each fulfilled quantity to its batch and original sale.
7. If only part can be supplied, record actual dispensed quantity and outstanding request with explicit patient confirmation. Never charge or mark the full Rx supplied while dispensing only part.

**Safety gates:** no automatic AI diagnosis, autonomous prescribing, substitution or dose alteration. Generic search may reveal candidates, but must not equate matching ingredient text with clinical interchangeability. Pharmacist/prescriber authorization must follow validated local rules; record who approved a change and why. OCR/AI may draft structured fields later, but the original and each critical field require human verification before release.

**Return path:** link to original invoice and batch; separate refund eligibility from suitability for resale. Returned medicine enters a non-saleable/quarantine decision workflow rather than automatically increasing available stock.

For an original-sale-linked partial return, preserve the sold unit and its conversion snapshot, original net price/discount allocation, previously returned quantities and refund method. A mixed box/strip/unit return must never exceed the original base-unit quantity. Allocate rounded discounts/refunds consistently and reconcile any final residual on the last eligible return; do not refund using today's pack price or merely reverse cash without reversing the linked quantity/cost effects.

#### B. Box–strip–unit conversions and pricing

- Maintain a product-specific, versioned conversion graph and smallest **permitted** sale unit: e.g., a hypothetical box has 10 strips of 10 tablets, so one box equals 100 tablets. A bottle, inhaler, sachet or indivisible sterile pack need not permit the same breakdown.
- Keep base-unit quantity for arithmetic, but preserve **pack state**: two sealed boxes are not the same fulfillment promise as 200 loose tablets. Track sealed/open pack availability or use an explicit opening/repacking event. Do not turn loose stock into a sealed-box promise.
- Capture sale unit, conversion version, quantity, price policy, actual batch and rounding at transaction time. A later supplier pack-size change must not rewrite old invoices.
- Decide explicitly whether prices are proportional or independent by package level, subject to applicable rules. Store the applicable printed/reference price, effective sale price, discounts and policy history; a generic division algorithm is not legal pricing validation.
- Hypothetical acceptance example: receive 3 boxes at 100 tablets each; sell 1 box + 2 strips + 3 tablets, consuming 123 tablets and leaving 177. A return of 1 strip restores 10 tablets to the correct stock status and original valuation context, not one box.
- Handle currency precisely and round predictably at the approved transaction boundary. If a box price does not divide evenly into the unit price, document the policy and test recomposition; do not silently create aggregate overcharging.
- Multi-unit rounding acceptance example: a hypothetical PKR 1,000 box containing 30 saleable units has an unrounded proportional unit value of PKR 33.3333…. Three separately priced units at PKR 33.33 total PKR 99.99, which is not exactly the PKR 100 proportional price of a three-unit pack. Select and disclose the permitted package/line rounding policy; retain higher-precision calculation values and a reproducible residual allocation for discounts, tax and partial returns. Do not promise both arbitrary independently rounded package prices and perfect proportional recomposition.
- Separate sale quantity from dosage: selling 10 tablets is not permission for software to decide dose or duration.

#### C. Supplier purchasing, bonus stock and supplier returns

1. Capture missed sales, minimum-stock exceptions and outlet requests. Buyer reviews demand, usable stock, open POs, expiry exposure and transfer alternatives.
2. Choose supplier and record PO unit, paid quantity, bonus quantity, discount, agreed price, expected batch/shelf-life constraints, tax treatment and payment/return terms.
3. Receive against PO by actual product, batch, expiry and condition; record short supply, overdelivery, damaged goods and separate bonus entitlement versus bonus actually received.
4. Post only accepted quantities to saleable stock. Quarantine questionable stock; match invoice, receipt and PO before approving payment exceptions.
5. Record supplier invoice/AP and due date; reconcile supplier statements. A received bonus is not customer revenue.
6. Near-expiry/damaged/recalled stock becomes a batch-specific return request; capture supplier approval/reference, physical dispatch, credit expected, credit received and final reconciliation.
7. Keep “goods sent back” separate from “supplier credit accepted.” Alert for missing credits and rejected claims.

**Hypothetical costing illustration, not a verified Pakistan accounting/tax rule:** 10 paid boxes at PKR 1,000 plus 1 identical free box yield 11 boxes at PKR 10,000 total acquisition cost before other adjustments, or PKR 909.0909 per box under a pooled-effective-cost policy. A policy valuing bonus boxes at zero can distort item-level margins if not handled consistently. Agree the accounting treatment with the accountant; retain both invoice cost and allocated effective cost.

**Bonus edge cases:** free product different from paid product, bonus with different batch/expiry, delayed bonus, cash rebate, returns that claw back the scheme, and tax bases that differ from allocated inventory cost. Do not assume “10+1” is equivalent to an unconditional cash discount.

#### D. Batches, FEFO, recall and stocktaking

- Scope batch identity by product/manufacturer and supplier provenance; never assume a short batch string is globally unique. Preserve manufacturer expiry as entered from the pack; do not infer medicine shelf life merely from receipt date.
- Select FEFO only among **eligible** batches: saleable status, expiry and customer/order minimum remaining shelf life, branch location and pack-state requirements. FEFO is not permission to allocate expired or recalled stock.
- Recall case: authorized operator attaches the alert, confirms product/manufacturer/batches and scope, immediately blocks affected available and reserved stock across connected branches, creates pick/hold tasks, and checks pending fulfillment.
- Record quarantined units, in-transit units, sold quantities and identifiable affected customers separately. Produce an authorized outreach/task list where lawful; do not claim anonymous OTC sales can always be traced to individuals.
- Closure requires branch acknowledgments and quantities reconciled to quarantine, supplier return, approved disposition and unsettled financial claims. A read notification is not recall completion.
- Stocktaking: scope branch/bin/batch; take a count snapshot and freeze the scope or reconcile intervening movements; count sealed/open quantities with hidden expected balances where possible; recount material discrepancies; require reason and approver; post signed adjustment; preserve history.
- Physical recall segregation and cold-chain controls remain real-world responsibilities; software acknowledgments cannot prove that a person actually moved or safely stored the medicine.

#### E. Profit, accounting and chain workflows

- Report **net sales**, **COGS**, **gross profit**, **operating expenses**, **cash collected**, **receivables** and **marketplace settlement receivables** separately. Revenue, cash and profit are not interchangeable.
- Keep the chosen cost method distinct from physical picking: FEFO determines which stock should move; it does not, by itself, specify FIFO or weighted-average accounting.
- Customer credit controls: require an identified authorized account holder, opening balance evidence, approved limit/terms, due dates, receipts allocated to invoices, aging and named approval for exceptions. A cashier must not silently enlarge a limit, erase a debt or convert a cash refund into an undocumented credit. Distinguish patient identity from the person financially responsible.
- Supplier ledger controls: reconcile invoice, receipt, bonus entitlement, debit/credit notes, returns, payments and supplier statements; flag duplicate invoice numbers within supplier scope and unmatched payments/credits. Supplier balance changes need supporting documents and an audit trail, not direct overwrites.
- Post purchase, sale, return, shrinkage, expiry write-off, supplier credit and payment effects consistently; link reversals to originals. Reconcile stock valuation to ledger and cash/card/COD settlements to tenders.
- Show actual-versus-estimated margin if landed charges/credits are pending. Do not offer “exact profit” when opening balances, bonus stock, returns or expenses are incomplete.
- Chain flow: branch request → head-office approval → source reservation → batch-specific dispatch → in-transit balance → destination receipt/shortage → resolution. Preserve acquisition cost and provenance; movement within one legal entity is not automatically an external sale.
- Centralize catalog/rules and price-effective dates with controlled branch overrides. Keep branch P&L and stock distinct; do not double count transfers in consolidated sales.
- Multi-tenant means different pharmacy businesses, not merely branches. Independent tenants must not see one another’s patient files, purchase costs, supplier terms or raw stock movements. Publish only explicitly permitted marketplace availability.

#### F. Loyalty and refills

- Start with optional customer identification, consent, purchase history, transparent points/refunds and communication preferences; use pharmacy-approved promotional eligibility.
- Refill flow: consent/opt-in → reminder or customer request → check remaining authorization and changed regimen → pharmacist review/clarification → quote/reservation → normal dispensing/delivery → completion.
- Repeat purchase is not automatically a valid refill. Do not automatically renew antibiotics, restricted products or expired authorizations; do not infer adherence merely from a sale.
- Protect family/caregiver permissions, shared phones and discreet notification text. Permit opt-out. Do not award incentives in ways that encourage unnecessary medicine use.

#### G. B2B procurement and marketplace fulfillment

**B2B buyer journey:** verify business/supplier eligibility → search approved catalog → compare unit-normalized price, bonus-adjusted cost, shelf life, availability, freight, credit and return terms → request/accept quote → PO → supplier confirmation → receipt discrepancies → invoice/credit reconciliation. Begin with RFQ/PO exchange and manual supplier confirmations; do not promise live supplier APIs before integrations exist.

**Consumer marketplace journey:** choose serviceable area → search approved catalog → upload Rx where needed → pharmacy acceptance/pharmacist review → confirm availability/price/allowed changes → atomic stock reservation → pick actual batch → final release → tamper-evident packing as appropriate → rider handoff → delivery attempt/proof → tender/COD settlement → permitted return/refund handling.

- Name the dispensing seller and maintain seller-specific invoices, pharmacist responsibility, inventory and settlement. Cross-tenant marketplace stock must not become one unowned pooled inventory.
- If a basket spans sellers, either reject/simplify it for the pilot or show separate suborders, fees, approvals, delivery promises and refunds explicitly.
- Restrict initial geography, sellers and product classes. Exclude temperature-sensitive/high-risk/restricted delivery until packaging, custody, identity and legal controls are validated.
- Do not let an unavailable SKU trigger an AI substitution. Any proposed change returns to pharmacist authorization and customer confirmation.
- Track fulfillment and money with related but separate states. Delivered does not imply COD remitted; canceled does not imply payment refunded; paid does not imply pharmacist approved.
- Handle failed delivery as a custody and stock-status decision, not an automatic restock. Reservation timeouts release stock without deleting the order history.

#### H. Urdu/English accessibility and role-specific experience

These are recommended product requirements, not capabilities established for the benchmark vendors.

- Provide English/Urdu interface labels and help with correct right-to-left layout where appropriate; test mixed-direction medicine names, batch codes, amounts, dates and phone numbers. Preserve original medicine/strength identifiers rather than relying on an unreviewed translation.
- Support search aliases/transliteration when locally validated, but show exact brand, generic, strength and form for confirmation. Language assistance must not imply pharmaceutical equivalence.
- Use high contrast, scalable text, clear focus/keyboard navigation and text plus icons for safety status; do not encode expiry/recall solely in color. Pharmacist-approved bilingual customer directions can help, but machine-translated dose instructions must never be silently issued.
- **Counter UI:** keyboard/barcode-first, fast repeated entry, information-dense but clearly grouped. Keep strength, form, sale unit, batch/expiry, quantity, price, patient/Rx status and payment context visible; avoid decorative cards that force extra navigation.
- **Owner mobile companion:** glanceable cash/sales/margin caveats, stockout/expiry exposure, debt/credit aging, transfer and delivery exceptions, and explicit approval tasks. Allow secure drill-down; do not reproduce every dense counter table or enable risky bulk adjustments by default.
- Scope mobile notifications to actionable exceptions and avoid patient-sensitive lock-screen text. The owner companion is a trustworthy premium convenience; safety/audit foundations remain universal.

#### I. Migration, onboarding and staff training

- Begin with one branch and a named owner/pharmacist/accountant sponsor. Inventory existing medicine identifiers, units, batch/expiry completeness, prices, supplier/customer accounts, outstanding returns and credit balances before promising a migration date.
- Map and deduplicate catalog records with human approval; distinguish strength/form/manufacturer/pack variants. Do not merge records merely because names resemble each other.
- Import through a dry run with reject reports and totals reconciled to source records: opening quantities by batch/status, inventory value, supplier payable, customer receivable, open PO/returns and outstanding delivery settlements. Unknown batch/expiry becomes an explicit unresolved/quarantined opening-stock exception, not fabricated data.
- Count or independently verify opening stock; obtain signed approval of opening ledgers and pricing/conversion rules. Set a cutover boundary and archive read-only originals; avoid double-entering the same live sales in two systems.
- Train by role using realistic scenarios: break a pack, partial dispense, pharmacist hold, sale-linked return, bonus receipt, recall, count discrepancy, customer credit collection, supplier credit and COD close. Provide concise English/Urdu job aids and supervised first shifts.
- Run printer/scanner/receipt tests and an outage/restore exercise; assign escalation contacts and launch support. Measure actual task competence, not attendance at a demonstration.
- Treat repeatable assisted migration, reconciliation and training as paid service value where appropriate. Do not lock customers in: offer understandable exports and a documented offboarding path.

### Gaps

- The personas and workflows above are proposed operating designs, not interview findings. Validate them with a single-store owner/pharmacist, chain buyer, storekeeper, accountant, supplier and delivery operator.
- Pack opening, loose returns, shelf-life policy and monthly-only expiry interpretation need explicit pharmacist-approved SOPs.
- Full drug-interaction decision support needs licensed, locally relevant, maintained clinical data and professional validation; no retrieved source establishes that an AI model or a generic medicine list supplies this safely.
- Supplier tax/bonus accounting, procurement eligibility, marketplace seller-of-record arrangements, delivery permissions and promotion restrictions remain jurisdiction/contract-specific.

## 3. What should be P0, P1 and P2, and what failures must be designed out?

### Takeaway

P0 is a trustworthy pharmacy operating core plus a narrow, human-approved online fulfillment pilot—not a nationwide open marketplace or a full ERP suite. Premium safety foundations should not be optional paid add-ons; paid depth should focus on chain operations, recovery of money/stock leakage and efficient customer service.

### Cited Findings

- Both local vendors advertise pharmacy-specific stock and dispensing features; Candela explicitly describes loose supplier returns, and Oscar explicitly describes tablet/strip/box selling and FEFO. This supports treating these as competitive baseline, although not proving universal customer demand. [S1](https://www.candelapharmacy.com/pharmacy-retail-pos-features/), [S4](https://oscar.pk/solutions/pharmacy)
- The DRAP recall demonstrates that batch-level stop-supply and quarantine are safety actions, not merely later analytics. [S10](https://www.dra.gov.pk/safety_info/product_recalls/recall_alerts/65-recall-alert-substandard-preva-28f-batch-8186-8181-by-aries-pharmaceuticals-pvt-ltd-peshawar/)
- PioneerRx describes richer patient queues, central-office information sharing, loyalty, refill and multi-wholesaler workflows; these are useful maturity references rather than a requirement to reproduce US-specific modules. [S5](https://www.pioneerrx.com/pharmacy-software), [S6](https://www.pioneerrx.com/pioneerrx-mobile-apps)

### Inferences

#### Recommended roadmap and scope boundaries

| Priority | Recommended scope | Release/acceptance boundary |
|---|---|---|
| **P0: non-negotiable operating truth** | Tenant/branch isolation and roles; reviewed product catalog; product-specific box/strip/unit conversion and pack-state rules; barcode POS; Rx capture and pharmacist gates; batches/actual expiry; eligible FEFO; recall/quarantine blocks; purchase/receipt with explicit paid/bonus stock; supplier/customer returns and credit tracking; basic batch counts/approvals; stock movement history; cash/credit/AP/AR and reconciled gross-margin reports; audit/export/backup/restore. | Every movement has actor, source document, unit conversion, batch/status and financial effect where applicable. No expired/recalled stock can be released. Bonus and partial returns do not corrupt quantity/cost. Tenant boundaries and restore are tested. |
| **P0: narrow online and B2B foundation** | Curated sellers/products; prescription request inbox; manual pharmacy acceptance; server-authoritative reservations; pickup or limited delivery; simple rider handoff/proof/COD reconciliation; buyer PO and supplier confirmation without promised integrations. | Do not launch online sales without prescription/availability checks, cancellation/refund and stock-release paths. Single seller per order initially. No uncontrolled cold-chain/restricted delivery. |
| **P0: minimal chain truth when used** | Branch-scoped stock, prices and reporting; explicit dispatch/in-transit/receipt transfer; central recall block. | A transfer cannot duplicate stock or erase its batch; destination shortages remain visible. Chain customers need this before migration, even if advanced chain optimization is P1. |
| **P1: defensible premium operational depth** | Head-office approval/replenishment workbench; missed-sales analysis; supplier comparison normalized for bonus/freight/shelf life; near-expiry return window worklist; missing supplier-credit follow-up; mobile blind counts; branch exceptions; richer landed-cost/period-end reconciliation or accounting integration; opt-in loyalty/refill requests; messaging; delivery/courier integration with settlement exception queues. | Prove fewer unresolved exceptions and less staff reconciliation work in pilots. Do not label anticipated savings as achieved ROI. |
| **P2: differentiation after stable data and operations** | Demand/expiry forecasting; chain redistribution suggestions; configurable med-sync service; carefully verified supplier feeds/EDI; broader B2B marketplace; multi-seller basket/settlement; route optimization; approved cold-chain telemetry; OCR-assisted data entry; constrained assistant for finding records and explaining reports. | Require sufficient data quality, supported integrations, measured benefit and pharmacist/legal review where applicable. AI suggestions remain reviewable and reversible; no autonomous clinical actions. |
| **Defer / do not build without demand** | Full payroll/HR, general manufacturing ERP, hospital EMR, US payer claims/340B/DIR infrastructure, proprietary payments, advertising network, autonomous purchasing, unrestricted patient scoring, AI diagnosis/substitution and generic workflow-builder complexity. | Prefer integration or omission. Change priority only for demonstrated customer contracts or essential local compliance. |

P0 here is a release gate, not a promise that all surfaces must ship simultaneously. Sequence the core counter pharmacy first; enable each additional channel only after it preserves the same inventory, safety and settlement invariants. If timeline is constrained, remove a channel rather than weaken its gates.

**Cross-cutting priority clarification:** P0 includes reconciled opening-data migration, role-based staff training, essential English/Urdu usability, keyboard/barcode counter operation, original-sale-linked partial-return rounding, customer credit limits and supplier-ledger evidence controls. P1 adds the owner mobile companion, richer bilingual help and repeatable multi-branch rollout tooling. Prioritize these by prevented owner loss and reduced operating effort, not by visual novelty or AI labeling.

#### Failure-mode checklist

| Failure | Recommended prevention / recovery |
|---|---|
| Cashier sells wrong strength or dosage form after generic search | Visually distinct strength/form; exact-item barcode confirmation; pharmacist review of clinically meaningful changes. |
| Conversion edited after historical sales; bonus units counted as boxes | Product-specific versioned conversion, base-unit arithmetic and preserved transaction snapshot; receiving review. |
| Loose units offered as sealed boxes | Explicit pack state/pack-opening logic; sealed-box availability separate from total units. |
| FEFO selects recalled stock or ignores delivery shelf life | Apply eligibility/status/shelf-life constraints before ordering eligible batches; hard block expiry/recall. |
| Receipt-based default expiry replaces manufacturer expiry | Require actual labelled expiry; flag implausible/missing entries and prevent silent defaults. |
| Recall read at HQ but stock remains at an outlet or with rider | Branch tasks and quantity reconciliation including reservations, transfers and deliveries; block release and require acknowledgment/action evidence. |
| Returned medicine immediately sold again | Quarantine/status workflow independent of customer refund; documented pharmacist disposition. |
| Supplier return dispatched, but credit never arrives | Separate stock dispatch and credit-note lifecycle; aging and accountable follow-up. |
| Count posting overwrites sales since count | Scoped freeze or snapshot/intervening-movement reconciliation; conflict review and recount where needed. |
| Same last strip sold online and at POS | One authoritative reservation/commit mechanism; explicit timeout; no silent overselling. |
| Offline terminals duplicate or oversell | Start with online-authoritative core and clear outage SOP. If offline selling is required, constrain saleable branch allocations, log local operations and reconcile conflicts; never claim unconditional global availability. |
| Retry posts two invoices, two payments or two receipts | Stable business-operation identity and duplicate detection; reconciliation reports and auditable reversals. |
| Transfer counted at both branches, or lost in transit | Source dispatch, in-transit balance, destination acceptance and shortage resolution as separate events. |
| COD “delivered” falsely treated as cash in drawer | Rider/aggregator receivable until actual remittance; delivery-to-settlement reconciliation. |
| Profit inflated by ignoring bonus, expiry, refunds or commissions | Documented cost allocation and cost method; separate estimated margin, write-offs and channel fees; ledger reconciliation. |
| Shared phone exposes another family member’s prescriptions | Identity/caregiver permissions, discreet messaging, minimal data access and explicit consent. |
| SaaS support sees all tenants; marketplace leaks buying costs | Least-privilege tenant scope; audited temporary support access; published availability separated from internal records. |
| OCR/AI invents a drug, dose or substitute | Draft-only extraction with source image, confidence/uncertainty and field-by-field human verification; no autonomous dispensing authorization. |

#### Pilot evidence to collect before adding modules

- Counter staff: dispensing corrections, pack-conversion errors, blocked ineligible-stock attempts, checkout completion time and unresolved partial supplies.
- Storekeeper/buyer: stock accuracy by batch, overdue return claims, bonus discrepancies, unreceived transfers and count-adjustment reasons.
- Accountant/owner: daily tender reconciliation, supplier-credit aging, stock-to-ledger difference and margin changes after cost corrections.
- Online team: stock-driven cancellation, review-to-ready time, failed delivery, reservation leakage and COD settlement aging.
- Patient service: opt-in/out behavior, repeat authorization problems and complaint resolution—not an unsupported claim of improved clinical outcomes.
- Establish baseline measurements and user-approved targets during pilots; no numerical targets or future ROI are asserted as researched facts.

#### Essential vendor-demo / user-validation script

Ask each shortlisted vendor or pilot team to demonstrate the same scenario: receive a 10+1 purchase with two batches; break a box; sell a box, strips and tablets; change future pack pricing without altering the old invoice; process a partial customer return into quarantine; reserve the last strip online; dispatch a branch transfer; recall a batch that has stock both in transit and awaiting delivery; perform a count with an intervening sale; return recalled stock and reconcile a short supplier credit; close the day with one unremitted COD order. Record what is built in, configured, manual, unavailable or separately priced.

### Gaps

- Roadmap rankings are product judgments grounded in the cited workflows, not results of Pakistan customer interviews or a quantified willingness-to-pay study.
- No exhaustive vendor pricing, plan entitlements, contract availability or implementation-cost comparison was performed, as requested.
- Infrastructure/offline requirements and the practical availability of pharmacists, supplier data, barcode coverage, payment/courier APIs and tenant migration data need discovery.
- Before production, obtain local pharmacist and legal/accounting sign-off on the rules catalog, pricing/tax treatment, controlled-item scope, prescription/refill handling, record retention, privacy and delivery SOPs. Research notes must not be represented as a compliance certification.
