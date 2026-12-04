# Build MTK Into Trusted Pharmacy Infrastructure

**Pakistan-first product and operating plan | 4 December 2026**

> **Baseline document.** Amended by the [catalog and trust plan](MTK%20Meds%20catalog%20and%20trust%20plan.md), the [design system plan](MTK%20Meds%20design%20system%20plan.md) and the [gap analysis](MTK%20Meds%20gap%20analysis%20and%20enhancements.md) (enhancements merged below; **FBR integration deferred**, see D-17). Delivery plan: [IMPLEMENTATION_ROADMAP.md](../IMPLEMENTATION_ROADMAP.md). Decisions and reconciliations are in [DECISIONS.md](../DECISIONS.md) · Terms: [GLOSSARY.md](../GLOSSARY.md) · Index: [README](../README.md)

MTK should become a **trustworthy pharmacy operating system**, not launch as a nationwide marketplace with an attached billing screen. Start with accurate counter dispensing, batch inventory, purchasing, money reconciliation and recoverable offline cash billing in one city. Make the customer marketplace, staff workspace, owner companion and platform administration connected experiences, but certify different capabilities on different devices. Preserve the proposed web addresses while replacing the eight-week full-rollout promise with an eight-week, tightly supervised pilot. Add paid operating depth before complex delivery, chains and optional AI. The premium promise should be concrete: **every sale, strip, batch, supplier credit and order has a traceable outcome**. This report recommends product and architecture choices; commercial figures are experiments, and unresolved Pakistan legal questions require qualified local validation.

## 1. Win trust through connected workflows, not feature volume

### Five surfaces should share truth, not identical screens

Retain **`mtkmeds.com` for the customer marketplace, `pos.mtkmeds.com` for pharmacy staff and `admin.mtkmeds.com` for platform operations**. The owner mobile companion can live within the staff platform with its own navigation and permissions. Add a restricted delivery experience only when delivery volume justifies it. Shared identity, catalogue definitions, inventory movements and financial rules connect these surfaces; shared infrastructure does **not** mean identical UI or identical OS capabilities.

| Surface and people | Primary experience | Important boundary |
|---|---|---|
| Customer marketplace: patient or authorized caregiver | Find serviceable verified pharmacies, request availability, upload Rx privately, approve quotes and collect orders | Sees own authorized records, not pharmacy costs or another family member’s prescriptions |
| Staff POS/inventory: cashier, pharmacist, buyer, accountant | Fast checkout, pharmacist queues, receipts, purchases, counts, returns and closing | Cashier cannot impersonate pharmacist; financial corrections remain traceable |
| Owner companion: proprietor or chain manager | Dated sales/cash/margin summaries, expiry exposure, credit aging and approval tasks | Ownership alone does not justify unrestricted clinical access; no dense desktop grid on a phone |
| Platform admin: verification, billing, implementation and support teams | Review licences, provision tenants, manage subscriptions, investigate incidents and assist recovery | Separate privileged identity, MFA, no offline administration or silent unrestricted impersonation |
| Delivery role, when justified: pharmacy dispatcher or courier | Assigned packages, minimal contact/address data, handover, delivery proof and COD | No prescribing, substitution, diagnosis or default prescription-image access |

Design for stores where several responsibilities belong to one person, without erasing the distinction between actions. A buyer can receive goods, but significant variance approval should require another authorized person where staffing permits. Pharmacist review must identify the actual reviewer rather than a generic “approved” account.

### Premium navigation should make the next action obvious

Use a consistent visual system with role-specific navigation, not one oversized menu. The proposed blueprint is:

| Workspace | Navigation and actionable screen |
|---|---|
| Counter | Sales, Holds, Returns and Shift. Keep search/cart central; strength, unit, batch/expiry, pharmacist hold, totals and payment visible. Offer configurable shortcuts: F2 search with `/` as an alternative ([R-01](../DECISIONS.md#3-cross-document-reconciliations)), `Alt+H` hold, `Alt+P` payment review; validate browser/OS/Urdu-keyboard conflicts and show a shortcut guide |
| Inventory | Stock, Purchases, Counts, Returns and Transfers. Filter by branch/status/batch; select an expiry, shortage or overdue-credit card to open its filtered worklist, assign an owner and resolve it |
| Owner mobile | Today, Exceptions, Approvals and Reports. Cards show cash variance, expiry exposure and unpaid credit with freshness/caveats; tapping opens evidence and permitted actions, not another decorative chart |
| Customer storefront | Search, Orders, Saved and Account. Show serviceable store, availability timestamp, precise product identity and full quote; make private Rx submission, pharmacist clarification and collection instructions obvious |
| Admin | Verification, Tenants, Billing, Support and Incidents. Prioritize expiring licences, failed jobs and recovery cases; every sensitive action shows tenant scope, reason and audit consequences |

Keep branch/device context and **connectivity, last sync, pending/rejected count and sync-now** persistently visible in staff workspaces; customers see connection and availability freshness without internal operational data. Use proposed minimum **44 CSS-pixel touch targets**, clear focus, scalable text and text-plus-icon warnings. Share consistent English/Urdu terminology and RTL-aware layouts while preserving exact medicine identifiers, mixed-direction codes and PKR amounts. Never hide safety information behind hover, color alone or a mobile overflow menu.

### Four benchmarks establish the baseline, not MTK’s superiority

| Sourced benchmark | Documented or advertised scope | MTK’s differentiation hypothesis |
|---|---|---|
| **Candela Pharmacy, Pakistan — vendor claims** | Generic-name search, batch/expiry capture, loose sales and supplier returns, manufacturer-grouped purchasing ([1](https://www.candelapharmacy.com/pharmacy-retail-pos-features/)) | Close the loop from purchase and pack breaking to supplier credit, with visible recovery and sync exceptions |
| **Oscar, Pakistan — vendor claims** | Tablet/strip/box selling, FEFO, expiry alerts, branch transfers, permissions and pharmacy reporting ([2](https://oscar.pk/solutions/pharmacy)) | Demonstrate conversion, return and stock-conflict correctness rather than compete on headline features |
| **PioneerRx, US — vendor claims** | Intake/pre-check, will-call handling, accounts receivable, ordering, refills and central-office workflows ([3](https://www.pioneerrx.com/pharmacy-software)) | Borrow disciplined handoffs; do not copy US payer infrastructure or imply Pakistan readiness |
| **Odoo, international ERP — product documentation** | Purchase/sales unit conversion and blind counts with movement history and adjustment controls ([4](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/product_management/configure/uom.html), [5](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/warehouses_storage/inventory_management/count_products.html)) | Package configurable inventory controls into pharmacist-reviewed defaults and simpler daily work |

These sources establish advertised or documented capabilities, **not independent reliability, compliance certification or comparative ROI**. MTK should validate its advantage through scripted demonstrations and paid pilot renewals. Premium visual design matters, but accurate imports, fast staff workflows and responsive support are harder to replace than decorative dashboards.

### Seventeen modules define a prioritized premium blueprint

**P0 means mandatory for the relevant release**, not that every module ships in week eight. P1 follows proven operations; P2 requires sufficient data, demand or integration evidence. Safety, tenant isolation, audit, basic recovery and usable exports belong in every tier.

| Module | P0 foundation | P1 operational depth / P2 expansion |
|---|---|---|
| 1. Counter workspace | Keyboard and touch controls; persistent scanner focus; exact strength/form; cash billing; parked baskets; barcode/camera/manual fallback; **look-alike/sound-alike defences** (Tall Man for curated pairs, bold untruncated strength, scan-to-verify at pick); unit-aware entry (`1b 2s 3t`); customer details optional unless credit, Rx, controlled sale or complaint | P1 configurable shortcuts, pickup queues and certified secondary tills |
| 2. Product and pack identity | Brand, ingredient/salt, strength, form, manufacturer, pack barcode; versioned box/strip/tablet conversions; permitted sale units; sealed/open pack distinction | P1 reviewed aliases, **Roman Urdu/phonetic typo-tolerant offline search** (aliases map to exact packs, never auto-select) and supplier-code matching; P2 authorized supplier feeds |
| 3. Safe batch inventory | Actual batch/expiry; eligible FEFO; expired/recalled/quarantined blocking; stock movement history; basic **30/60/90-day expiry view** | P1 shelf-life worklists and expiry-return windows; P2 redistribution suggestions |
| 4. Prescription and pharmacist workbench | Private source image, legibility/escalation, named approval, partial supply and final item verification | P1 pickup handoffs; **"Alternatives — pharmacist decides" panel** (identical ingredient, strength, form and release type only; reasoned, consented choice; hidden for scheduled/NTI items); P2 optional OCR drafts, never autonomous dispensing |
| 5. Purchasing and suppliers | PO, receipt, paid/bonus quantities, invoice, supplier credit terms, discrepancy and return tracking | P1 landed-cost allocation, normalized supplier comparison and overdue-credit recovery |
| 6. Sale-linked returns | Original batch/unit/price/discount; quantity ceiling; deterministic partial refunds; returned-medicine quarantine | P1 approval thresholds, provider refunds and supplier-claim links |
| 7. Counts and shrinkage | Blind batch counts, movement-aware posting, recount/approval, reasoned adjustments | P1 cycle-count scheduling and shrinkage investigation by product/location |
| 8. Cash, credit and ledgers | Cash shifts, tenders, customer credit limits/aging, supplier invoices/payments/credits; **static Raast QR tender marked "verify received"** and reconciled at close (no MTK custody); one-screen shift close | P1 dynamic Raast QR via an authorized provider with signed confirmation; khata statements and SMS/in-app due reminders (no medicine names); settlement clearing and period controls; distinguish gross profit, expenses and cash |
| 9. Branches and chains | Branch scope; if transfers are enabled, dispatch/in-transit/receipt and shortage handling | P1 head-office approvals and replenishment; P2 allocation optimization |
| 10. Owner intelligence | Dated basic reports and critical operating exceptions | P1 mobile alerts, approval inbox and owner morning digest; P2 demand forecasts with uncertainty and expiry constraints |
| 11. Marketplace fulfilment | At channel launch: verified outlets, service coverage, freshness, single-store cart, review, reservations and cancellation | P1 licensed-provider payments and justified delivery; P2 multi-seller orders |
| 12. Customer continuity | Minimal identity, caregiver permissions and contact preferences | P1 consent-based loyalty/refill requests after legal checks; no automatic prescription renewal |
| 13. Language and accessibility | Essential English/Urdu labels/help, readable mixed-direction identifiers, keyboard focus, contrast and text safety indicators | P1 richer bilingual training; reviewed customer instructions, not silent machine-translated dosing |
| 14. Platform and integrations | Tenant/branch roles, device enrollment/audit, backup/restore, exports and subscription lifecycle; **super-admin control plane** (tenant lifecycle, plans/entitlements, feature flags, device fleet, global configuration, platform health, two-person approvals — see §6) | P1 accounting integration, FBR fiscal adapter **deferred out of current scope (D-17)** and time-limited support access |
| 15. Adoption and service | Import dry runs, opening-balance sign-off, role training, guided hardware setup and named support; **"live in one day" path** (Excel import, shelf-scan opening stock, 15-minute first-sale tutorial, bilingual shortcut card) | P1 repeatable migration packages and branch rollout playbooks; P2 approved supplier RFQ exchange |
| 16. Complaints, safety cases and referrals *(added by catalog addendum, [R-03](../DECISIONS.md#3-cross-document-reconciliations))* | Bilingual guest/customer/staff intake, private case states, targeted batch holds, independent appeal | P1 dated jurisdiction/referral directory; P2 measured triage automation |
| 17. Controlled-drug register *(added by gap analysis, R-07)* | Schedule/control class on medicine identity; **scheduled SKUs blocked in MTK until the register ships**; then prescriber, Rx reference, named pharmacist and immutable register entry | P1 printable inspector view; paper register kept in parallel until counsel confirms electronic sufficiency (O-14) |

### Five workflows turn modules into daily value

**Counter sale and partial return.** Staff find the exact brand, strength, form and pack, attach required prescription evidence and route restricted actions to the pharmacist. Eligible FEFO proposes the batch; picking verifies the actual item. Record the sale before printing. A hypothetical box containing ten strips of ten tablets means a box plus two strips plus three tablets consumes **123 tablets**, not six unspecified “units.” Preserve conversion and price snapshots. A later one-strip return references ten originally sold tablets, cannot exceed the unreturned quantity and enters quarantine independently of refund approval.

**Receive bonus stock and recover supplier credit.** Record the PO, paid and promised bonus quantities, then receive actual batches, expiry and condition. Ten paid boxes at PKR 1,000 plus one identical free box could yield an effective acquisition cost of PKR 10,000 across eleven boxes before other charges, under an accountant-approved allocation policy. Do not treat bonus stock as revenue. Match PO, receipt and invoice; track near-expiry return approval, physical dispatch, expected credit, received credit and the unresolved balance separately.

**Count stock without hiding shrinkage.** Assign a branch/bin/batch scope and hide expected quantities. Freeze the scope briefly or reconcile intervening sales before posting; recount material differences and require an approver/reason. Preserve sealed and loose quantities. A count is an auditable movement, not permission to overwrite stock. Odoo’s documentation explicitly addresses stock changes between counting and application, illustrating why this control matters ([5](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/warehouses_storage/inventory_management/count_products.html)).

**Contain a recall across stock and orders.** A named operator checks regulator alerts, confirms product/manufacturer/batches, blocks connected stock and pending dispatches, and assigns physical quarantine tasks. Reconcile shelves, transfers, reserved orders, supplied quantities and supplier returns. Contact identifiable customers where appropriate; anonymous sales cannot always be individually traced. DRAP describes recalls reaching consumer, retail or wholesale levels, so “notification read” is not a sufficient closure condition ([20](https://www.dra.gov.pk/safety-information/product-recalls/rapid-alert-system/)).

**Close shifts and explain profit.** Reconcile cash counted against recorded cash tenders, separate electronic payments and outstanding customer credit, and assign every difference. Show net sales less cost of goods sold as gross profit, with pending landed-cost corrections labelled estimated. Expenses and write-offs explain operating results; cash collection is different again. COD remains a courier receivable until remitted. FEFO selects physical stock; it does not choose the accounting cost method.

## 2. Launch a freshness-aware marketplace before complex delivery

### Serviceability and verified availability matter more than distance

Use geospatial search to find nearby outlets, then filter by verified licence scope, opening hours, product eligibility, actual service area and stock freshness. Show distance separately from estimated readiness/delivery time. A nearby disconnected shop should not outrank a confirmed store merely because its coordinates are closer. Display **“availability updated at…”**, and change stale listings to “request confirmation” rather than guaranteed availability.

Start with **one pharmacy per cart and click-and-collect** in a dense service area. Add pharmacy-managed delivery only where a credible operating partner and legal assessment support it. The identified pharmacy remains the seller/dispensing party under clear contracts; this does not automatically remove MTK’s own responsibilities. Brand and salt search can reveal candidates, but matching ingredients does not authorize substitution across brands, strengths, release types or forms.

Replace prescription “bidding” with **pharmacist-reviewed quotes**. The customer chooses one pharmacy or expressly authorizes a small disclosed shortlist to receive the minimum necessary private prescription information. Avoid broadcasting images to every nearby store. Limit access by purpose/time, log views and provide a withdrawal route subject to applicable record-retention duties. Quote the actual proposed items, quantities, permitted changes, taxes/fees, delivery and total price. The customer explicitly accepts changes; lowest price never overrides professional review.

### Keep order, stock, payment and delivery states separate

The proposed customer path is **draft → submitted → review → accepted/reserved → picking → ready → collected/delivered → financially reconciled**. Rejected, cancelled, expired and failed-delivery paths must retain history. Prescription review, reservation, payment and delivery each have separate status: paid is not pharmacist-approved, delivered is not COD-remitted, and cancelled is not refunded.

Reserve centrally and atomically after the necessary checks; consume the reservation on fulfilment and release it on rejection, cancellation or timeout. A race-safe expiry process must not free stock already being fulfilled. Late payment after reservation expiry requires a fresh valid reservation or controlled refund/review. Partial fills or approved changes require customer confirmation, repricing and updated reservation.

COD records amount due, actual collection, collector, remittance deadline, received amount, fees and shortage. Reconcile courier batches daily. Failed delivery returns to a custody/quarantine assessment, not automatic saleable stock. Use discreet packaging, handover evidence and delivery proof; riders receive only necessary details. Controlled products and cold-chain delivery stay excluded until validated. DRAP GDP guidance treats transport conditions as product-specific and additional to applicable law ([19](https://dra.gov.pk/wp-content/uploads/2023/03/Guidelines-on-Good-Distribution-Practices-for-Pharamceutical-Products.pdf)).

### AI should reduce typing, never authorize medicine

Optional OCR can propose medicine, strength, form and quantity beside the original image, marking ambiguous or unreadable fields. Require human verification of critical fields and preserve reviewer edits, model/version and final approval. Unreadable handwriting triggers clarification, not guessing. **Confidence scores measure extraction uncertainty, not medical validity.** No diagnosis, dosing advice, clinical assurance, automatic substitution or automated dispensing belongs in the product.

Cloud AI, live orders, payment verification and delivery coordination require connectivity. AI-provider assessment must cover minimum disclosure, processing locations, retention, secondary use and contractual controls. Neither consent nor a polished demo proves clinical suitability.

## 3. Certify honest offline capability across supported devices

### PWA first, native packaging only where evidence justifies it

Deliver responsive browser software and an installable PWA baseline. Installation varies by OS/browser; macOS Safari Add to Dock depends on supported macOS versions, while iPhone/iPad use a Home Screen route ([6](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)). Publish a maintained support matrix rather than promise “all devices, 100% offline.”

| Device family | Browser/install route | Initial supported role and optional expansion |
|---|---|---|
| Supported Windows desktops/laptops | Current supported Edge/Chrome, optionally installed PWA | First certified offline counter. Add **one** signed print bridge or desktop wrapper when hardware needs justify it |
| Supported macOS desktops/laptops | Supported browser/PWA; Safari installation where supported | Owner/admin and online staff initially; offline till only after full hardware/storage/update qualification |
| Selected supported Linux desktops/laptops | Supported browser/PWA | Browser access initially; selected distributions and till kits only after demand and certification |
| Android phones/tablets | Supported browser and installed PWA | Camera stock lookup/counting, owner tasks and marketplace; tablet counter separately tested |
| iPhone/iPad | Supported browser and Home Screen app | Marketplace/owner/staff companion; foreground sync baseline and separately tested tablet capability |
| Optional mobile native | Evaluate Capacitor or another maintained route | Only for proven scanner/printer SDK, managed deployment or other material native requirements |

Counter UI should be dense, keyboard-first and fast for repeated scans, with discoverable shortcuts and accessible touch controls. Tablets need larger targets and a tested counter layout; phones need focused lookup, count, approval and owner tasks. A responsive screen alone does not certify a phone as a primary till.

A USB scanner in **keyboard-emulating mode** sends typed characters through the OS: it is not a WebUSB integration. Raw USB access has different browser restrictions ([9](https://developer.mozilla.org/en-US/docs/Web/API/WebUSB_API)). Test leading zeros, focus recovery, suffixes and rapid duplicate scans. Camera scanning needs permission and a supported decoder, with manual search/code entry always available.

Treat ordinary browser printing as dialog-based. Silent 80 mm receipts, cash-drawer pulses and specialized labels need a certified native/bridge or supported vendor integration when required. Electron, for example, documents a native silent-print option; that is not an ordinary PWA capability ([10](https://www.electronjs.org/docs/latest/api/web-contents#contentsprintoptions-callback)). Choose a Windows wrapper only after a hardware spike; do not maintain multiple wrappers unnecessarily.

Certify the **exact model, connection, firmware, driver, OS and browser/app version**. Start with one Windows configuration, one keyboard scanner and one locally available 80 mm printer; add a drawer/label kit separately. Test paper-out, cable loss, cutter, Urdu rendering and reprints. Commit the sale before printing; a printer retry must never recreate a sale or repeatedly open the drawer.

### Activation must prove offline readiness

The online setup wizard should select tenant/branch/role, enroll and name the device, download verified catalogue/prices/stock and allowed offline policies, check storage, and configure a certified hardware kit. It should guide a scan, test receipt, disconnect, close/reopen, test transaction and idempotent reconnect. Only then display **“ready for offline billing”** for the passed workflows. Explain that installation in another browser creates a separate local instance.

Background Sync has limited browser availability, so foreground, reopen and manual sync are mandatory ([7](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)). Mobile OS suspension also prevents any blanket always-running promise. Browser storage has quotas and eviction/deletion risks; persistent-storage requests are safeguards, not backups ([8](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)).

### Save locally, synchronize safely and preserve physical reality

Use a real local transaction to save the sale, line calculations, batch/unit consumption, tender and durable outbox operation together. Generate globally unique operation IDs and per-device sequences. Report local success only after the transaction completes; storage failure must stop completion visibly. Dexie/IndexedDB and Serwist remain candidates for transactional storage and cached application assets, not ready-made synchronization systems. Before week 3, run a two-week **sync-engine spike** comparing a managed engine such as PowerSync (Postgres → local SQLite) against Dexie plus a custom outbox (O-12). Whichever wins must still honour the guarantees below: server-authoritative movement ledger, idempotent operation IDs and deficit reconciliation.

Retry the **same operation identity** until a durable server acknowledgement arrives. Server idempotency returns the prior result for the same ID/payload; changed payload under that ID is an integrity exception. Maintain an append-only inventory movement ledger and derived balances, not a “latest device snapshot wins” overwrite. Pull changes using server cursors, detect missing sequences, back off transient failures and retain rejected operations in a dead-letter/review queue.

Show per-device last sync, oldest pending bill, unsynced count/value, storage warnings and exceptions. Preserve queues through logout, operator handover and updates; stage updates between sales, version migrations and retain compatibility for the permitted offline window. Never instruct support to clear caches before protecting pending transactions.

**Disconnected tills cannot guarantee shared-stock consistency.** If two tills and the website each see the last pack, none can know the others’ new decisions without communication. Default to **one active offline selling till per branch**, with conservative marketplace availability. Later use non-overlapping stock pools/allocations that also reduce online available-to-promise. Do not reclaim an allocation merely because a timer expires while its disconnected device can still spend it. A LAN hub is a later option only for demonstrated multi-till outage needs; it introduces another supported server and does not coordinate automatically with the disconnected cloud.

A physically completed offline cash sale must remain recorded if server stock conflicts. Post an otherwise valid sale once through the documented deficit/reconciliation path, flag the shortfall, pause affected marketplace availability and resolve through approved compensating movements. Never delete the bill or fabricate stock. Suspected forged or unauthorized evidence remains preserved for restricted investigation, distinct from automatic posting.

Cloud backups cover uploaded data only. Browser clearing, theft or disk destruction can permanently lose never-uploaded bills unless an **independent recovery copy already exists**. Offer controlled encrypted recovery exports preserving operation identities and test replay; CSV reports alone are not replay backups. Native wrapping does not automatically fix backup, synchronization or mobile background restrictions.

## 4. Make security and Pakistan-specific controls launch prerequisites

### A modular monolith can support premium operational discipline

Use one transactional PostgreSQL system of record with clear modules for tenancy, catalogue, inventory, purchasing, sales/returns, finance, orders, billing and audit. Durable workers process imports, reservation expiry, notifications, exports and reconciliation through an outbox, retries and dead-letter handling. Separate public surfaces where useful without introducing premature microservices.

Supabase is a candidate for managed database/authentication/private storage; PostGIS can support geographical filtering. Select a **supported, security-reviewed stable framework release**, not a frozen Next.js 15 requirement. Next.js publishes production support guidance; versions and dependencies need a kickoff review and continuing patch ownership ([11](https://nextjs.org/support-policy)).

Conceptually distinguish organizations, physical branches, human users, memberships, branch assignments and enrolled registers. Platform operators are separate privileged identities. Enforce current server authorization and database grants/RLS on applicable paths; privileged backend access still needs explicit tenant checks. Supabase documents that service-role credentials bypass RLS and must not reach clients ([12](https://supabase.com/docs/guides/database/postgres/row-level-security)). Test cross-tenant denial in APIs, attachments, exports, jobs and realtime subscriptions, not just screen navigation.

Separate clinical identity, branded product and trade pack/barcode. Preserve strength units, formulation, manufacturer, pack conversions and barcode strings. GS1 distinguishes a GTIN trade-item identifier from other identifiers; a valid barcode is not a complete verified medicine record ([15](https://www.gs1us.org/upcs-barcodes-prefixes/what-is-a-gtin)). Import only authorized source data with provenance, preview, duplicate review and pharmacist-approved mappings. Start with verified pilot coverage, **not an invented “5,000 accurate barcodes” dataset**.

Use exact decimal calculations and posted PKR paisa, preserving policy versions. A PKR 100 pack split into three proportional units leaves a one-paisa residual if each is independently rounded to PKR 33.33; define approved allocation and original-sale partial-return rules. Preserve sealed/open pack state and historical conversions. Operational ledgers plus accountant-ready exports are a credible initial scope; do not call a cashbook a full accounting system.

### Protect prescriptions, recovery and integration boundaries

Store Rx files privately with relationship-based access, minimal caching, validated uploads and short-lived access. Signed URLs are bearer capabilities after issuance, not permanently permission-checked private links ([13](https://supabase.com/docs/guides/storage/security/access-control)). Exclude Rx content from analytics, push previews and general support logs. Use separate staff/customer/admin session contexts, scoped service workers and explicit CSRF/CORS controls.

Require admin MFA, least privilege, redacted audit trails, time-limited support elevation and approved exports. Offline grants should narrowly bind user, branch, device, actions and duration. **Instant offline revocation is impossible**; explain the residual risk and require online checks for privileged actions. Do not cache every patient record on every till.

Back up the database **and object bytes, including private Rx files**, separately: Supabase database backups do not include Storage object contents ([14](https://supabase.com/docs/guides/platform/backups)). Conduct pre-production and quarterly restore drills, fencing live payments/messages during recovery. A proposed paid-production objective is cloud RPO ≤15 minutes/RTO ≤4 hours only after funded tooling and measured drills demonstrate it; disclose a weaker pilot recovery window honestly. **Cloud restore objectives do not cover never-uploaded local bills**; those require the independent recovery copy described above.

Verify provider-specific webhook signatures, amounts, merchant references and event identities before durable processing. Handle duplicates, out-of-order events and ambiguous outcomes. Safepay’s Raastwire documentation illustrates at-least-once, unordered delivery and reconciliation requirements; it does not establish MTK eligibility or every provider’s contract ([16](https://safepay.mintlify.app/guides/webhooks-delivery)).

### Local validation must resolve seven launch questions

**This is planning research, not legal advice or regulatory approval.** The province is unknown, and reviewed materials do not establish every operative amendment as of launch. Obtain qualified local counsel, pharmacist and tax-adviser sign-off.

| Launch question | Required operating decision |
|---|---|
| Outlet/professional scope | Verify each premises, licence category, issuing authority, expiry, permitted stock and qualified-person coverage. Pharmacy and medical-store scope are not interchangeable. DRAP lists different provincial rules; Punjab is an example, not a national template ([17](https://www.dra.gov.pk/about-us/legislation/rules/), [18](https://dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf)) |
| Prescription and online fulfilment | Validate remote ordering, original/electronic prescription treatment, supervision, refills, delivery and advertising. Punjab contains prescription/record conditions; an uploaded image does not establish satisfaction. Exclude controlled medicines and unvalidated cold-chain operations |
| Returns and transport | Quarantine returned medicines pending authorized disposition; never automatically resell. Validate ambient handling, failed-delivery custody and later product-specific cold-chain capability ([19](https://dra.gov.pk/wp-content/uploads/2023/03/Guidelines-on-Good-Distribution-Practices-for-Pharamceutical-Products.pdf)) |
| Privacy, retention and hosting | Approve record-category retention, confidentiality, processor contracts, AI/subprocessors, hosting and cross-border handling. MoITT labels the bill draft; a July 2026 practitioner review reports it unpassed. No later enactment was verified here, but that is not proof of no privacy obligations ([21](https://moitt.gov.pk/Legislations), [22](https://iclg.com/practice-areas/data-protection-laws-and-regulations/pakistan)) |
| Payments and custody | Use a bank/appropriately authorized provider with confirmed pharmacy and marketplace terms. Explore provider-enabled Raast. No MTK wallet, pooled customer funds or assumed escrow permission ([23](https://www.sbp.org.pk/our-operations/payments-ecosystem-and-infrastructure/emis-and-pso-psps), [24](https://www.sbp.org.pk/raast/join-raast)) |
| Tax and fiscal integration | **FBR POS/e-invoicing integration is deferred (D-17):** pilot only stores that are not FBR Tier-1, or stores that keep their existing FBR-integrated POS for fiscal invoicing; revisit before onboarding any Tier-1 store. Assess each seller and MTK: Tier-1 POS scope, notified e-invoicing, item treatment, service taxes, marketplace/COD duties and subsequent amendments. POS and digital invoicing have different scopes; neither universal applicability nor universal exemption is established ([25](https://download1.fbr.gov.pk/Docs/20201201313212651FAQs-POSIntegration.pdf), [26](https://fbr.gov.pk/faqs/173967/173969), [27](https://download1.fbr.gov.pk/Docs/202584118361586CircularNO02of2025-26SalesTax&FederalExcise.pdf)) |
| WhatsApp eligibility | Opt-in/templates alone are insufficient. The policy restricts drugs/healthcare commerce, with limited conditions and country-specific exceptions; Pakistan eligibility for MTK’s use case was not verified. Default to authenticated in-app/privacy-preserving push. Enable WhatsApp only after actual use-case/country approval, without health content or evasion ([28](https://whatsappbusiness.com/policy/)) |

## 5. Earn expansion through paid evidence and explicit gates

### Eight weeks can prove a restricted pilot, not nationwide readiness

Assume **three experienced engineers including offline/transactional expertise, one dedicated QA/release engineer, a product/implementation operator, part-time design and available pharmacist/accountant/legal advisers**. Assign implementation/support ownership before store onboarding; reserve 20–30% capacity for data cleanup, field feedback and integration risk. The following ranges are planning estimates, not guaranteed dates or costs.

| Indicative elapsed period | Scope | Exit gate and accountable ownership |
|---|---|---|
| Weeks 1–2 | Discovery in 3–5 stores in one city; legal scope; sample imports; hardware/offline/restore spikes | Product lead and pharmacist approve scope; technical lead demonstrates feasibility; implementation owner secures sponsors/data |
| Weeks 3–8 | Narrow one-till cash and static-Raast-QR POS pilot across 3–5 stores, staggered with supervised operating windows; essential batches, purchasing/returns, outbox, receipts and close | QA/technical lead prove critical tests; owner/pharmacist sign opening data and staff competence. Reduce active scope if necessary, never weaken gates |
| Weeks 9–16 | Reconciliation depth, supplier-credit recovery, migration/update hardening, recovery and repeatable support | Four consecutive weeks of agreed reliability, no critical safety/security/data-loss defects, accountant-approved reports |
| Months 4–6 | Paid SaaS cohort; billing/grace/export; owner companion; controlled branches/transfers | Product/operations demonstrate paid renewal, manageable support and reconciled branch balances |
| Months 6–9 | Limited marketplace: verified sellers, private Rx review, reservations, pickup and justified payments/delivery | Operations/pharmacist approve fulfilment; finance reconciles all payment/COD batches; legal/provider prerequisites resolved |
| Months 9–12+ | Selective chain/native/forecast/OCR enhancements and additional areas | Independent security review, restore/load evidence, retention and contribution economics justify expansion |

A two-engineer team with shared QA should plan a longer restricted pilot, roughly **12–16 weeks**, and reduce parallel surfaces. If eight weeks cannot accommodate safe operating essentials, run narrower supervised trials and delay general use. An early directory/request prototype is not a completed transactional marketplace.

### Price operational value and keep marketplace economics separate

All prices below are **proposed willingness-to-pay experiments**, not verified Pakistan market prices. Quote applicable taxes separately and validate through actual paid conversion/renewal.

| Proposed offer | Hypothetical price | Boundary |
|---|---:|---|
| Core | PKR 3,000–5,000/branch/month | One certified register, safe operating foundation, basic recovery/export and standard support |
| Professional | PKR 6,000–10,000/branch/month | Deeper reconciliation, owner workflows and explicitly approved register limits |
| Chain | PKR 15,000–30,000/month for first three branches | After chain release; additional branches experimentally PKR 4,000–7,000 |
| Assisted onboarding | PKR 5,000–25,000 once | Agreed cleanup/import/training scope; hardware, travel and extensive digitization separate |
| Optional usage | Capped, transparent AI/storage/integration bundles | No unlimited external-provider spending; AI unnecessary for core checkout |

Do not paywall expiry/recall blocks, security, audit or essential exports. Offer disclosed subscription-payment grace, preserve bills/pending queues and provide cancellation/export access; do not abruptly erase or lock an active checkout for a billing failure. **Commercial grace never extends an expired or suspended regulatory drug-sale licence or authorizes unlawful dispensing.** Block sales/fulfilment outside the lawful scope while preserving required records and exports. SaaS entitlements must not hold pharmacy records hostage.

Model **per-store contribution** as collected subscription revenue minus variable infrastructure, storage, support, amortized onboarding and permitted messaging/integration costs. Then subtract shared hosting, backups, observability, security, people, acquisition and administration to assess business viability. Obtain actual quotes and meter pilot usage; no precise hosting quote is defensible from these notes.

Marketplace revenue is not merchandise GMV. Test a completed-order fee or, only where lawful and contractually validated, a hypothetical **3–7% commission**. Keep delivery fees, subsidies, provider charges, courier/COD costs, returns and settlement exposure visible. For illustration only: PKR 75 commission plus PKR 180 delivery collected, less PKR 200 courier, PKR 45 payment and PKR 30 support/failure allowance produces **negative PKR 20** before acquisition and fixed costs. None is a researched fee. Evaluate expected contribution per **placed order**, including failures, not successful orders alone; COD requires its own cost model.

### Measure reconciled operating days, then prove the failure paths

The proposed north-star is **weekly active branch-days with completed cash/stock reconciliation**, not downloads, catalogue size or GMV. Pair it with paid retention, collected MRR, support minutes per branch, supplier-credit aging and unresolved stock exceptions. Marketplace guardrails include review time, confirmed fill rate, stock cancellations, delivery failure, refund completion and COD aging. Safety/security guardrails track identity errors, blocked ineligible-stock attempts, privacy incidents and overdue recovery exceptions.

Candidate performance targets on certified hardware are cached lookup p95 under 300 ms, local sale save p95 under one second excluding printing, and 99% of queued commands accepted or visibly exceptioned within five minutes of stable reconnection. Add **field INP ≤200 ms at p75** on every surface, CI performance budgets (initial POS JavaScript ≤200 KB gzip, proposed), virtualised long lists and search indexing in a Web Worker; prerender only marketplace browsing, never POS or state-changing pages. **These are proposed test targets, not observed facts or universal guarantees.**

| Acceptance gate | Required evidence before relevant rollout |
|---|---|
| Duplicate retry and interruption | Repeatedly resend identical sales, lose server acknowledgements, force-close and interrupt power on test hardware. Exactly one business posting per valid operation; no acknowledged local bill silently disappears |
| 24-hour offline operation | Provision, disconnect, cold-launch, sell permitted cash items, print and reconnect. Verify totals, permissions, storage behavior, queue identity and explicit exceptions |
| Stale/oversold stock | Race online reservations and till sales; reconnect a completed sale against insufficient stock. Preserve the sale and cash once, assign deficit reconciliation and reduce marketplace availability |
| Updates and handover | Update/migrate with pending bills; exercise logout/relogin and failed migration. Queue identities, amounts and access boundaries survive |
| Restore and device loss | Restore database and private object bytes; replay recovery exports idempotently. Demonstrate honestly what cannot be recovered after clearing an unbacked-up local queue |
| Tenant/security denial | Attempt cross-tenant/branch reads, writes, Rx access, exports and privileged jobs. All unauthorized paths deny; support elevation is scoped and audited |
| Units, returns and money | Mixed box/strip/tablet sales, awkward decimals, multiple partial returns, bonus costing and later price/conversion changes reproduce approved original calculations |
| Physical hardware | Real receipts/labels, Urdu where offered, paper-out, reprint, cable loss and drawer tests on every advertised kit |
| Import and training | Every row accounted for; strength/pack mappings approved; opening stock/debt reconciled. Every operator passes critical scenarios; two supervised reconciled days precede unattended use |
| Medication-identity safety | Curated look-alike pairs render in Tall Man; strength never truncated; mismatched pick scan blocks the line; scheduled SKUs cannot be sold before Module 17; alternatives never include a different strength or form |
| QR tender | Unverified QR payments appear as pending in the shift close; a sale cannot be marked verified without cashier confirmation; no MTK custody of funds |

### Fund the risks and decline premature scope

The principal risks are wrong product/pack identity, stale shared stock, unrecoverable local data, money/credit leakage, regulatory uncertainty and unaffordable support. Each needs an owner and funded control: pharmacist-approved data, constrained offline policy, independent recovery, reconciliation queues, local advice and repeatable onboarding respectively.

Do **not** build an own wallet, diagnostic AI, broad clinical recommendations, autonomous substitution, nationwide rider fleet, unvalidated cold chain, multi-seller baskets, full hospital/HR ERP or premature microservices first. Avoid sponsored medicine promotion until assessed. These add obligations and failure paths before MTK has evidence of operational trust.

Before an implementation specification, resolve **eight decisions**: launch province/city and permitted products; initial customer segment and branch count; pharmacist/licence and seller responsibilities; certified hardware plus offline stock/risk policy; authorized catalogue and migration sources; accounting/tax/retention/hosting rules; provider/payment/delivery/channel approvals; and funded team, support coverage, pricing experiments and measurable release gates.

## 6. Run MTK as a multi-tenant SaaS with a governed super-admin control plane

### One platform, many pharmacies, one control plane

MTK is a **multi-tenant SaaS**. One codebase and one PostgreSQL system of record serve every pharmacy. Tenants are isolated by tenant ID, RLS and server checks, and configured through plans, entitlements and settings rather than custom builds. `admin.mtkmeds.com` is the **control plane**. It gives the platform team full operational control over tenants, plans, devices, catalogue governance, configuration, billing and platform health. **It does not give silent access to patient or prescription data.** Super-admin power is complete but governed: it is MFA-protected, role-scoped, reasoned, audited and, for destructive or sensitive actions, approved by a second person.

### Admin roles: least privilege inside the platform team

| Platform role | Can do | Cannot do without elevation |
|---|---|---|
| **Super admin** (2–3 named people) | Everything below, plus manage admin users and roles, global configuration, plan catalogue and break-glass approval | Read Rx images or patient records without a recorded reason and time-limited elevation. Destructive actions need a second approver |
| **Verification officer** | Review licences, premises and pharmacists. Approve, reject or suspend seller verification | Change billing or global configuration |
| **Tenant success / support** | Provision tenants, run onboarding imports, view tenant settings and health, and request support elevation | Change stock, money or clinical records directly. Every fix goes through the tenant's own approval or an audited correction |
| **Billing / finance** | Plans, invoices, payments received, grace, dunning, credits, refunds of subscription fees | Touch pharmacy sales or ledgers |
| **Catalogue steward** | Shared catalogue, rights ledger, image moderation, alias and look-alike lists | Publish without independent review for safety-critical edits |
| **Safety officer** | Recall broadcasts, platform-wide holds, complaint and safety case oversight | Release a hold without qualified review |
| **Read-only auditor** | View audit logs, metrics and reports | Change anything |

### Control-plane capabilities

| Area | Super-admin controls (P0 unless marked) |
|---|---|
| **Tenant lifecycle** | Create → onboarding → trial/pilot → active → grace → restricted → suspended → offboarding → archived/deleted. Every transition is reasoned and audited. Suspension never deletes records and always allows lawful export (D-14) |
| **Organisation structure** | Tenants, branches, registers and device limits per plan. Move or merge branches through an audited operation (P1) |
| **Users and access** | Invite or deactivate tenant owners, reset MFA, unlock accounts, view role assignments across tenants. Tenant owners manage their own staff. Force sign-out of a compromised account |
| **Plans and entitlements** | Plan catalogue (Core, Professional, Chain), per-tenant entitlements, add-ons, register limits and trial length. Entitlements gate *features*, never safety blocks, audit or exports |
| **Feature flags and rollout** | Global, per-plan, per-tenant and per-branch flags. Staged rollout (internal → pilot → percentage → all) with an instant kill switch. No safety control may sit behind a flag that can be switched off |
| **Subscriptions and billing** | Plans, prices, cycles, trials, grace, overrides, manual payments, invoices, automatic expiry with notifications and auto-off of new sales — see *Subscription control* below. Revenue reports (MRR, churn, collections, revenue at risk) |
| **Device fleet** | Every enrolled till, with version, last sync, pending queue count and age, storage warnings and offline-readiness status. Actions: request a sync, revoke a device, block an outdated version. **Never** remote-wipe a device with unsynced bills |
| **Global configuration** | Units and conversions, tax and fee settings, look-alike/Tall Man list, schedule classes, safety-data staleness window, notification templates (English/Urdu), support hours |
| **Catalogue governance** | Shared catalogue versions, rights ledger, review queues, image moderation, withdrawals pushed to all tenants |
| **Safety broadcasts** | Push a recall or hold to affected tenants and branches, track each branch's acknowledgement and physical reconciliation |
| **Support elevation** | Tenant-approved or break-glass, time-limited, scoped to specific screens, visibly bannered, fully logged, and shown to the tenant owner afterwards. No silent impersonation |
| **Platform health** | Job queues, dead-letter queue, sync lag by tenant, webhook failures, error rates, INP and other performance metrics, backup and restore-drill status, incidents |
| **Audit and compliance** | Immutable admin audit log (who, what, tenant, reason, before/after). Export for investigations. Exports and deletions run as approved jobs |
| **Announcements** | In-app notices to all tenants or selected ones (maintenance, new features, policy changes) (P1) |
| **Data export and offboarding** | A full tenant export (sales, stock, ledgers, customers, audit) in documented formats, then deletion according to the retention policy |

### Subscription control: set by super admin, enforced automatically (D-20)

**Super admin sets everything; the system enforces it on a schedule.** Billing staff run day-to-day changes. Super admin approval is needed where marked ✱.

| Control | What super admin / billing can set |
|---|---|
| **Plan catalogue** ✱ | Plan name, price (PKR, tax shown separately), billing cycle (monthly / quarterly / yearly), trial days, grace days, limits (branches, registers, users, storage), feature entitlements. Plans are **versioned**: existing subscribers keep their price until migrated with at least 30 days' notice (proposed) |
| **Per-tenant subscription** | Plan, start date, **end date**, auto-renew on/off, billing contact, invoice language (English/Urdu) |
| **Overrides** | Custom price or discount ✱, extra registers or branches, extend end date, complimentary period ✱, pause (e.g. store renovation), change plan (upgrade now, downgrade at period end) |
| **Payments** | Record manual payments (bank transfer, Raast reference, cash) with proof. Later, automatic renewal through an authorized provider with signed webhooks. Issue invoices, credit notes and receipts |
| **Manual state changes** ✱ | Suspend (e.g. fraud, licence revoked), reactivate, cancel. Each needs a reason and is audited; super-admin actions need a second approver |
| **Notification settings** | Reminder schedule, channels and bilingual templates (see below) |

**Subscription states and automatic transitions**

```mermaid
stateDiagram-v2
    [*] --> Trial: tenant created
    Trial --> Active: payment recorded
    Trial --> Grace: trial ends unpaid
    Active --> Expiring: end date within 14 days
    Expiring --> Active: renewed
    Expiring --> Grace: end date passed unpaid
    Grace --> Active: payment recorded
    Grace --> Restricted: grace days used up (auto-off)
    Restricted --> Active: payment recorded (instant)
    Restricted --> Cancelled: 60 days restricted or owner cancels
    Active --> Suspended: super admin, with reason
    Suspended --> Active: super admin reactivates
    Cancelled --> Archived: export offered, retention policy applied
    Archived --> [*]
```

| State | What the pharmacy can do | What is switched off |
|---|---|---|
| **Trial / Active** | Everything in the plan | Nothing |
| **Expiring** (≤14 days left) | Everything; renewal banner for owner | Nothing |
| **Grace** (default 7 days, set per plan) | Everything; persistent banner for owner and staff, "Pay now" | Nothing, but plan upgrades and new branches or registers are blocked |
| **Restricted ("auto-off")** | Finish a sale already in progress; **upload every bill already made**, including offline queues; view reports and history; **export all data**; receive recall and safety alerts; pay and reactivate instantly | **New sales**, new purchases, new users and devices, marketplace listings (hidden automatically) |
| **Suspended** (manual) | Same as Restricted unless the reason requires more (e.g. a security incident) | Same as Restricted |
| **Cancelled → Archived** | Download the full export during the notice period | Sign-in to operational screens; data deleted per the retention policy |

**Automatic enforcement**
- A daily job at 00:05 PKT (plus an on-payment trigger) evaluates every subscription. The job is idempotent: running it twice changes nothing and never sends a duplicate notice.
- Each enrolled till holds a **signed entitlement token** that expires at end date + grace. An offline till therefore switches to Restricted on schedule without a connection. It can never refuse to save a sale already started, or to sync bills it has already made.
- Payment recorded → state becomes Active immediately, the token refreshes on the next sync, and the owner gets a confirmation.
- **Subscription status is separate from regulatory licence status.** Paying never unblocks sales outside a valid drug-sale licence, and an expired licence blocks sales whatever the subscription says (D-14).

**Notifications (bilingual, no medicine or patient data)**

| When | To | Channels | Message (summary) |
|---|---|---|---|
| T−14, T−7, T−3, T−1 days | Owner + billing contact | In-app banner, email, SMS, push | "Your MTK plan ends on [date]. Renew to avoid interruption." |
| End date (day 0) | Owner + billing contact | All + banner on every till | "Plan ended. You are in a [n]-day grace period." |
| Each grace day | Owner; staff see a banner only | In-app, SMS on the last 2 days | "[n] days left before new sales stop." |
| Restriction starts | Owner + billing contact | All | "New sales are paused. Your data is safe. Pay to reactivate instantly." |
| Payment received | Owner + billing contact | In-app, email, SMS | Receipt and new end date |
| Restricted 30 and 55 days | Owner | Email, SMS | Cancellation and archive warning, with export link |
| Daily digest | Billing team, super admin | Admin inbox, email | Expiring this week, in grace, newly restricted, failed payments, revenue at risk |

Super admin edits the templates (English/Urdu), schedule and channels. Every message sent is logged per tenant, and deduplicated per tenant and stage. Owners can add a second billing contact. SMS and WhatsApp use approved providers only (WhatsApp still needs the policy check in §4).

### Guardrails that make "full control" safe

1. **Two people for irreversible actions.** Tenant deletion, bulk data export, plan price changes, custom discounts, complimentary periods, manual suspension, global configuration, recall broadcast and break-glass access need a second approver.
2. **A reason for every sensitive action.** It is shown in the audit log and, where the action touches tenant data, to the tenant owner.
3. **A separate admin identity.** Admins use their own accounts with phishing-resistant MFA, short sessions and a separate session context. Admin actions are never available offline.
4. **Tenant data stays the tenant's.** Admins operate the platform. They do not edit a pharmacy's sales, stock or money directly. Corrections are compensating entries approved inside the tenant.
5. **The admin panel is tenant-isolated too.** Every admin query states its tenant scope, and cross-tenant views show aggregates by default.

### Master flow: from sign-up to offboarding

```mermaid
flowchart TD
    A[Pharmacy signs up or sales lead created] --> B[Verification officer checks licence, premises, pharmacist]
    B -->|rejected| B1[Reasoned rejection, appeal route]
    B -->|approved| C[Super admin / support provisions tenant: plan, branches, registers, flags]
    C --> D[Onboarding: import dry run, opening stock and balances signed, staff invited]
    D --> E[Device enrolment and offline-readiness test on certified kit]
    E --> F[Supervised go-live: two reconciled days]
    F --> G[Daily operations: sales, purchasing, counts, shift close]
    G --> H[Sync to cloud: outbox, idempotent posting, exceptions queue]
    H --> I[Owner reports and approvals]
    H --> J[Admin health monitoring: sync lag, DLQ, devices, incidents]
    J -->|issue| K[Support elevation: scoped, time-limited, logged]
    G --> L[Monthly billing: invoice, payment, dunning]
    L -->|unpaid| M[Grace, then restricted: records, exports and lawful continuity preserved]
    M -->|paid| G
    M -->|cancelled| N[Offboarding: full export, retention, deletion]
    O[Recall or safety alert] --> P[Safety officer broadcasts hold] --> G
    G -.->|later phase| Q[Marketplace: verified offers, Rx quotes, pickup]
```

Each arrow is an audited state change. The flow is the same for every tenant; plans and flags change what is available, never how safety, audit or data ownership work.

## Conclusion

MTK’s strongest strategic asset would be a reliable operational record that pharmacies willingly maintain every day. That record can make marketplace availability more credible and premium owner services more useful, but only if exceptions remain visible rather than hidden behind reassuring dashboards.

Expansion should therefore be earned twice: first through reconciled pharmacy operations, then through safe fulfilment and sustainable commercial contribution. The implementation specification should encode those promises and their limits before choosing wrappers, AI models or a nationwide launch date.

## Sources

Sources below were supplied in the completed research notes dated 4 December 2026; no additional research was performed for this synthesis. Vendor pages support claims of advertised capability only. Legal materials require current consolidated-text and local validation.

| Ref. | Direct source |
|---|---|
| 1 | [Candela Pharmacy — pharmacy POS features](https://www.candelapharmacy.com/pharmacy-retail-pos-features/) |
| 2 | [Oscar — pharmacy solution](https://oscar.pk/solutions/pharmacy) |
| 3 | [PioneerRx — pharmacy software](https://www.pioneerrx.com/pharmacy-software) |
| 4 | [Odoo — units of measure](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/product_management/configure/uom.html) |
| 5 | [Odoo — inventory adjustments](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/warehouses_storage/inventory_management/count_products.html) |
| 6 | [MDN — installing web apps](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing) |
| 7 | [MDN — Background Synchronization API](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API) |
| 8 | [MDN — storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) |
| 9 | [MDN — WebUSB API](https://developer.mozilla.org/en-US/docs/Web/API/WebUSB_API) |
| 10 | [Electron — native print API](https://www.electronjs.org/docs/latest/api/web-contents#contentsprintoptions-callback) |
| 11 | [Next.js — support policy](https://nextjs.org/support-policy) |
| 12 | [Supabase — row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) |
| 13 | [Supabase — Storage access control](https://supabase.com/docs/guides/storage/security/access-control) |
| 14 | [Supabase — database backups](https://supabase.com/docs/guides/platform/backups) |
| 15 | [GS1 US — GTIN identity](https://www.gs1us.org/upcs-barcodes-prefixes/what-is-a-gtin) |
| 16 | [Safepay Raastwire — webhook delivery](https://safepay.mintlify.app/guides/webhooks-delivery) |
| 17 | [DRAP — federal/provincial rules directory](https://www.dra.gov.pk/about-us/legislation/rules/) |
| 18 | [Punjab Drug Sale Rules — DRAP-hosted copy](https://dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf) |
| 19 | [DRAP — Good Distribution Practices guidance](https://dra.gov.pk/wp-content/uploads/2023/03/Guidelines-on-Good-Distribution-Practices-for-Pharamceutical-Products.pdf) |
| 20 | [DRAP — recalls and rapid alerts](https://www.dra.gov.pk/safety-information/product-recalls/rapid-alert-system/) |
| 21 | [MoITT — legislation listing](https://moitt.gov.pk/Legislations) |
| 22 | [ICLG — Pakistan data protection, 2026](https://iclg.com/practice-areas/data-protection-laws-and-regulations/pakistan) |
| 23 | [SBP — EMIs and PSO/PSPs](https://www.sbp.org.pk/our-operations/payments-ecosystem-and-infrastructure/emis-and-pso-psps) |
| 24 | [SBP — joining Raast](https://www.sbp.org.pk/raast/join-raast) |
| 25 | [FBR — POS integration FAQ](https://download1.fbr.gov.pk/Docs/20201201313212651FAQs-POSIntegration.pdf) |
| 26 | [FBR — digital-invoicing FAQ](https://fbr.gov.pk/faqs/173967/173969) |
| 27 | [FBR — Circular 02 of 2025–26, sales tax/federal excise](https://download1.fbr.gov.pk/Docs/202584118361586CircularNO02of2025-26SalesTax&FederalExcise.pdf) |
| 28 | [WhatsApp — Business Messaging Policy](https://whatsappbusiness.com/policy/) |
