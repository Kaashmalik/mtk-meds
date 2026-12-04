# MTK Meds: SaaS architecture, security, monetization and delivery strategy

Research date: **December 4, 2026**. Scope: Pakistan-first offline POS/ERP, nearest-pharmacy marketplace and platform administration; planning only, not an implementation specification or a comprehensive feature catalog.

Evidence convention: **Cited Findings** contain externally supported facts. **Inferences** contain MTK-specific recommendations, proposed acceptance criteria and explicitly hypothetical estimates—not verified market facts or vendor guarantees. Unresolved legal, commercial and implementation assumptions are collected under **Gaps**. Nine distinct primary-source links are used below.

## 1. What architecture and security boundaries should MTK establish?

### Takeaway

Start with a **modular monolith and one transactional Postgres system of record**, with independently deployable web surfaces and a background worker where needed. Organization/branch isolation, private prescription handling, constrained offline operation and demonstrated recovery matter more than premature microservices or an ambitious launch feature count.

### Cited Findings

- The official Next.js support policy currently lists **16.x as Active LTS and 15.x as Maintenance LTS**, with an explicit extension of Next.js 15 security releases through **January 31, 2027**. It recommends production applications use an Active or Maintenance LTS release and discourages production canary builds. This is a support-policy observation, not a claim about the latest available patch. — [Next.js support policy](https://nextjs.org/support-policy)
- Next.js recommends centralized authorization in a data-access layer, close to the data source. Layout/UI checks are insufficient, and Server Actions and Route Handlers need authorization like public-facing API endpoints. — [Next.js authentication and authorization guide](https://nextjs.org/docs/app/guides/authentication)
- Supabase combines database grants with RLS; exposed tables need deliberate grants and policies. Service-role/secret access can bypass RLS and must remain server-side. User-editable metadata is unsuitable for authorization, JWT membership information can remain stale until refresh, and views/security-definer functions require particular care. — [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- Supabase Storage uses policies on `storage.objects` for object operations. Public-bucket URL downloads bypass those policy checks; signed URLs authorize access at creation and subsequently act as bearer capabilities. — [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- Supabase database backups **do not include Storage object contents**, only their database metadata. Its backup guide describes daily backups on paid plans, optional PITR, restore downtime and restore-to-new-project options. — [Supabase database backups](https://supabase.com/docs/guides/platform/backups)
- OWASP recommends least privilege, deny-by-default authorization, permissions checks on every request, server-side enforcement, appropriate logging and authorization tests; authenticating a user is not sufficient authorization. — [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)

### Inferences

#### Architecture decision and stack treatment

- Use bounded modules for identity/tenancy, catalog/imports, inventory, purchasing, sales/returns, financial postings, marketplace orders, fulfillment, billing, notifications and audit. Keep module APIs and ownership clear even when sharing one repository and database. A module boundary is not a network boundary.
- Prefer one database transaction for invoice, stock movement, financial posting and outbox insertion. A separately deployed worker can run the same domain modules; it does not require a microservice estate, Kafka, Kubernetes or per-domain databases.
- Separate a module into a service only when measured workloads, independently owned teams, regulatory isolation or materially different scaling/failure requirements justify the operational cost. Likely later candidates: expensive imports/media processing or high-volume notifications—not inventory and invoices first.
- The proposed **Next.js 15 + TypeScript + Tailwind + shadcn/ui** is a starting proposal, not a mandatory frozen baseline. For a new December 2026 project, select a supported stable Next.js major after checking official support, security advisories and library compatibility; a new project on 15 would immediately need an upgrade plan. Record exact versions and review dates in an architecture decision record.
- Treat **Dexie/IndexedDB** as the local transaction queue and selected read model; **Serwist** as an app-shell/cache/service-worker candidate. Neither is by itself a complete synchronization, authorization or backup system. Confirm maintenance, licenses, framework compatibility and browser behavior in a timeboxed spike; no exact versions are asserted here.
- **Supabase Auth, Postgres, Storage and Realtime** can reduce infrastructure work, while MTK owns authorization policy, schema, consistency, recovery and operational readiness. Evaluate **PostGIS** for indexed distance/radius queries; do not equate geographic nearest with quickest delivery.
- Use Realtime for “something changed” UX and refresh hints, not as an exactly-once synchronization log or a financial authority. Durable cursors and replayable server changes must work after missed connections.
- Add **Gemini** behind a server-side adapter only after the deterministic workflows work. Possible later uses: draft import mappings or OCR suggestions. No autonomous substitution, dosage/prescribing, inventory mutation or unreviewed Rx approval. Minimize/redact health data, assess provider terms and prompt-injection exposure, and make AI optional.
- Use the official **WhatsApp Business Platform** or an approved provider adapter, not personal-account browser automation. Consent, template governance, delivery events, spending caps and a non-WhatsApp fallback belong in the design. AI and WhatsApp must not be on the POS checkout critical path.

#### Organization, branch and permission model

Proposed conceptual entities:

| Entity | Responsibility |
|---|---|
| Organization | Tenant/business owner, subscription contract, policy and export boundary |
| Branch | Physical pharmacy, location/hours, stock, tax/receipt settings and fulfillment eligibility |
| User | Human identity, potentially a member of more than one organization |
| Membership | User-to-organization relationship, role, status and lifecycle |
| Branch assignment | Explicit allowed branches and branch-specific capabilities |
| Device/register | Enrolled installation, branch, offline entitlement and revocation lifecycle |
| Customer/order participant | Marketplace access to own orders, not pharmacy-staff access |
| Platform operator | Separate privileged identity and permissions; not an ordinary tenant owner |

- Put `organization_id` on tenant-owned business records and `branch_id` where branch-scoped; use tenant-aware foreign keys/constraints to prevent cross-tenant parent-child associations. Validate that the branch belongs to the organization rather than accepting both client fields independently.
- Use roles such as owner, manager, pharmacist, cashier and accountant as permission bundles, then apply organization membership, branch assignment, record relationship and action conditions. “Authenticated” and “tenant admin” must not mean access to every branch, every Rx or platform administration.
- Enforce current membership/branch permissions in the server data-access/domain layer **and** database RLS/grants where the access path allows. A service-role server path still needs explicit tenant authorization because its database access may bypass RLS.
- Restrict direct browser writes to safe, intentionally exposed operations. Post invoices, reservations and financial movements through constrained transactional commands. Review database functions for privilege escalation and fixed search paths.
- Avoid relying on old JWT role claims for high-risk actions or membership revocation. Query current permissions for online privileged operations; define session refresh/revocation behavior.
- Test allowed and denied read/write paths across tenants, branches, users, private objects, APIs, exports, Realtime subscriptions, background jobs and privileged functions. Test guessed identifiers and attempts to change an existing row's tenant.
- Global catalog data can be shared under curation rules, but tenant buy prices, suppliers, margin, customer credit and clinical attachments remain private. Publish a deliberately limited marketplace availability projection rather than exposing inventory or invoice tables.

#### Subdomain routing and session separation

- Proposed surfaces: `www.<domain>` for marketing; `app.<domain>` for pharmacy POS/ERP; `market.<domain>` for consumers; `admin.<domain>` for platform operators. A tenant vanity subdomain can be introduced later, but is a routing hint—not proof of tenant membership.
- Keep one application initially if operationally simpler, or separate deployables sharing packages when isolation warrants it. A modular monolith does not require one public origin.
- Resolve allowed hosts through a server-owned mapping, reject unknown hosts and account for trusted proxy configuration. Never infer authorization from a caller-supplied Host header, slug or organization selector alone.
- Prefer host-scoped secure session cookies, separate consumer/staff/admin session contexts, explicit CORS/CSRF controls and allowlisted redirects. Subdomains may be same-site, so SameSite cookies alone are not a complete CSRF defense.
- Isolate admin deployment/secrets if feasible; require MFA, no offline access and step-up/approval for sensitive operations. Support access should be time-bound, reason/ticket-bound, tenant-scoped, visible and audited. Avoid a broad silent “login as any owner” facility.
- Scope the POS service worker only to its origin/path. Do not let a marketing/marketplace worker intercept POS or admin requests.

#### Offline authentication and limited entitlements

- First login and device enrollment require online authentication and owner-authorized branch assignment. Issue a server-signed, short-lived **offline entitlement** bound to organization, branch, user, device/register, allowed actions, limits, policy version and expiry; an initial **12–24-hour window is a product/security hypothesis**, not a recommendation from Supabase.
- Offline unlock identifies a previously authorized local operator; it is **not** a fresh server-authenticated session. A local PIN alone is not proof of current employment or permission. Do not store passwords or service-role secrets locally or fake-refresh an expired cloud JWT.
- Permit only an explicitly narrow workflow, initially existing-catalog cash sales, receipt reprints and necessary local reads. Require online checks for staff/role changes, bulk exports, prescription approval, controlled/high-risk items, supplier banking, refunds above a small limit and large stock corrections. Determine lawful item-level restrictions before the pilot.
- Cash-sales continuity after entitlement expiry needs a documented manual emergency process, not an unlimited offline bypass. Subscription payment failure should follow a disclosed grace/export policy; do not abruptly erase records or disable an active medicine checkout.
- Offline revocation cannot be immediate while disconnected. Signed entitlements limit the window on an honest client, but a hostile browser/device can manipulate its environment, time and local storage. State this limitation explicitly; use managed shop devices, short expiry and online revalidation rather than claim tamper-proof browser authorization.
- Separate local records by organization/branch/operator, minimize personal information, auto-lock on inactivity, and require online reauthorization before switching tenant. Do not clear a queue containing unsent sales on ordinary logout. Provide an authorized recovery/handover flow; local purge must be deliberate.
- Treat browser storage as an operational risk: quota/eviction, profile deletion, device loss, private browsing, OS failure and service-worker upgrades require tests. An unacknowledged local sale is not backed up merely because cloud PITR is enabled. Receipt identifiers and documented manual recovery are essential.
- Distinguish **cached-data protection** from **device-wipe recovery**: access controls, auto-lock and encryption where appropriately designed can reduce disclosure risk, but they do not recreate a destroyed IndexedDB database or lost encryption key. Recovery of unsynced bills after a wipe requires an independently durable copy made before the wipe, such as an approved encrypted export or a validated branch-local backup process. Without one, explicitly disclose potential loss since last server acknowledgment; do not promise guaranteed offline recovery. Cloud-acknowledged records can be recovered through the server/recovery process, subject to its measured RPO.
- Default the eight-week pilot to **one offline selling register per branch**. Multiple independent offline registers and an online marketplace cannot guarantee global stock availability without coordination. Later evaluate per-register stock allocations or a branch-local coordinator, or accept explicitly controlled oversell risk with safety buffers and exceptions.

#### Private Rx, security operations and recovery

- Keep prescription images and clinical attachments in private buckets, separated from public product images. Authorize access through customer/order/pharmacy relationships and assigned pharmacist permissions, not only object-name prefixes or upload ownership.
- Generate short-lived signed links after authorization; avoid logging URLs or sending them in analytics. Once issued, treat a signed URL as shareable until expiry. For especially sensitive access, assess authenticated proxy delivery instead.
- Add file size/type/content validation, random object names, malware/quarantine handling, and retention/deletion rules. Strip unnecessary metadata; do not place Rx files in public caches, service-worker caches, client telemetry, shared email or AI prompts by default.
- Minimize location history and order-health linkability. Couriers normally need contact/address and delivery instructions, not the prescription or full medical history. Platform support should not receive clinical access by default.
- Require MFA for platform administrators and pharmacy owners/high-risk roles; rate-limit authentication and sensitive APIs; protect secrets; patch dependencies; use TLS and security headers/CSP; review uploads, SQL access, CSRF, XSS, account recovery and business-logic abuse. Maintain separate production/staging credentials and use synthetic/redacted test data.
- Maintain a domain audit trail with actor, effective role, tenant/branch/device, server timestamp, local observed timestamp, action, record/reference, reason/approval and correlation/idempotency IDs. Log access to Rx, exports, role changes, pricing overrides, returns, stock adjustments and support elevation.
- Audit storage should be append-only to ordinary application roles, with restricted administration and externally retained checkpoints/exports if stronger tamper evidence is needed. A row labelled “immutable” in the same database is not protection against a privileged compromise.
- Back up the **database plus Storage object bytes**, configuration/migrations, relevant secrets recovery material and integration state using encrypted, access-separated copies. Define retention and cross-provider/off-site recovery requirements; verify regional/legal requirements before selecting locations.
- Proposed paid-production objectives: **cloud RPO ≤15 minutes and RTO ≤4 hours**, conditional on chosen backup tier and measured restores; daily-only backups cannot meet that RPO. State local unsynced data exposure separately.
- Run a restore drill before production onboarding and at least quarterly thereafter; sample Rx object recovery, tenant access policies, inventory balances, journal totals and job/webhook states. Measure actual RPO/RTO, not just whether a backup job ran.
- Fence payment/WhatsApp side effects during restore testing. After point-in-time restoration, reconcile provider transactions before resuming workers; lost deduplication rows can otherwise cause replayed external effects. Include incident response, breach escalation, customer communications, service degradation and key rotation in runbooks.

### Gaps

- Legal review must establish applicable Pakistan/federal/provincial pharmacy licensing, prescription dispensing, restricted-drug, tax/invoicing, privacy, retention, cross-border hosting and delivery requirements. This research does not establish compliance or assume one universal rule for all pharmacies.
- The actual hosting region, data processing agreements, current infrastructure quotas, browser/hardware fleet and shop connectivity patterns remain unverified.
- Exact Dexie, Serwist, Tailwind, shadcn/ui, Supabase client and Gemini versions/compatibility were not audited. Recheck official documentation and security advisories at kickoff; do not copy current generic Next.js examples into an older pinned major without checking version-specific APIs.

## 2. How should MTK preserve stock, money, catalog and order correctness?

### Takeaway

Use append-only stock and financial postings, transactional reservations, durable offline commands and explicit state machines. A nearest-pharmacy listing is a freshness-qualified discovery result—not a guarantee that a disconnected shop still has that pack or can deliver it.

### Cited Findings

- GS1 distinguishes a **GTIN**, which identifies a trade item across trading partners, from an internal **SKU** and from a serialized identifier for an individual physical unit. It describes 8-, 12-, 13- and 14-digit GTIN structures and separate identifiers for distinct product variations. A scanned barcode is a data carrier, not by itself a complete verified medicine record. — [GS1 US: What is a GTIN?](https://www.gs1us.org/upcs-barcodes-prefixes/what-is-a-gtin)
- Safepay's **Raastwire** delivery documentation specifies timestamp/raw-body HMAC verification, durable storage before acknowledgment, an event identifier for idempotency, at-least-once delivery and no guaranteed event ordering. Its contract is product-specific; it must not be generalized to every Safepay API or another provider. — [Safepay Raastwire webhook delivery](https://safepay.mintlify.app/guides/webhooks-delivery)
- The same Raastwire guide describes reconciliation through Payments, Refunds or Settlement APIs when deliveries are exhausted, and distinguishes payment, refund and settlement events. — [Safepay Raastwire webhook delivery](https://safepay.mintlify.app/guides/webhooks-delivery)

### Inferences

#### Command synchronization, transactions and background work

- Persist each offline sale locally with a stable command UUID, organization/branch/device IDs, per-device sequence, schema version and immutable commercial snapshot before reporting local success. Include stock movements and line/tax/discount data sufficient for reproducible reconciliation.
- The server validates entitlement context, current permissions/policy and command content; a unique tenant/device/command key prevents duplicate posting. Retry the **same command**, not a newly generated sale. Acknowledgment means the authoritative transaction committed.
- Make command states visible: pending, syncing, accepted, accepted-with-reconciliation and quarantined-needs-review. A proposed transaction that has not occurred can be rejected; a **physically completed offline sale cannot be erased or treated as unperformed just because stock or permissions changed**. Retry transport failures with bounded exponential backoff; retain validation exceptions with their original receipt and a named review owner rather than silently discarding them.
- For an otherwise valid completed sale, replay the same immutable receipt and cash/receivable amount exactly once even when current server stock is insufficient. Use an explicit deficit/variance mechanism or controlled reconciliation posting, not invented purchase receipts, forced quantity edits or deletion of the sale. Keep the branch/item in an exception state, reduce/pause marketplace availability and investigate missing receipts, competing sales, incorrect opening stock or theft. Owner/accountant-approved compensating entries resolve the stock discrepancy without rewriting the sale.
- If authenticity, tenant identity or monetary integrity is invalid, preserve the entire submitted evidence in restricted quarantine for authorized investigation instead of automatically posting financial/stock claims. Distinguish a retained claim of a physical sale from an authorized accounting posting; reconcile against till cash and receipt evidence. Queue acknowledgment must clearly distinguish durable receipt of evidence from final posting.
- Use a cursor-based pull protocol with stable ordering, deletions/tombstones and schema compatibility rules. App updates and local migrations must preserve unsent queues and support at least the agreed previous client version. Do not force an update in the middle of checkout.
- Require atomic server transactions for a sale's invoice, inventory ledger, payment entry, financial posting and outbox row. Retry after a crash must not create another invoice or another stock decrement.
- Use a durable jobs table/queue and **transactional outbox** for notifications, imports, scheduled expiry checks, reservation expiry, exports and payment reconciliation. Workers need leases/visibility timeout, attempt counts, deduplication keys, dead-letter/manual retry, timeouts and monitoring. Do not rely on an unawaited task after an HTTP response.
- Outbox delivery is at least once. External calls need provider idempotency keys where supported and a local side-effect register. If a provider lacks idempotency, use lookup/reconciliation and explicit ambiguous-result handling; never claim universal exactly-once delivery.
- Webhook inbox pattern: verify product-specific signature over required raw bytes, validate freshness where provided, durably deduplicate by provider/account/event ID, acknowledge promptly, then process asynchronously. Restrict stored payload access and retention.
- Guard state transitions against duplicate, delayed and out-of-order events. Match currency, amount, merchant/account and internal payment reference. A browser “success” return does not authorize fulfillment or activate a SaaS subscription.
- Compare provider balances, transaction exports and settlement reports with internal postings on a schedule; alert on missing webhooks and unresolved discrepancies. Provider contracts and onboarding decide whether split settlement or recurring billing is available.

#### Inventory ledger, lots and stock authority

- Model immutable movements for opening stock, purchase receipt, sale, return, transfer-out/in, damage, expiry, recall/quarantine and approved adjustment. Key them by tenant, branch, product pack/base unit and batch/lot where relevant, with source document and actor.
- Keep balances as transactionally maintained/rebuildable projections for speed; never let an edit form overwrite `quantity_on_hand` without a referenced movement. Use reversal/compensating entries rather than editing posted history.
- Distinguish physical on-hand, sellable, reserved, quarantined/expired and in-transit quantities. Proposed rule: `available_to_promise = sellable_on_hand − active_reservations − offline/safety_buffer`, with explicit handling of register allocations.
- Enforce reservation checks and updates atomically under database locking/conditional writes. Test two customers reserving the last unit and an in-store sale competing with a reservation.
- Track lot expiry and purchase cost; use a chosen, accountant-reviewed costing method consistently. Separate FEFO picking policy from financial cost valuation. A transfer is a linked two-sided workflow with in-transit stock and discrepancy handling, not independent arbitrary adjustments.
- Allow no silent negative stock. If offline operations can oversell an old balance, flag and reconcile the exception with a policy/approval trail; a global no-oversell guarantee is incompatible with unrestricted disconnected counters.

#### Money, accounting, tax and pack rounding

- Store posted PKR money as integer minor units—**paisa**—with explicit currency. Use exact decimal/rational arithmetic for intermediate unit-cost, discount and tax calculations; avoid binary floating-point accounting.
- Keep quantity and money scales separate. A pack may have 10 tablets while stock is counted in tablets; use explicit pack/strip/unit conversion factors and permitted sale units. Never interpret “2” without its unit of measure.
- A PKR 100 pack split across three units illustrates the rounding issue: independently rounding each unit to PKR 33.33 leaves a PKR 0.01 remainder. Use a documented remainder-allocation policy, preserved purchase/sale snapshots and deterministic return rules; do not accumulate unexplained paise.
- Define line-versus-invoice rounding, discount allocation, tax-inclusive/exclusive behavior, exemptions, effective-date tax rules and receipt totals with a Pakistani accountant. Version tax/rounding policies and preserve the original posted invoice calculation.
- Keep cash rounding, if adopted, as an explicit adjustment posting; do not overwrite the legal invoice or change tax silently. Refunds should reverse original allocations and reference the source sale.
- Use a balanced journal for financial truth if promising accounting: cash/bank/receivables, sales, tax liabilities, inventory, cost of goods sold, supplier payables, discounts, refunds and settlement clearing as relevant. A cashbook plus profit dashboard is not automatically a complete accounting product.
- Posted documents are locked and corrected through reversals/credit notes. Record business date, timezone, device-observed time, server receipt/posting time and reporting period. Define late offline-sale posting and closed-period exceptions.
- Treat marketplace customer funds, merchant payables, courier/COD receivables, commission and refunds as distinct ledger accounts. Merchant funds held for settlement are not unrestricted platform revenue.
- Early scope may be operational ERP plus accountant-ready exports rather than full general ledger/tax filing. If the latter is promised, include accountant signoff and reconciliation testing in the roadmap.

#### Catalog identity and responsible imports

- Separate three concepts: (1) clinical identity—ingredient(s), strength with unit and denominator, dosage form/route; (2) commercial product—brand, manufacturer/marketing authorization holder and relevant registration; (3) trade pack—pack size, unit conversion and barcode/GTIN.
- Keep branch/tenant SKU aliases and supplier codes separate from global product identity. One ingredient name is not one sellable medicine; combination products, salts, release types, strengths and pack sizes require explicit distinctions.
- Store barcodes as strings to preserve leading zeros; validate format/check digits where applicable, distinguish retailer codes from true GTINs and support multiple legitimate barcode aliases. A valid check digit is not proof of authenticity, drug approval or therapeutic equivalence.
- Keep lot/expiry/serialization separate from a product-level GTIN; a GS1-capable scan may contain several attributes, but verify the actual packaging and scanner workflows in the pilot.
- Import only with clear use/redistribution rights. Track source, rights/license, imported version/date, provenance, reviewer and confidence. Publicly visible product data, images or manufacturer descriptions are not automatically licensed for bulk reuse.
- Build staged CSV/Excel supplier/pharmacy import with preview, unit mapping, duplicate detection, validation reports, review queue and reversible **unposted** import batches. Require pack/strength ambiguity resolution before publishing to the marketplace.
- Begin with a **proposed 300–1,000 high-use, human-verified pack records**, or whatever verified set covers pilot transactions. This is a scope hypothesis, not a known Pakistan coverage statistic. Expand based on actual unmet searches and sell-through, not a record-count vanity metric.
- Do **not** promise “5,000 accurate medicines” from an unspecified scrape or AI generation. Unknown, stale or unverified entries must be labelled and withheld from safety-critical matching. Measure accuracy, provenance and useful coverage, not only count.
- Clinical similarity can power pharmacist-assisted search; it must not imply automatic lawful substitution or consumer self-prescribing.

#### Nearest pharmacy, reservations and fulfillment state

- Use geospatial radius search over verified branch coordinates, then filter by opening hours, service zone, license/onboarding eligibility, item restrictions and availability freshness. Rank distance separately from delivery ETA and display the basis of the ranking.
- Publish “availability last updated” and require store confirmation when stock is stale or the branch is offline. Withdraw guaranteed-in-stock messaging and automatic acceptance after a configurable staleness threshold; retain a clearly labelled availability-request mode if useful.
- Start with **one pharmacy per order** and pickup or pharmacy-managed delivery in a dense pilot area. Multi-pharmacy baskets multiply reservation, delivery, Rx-sharing, refund and settlement complexity.
- Proposed order lifecycle: draft → submitted → awaiting pharmacist/store review → accepted/reserved → picking → ready → dispatched or ready for pickup → delivered/collected → financially reconciled. Include rejected, cancelled, expired, failed-delivery and return paths with authorized transitions.
- Keep separate state machines for prescription review, payment, reservation and delivery. “Delivered” does not mean “COD settled,” and “payment received” does not mean “prescription approved.”
- Use expiring reservations after the relevant stock/Rx checks, with release on rejection/cancellation/timeout and consumption on fulfillment. An expiry worker needs a race-safe transition against checkout/picking. Customer messaging is downstream of the committed state.
- Replacements/partial fills need explicit customer consent, pharmacist approval where applicable, repricing and re-reservation; do not silently swap strength/brand/pack or charge the old total.
- If payment arrives after reservation expiry, attempt a fresh authorized reservation or route a refund/review. Do not create stock from a successful payment event.
- Capture promised delivery window, courier assignment, package handover, proof of delivery/failure and return-to-pharmacy outcome. Exclude cold-chain/restricted items until a lawful, audited operating process exists.
- COD reconciliation: record amount due, cash actually collected, collector/courier, expected remittance date, remitted amount/reference, commission/delivery fees, shortages, returns and merchant payout. Reconcile courier batches and cash drawer totals daily with aging alerts.
- Clarify merchant-of-record/agency role, who owns cash in transit, responsibility for failed delivery, customer refunds, recall response and payout timing before launch. Use a licensed payment/settlement partner where required; do not assume the platform may hold customer funds or run an escrow.

### Gaps

- No verified licensed Pakistan medicine master dataset, guaranteed barcode coverage, current tax rates, current drug prices or national registration feed was established. Source contracts and pharmacist-led validation are prerequisites.
- Provider onboarding, category acceptance, fees, recurring-payment methods, Raast availability, split payouts, refund timelines and COD contracts require written confirmation. The cited Raastwire contract does not establish MTK's eligibility for that product.
- Offline sync throughput, concurrent-register behavior, printer/scanner support and service-worker upgrade recovery require real-device testing. No performance guarantee is inferred from the library choices.

## 3. What commercial model, delivery roadmap and pilot gates are credible?

### Takeaway

Sell reliable pharmacy operations first and prove marketplace density and contribution separately. An **eight-week constrained, supervised pilot** can be credible with a small experienced team and strict exclusions; a dependable multi-branch ERP, offline fleet and transacting marketplace is a staged **approximately 7–12-month planning envelope**, not an eight-week production promise.

### Cited Findings

- Meta's current WhatsApp documentation describes per-delivered-message charging with market/category dependence, opt-in expectations, templates and customer-service-window rules. It includes October 1, 2026 changes, including resumed service-message charging beyond a monthly free tier and Pakistan utility/authentication rate increases. Do not build economics on a blanket “WhatsApp is free” assumption or a stale conversation-based price sheet. — [WhatsApp Business Platform pricing](https://developers.facebook.com/docs/whatsapp/pricing/)
- Supabase backup capabilities, retention and PITR depend on chosen plans/add-ons; Storage objects require separate protection. Recovery therefore needs a deliberate cost and operations allowance, not merely a generic “managed database” budget line. — [Supabase database backups](https://supabase.com/docs/guides/platform/backups)

### Inferences

#### Commercial sequencing and proposed PKR tiers

**All prices below are willingness-to-pay hypotheses for interviews and paid pilots, not Pakistan market prices, competitor facts or quoted provider costs. State applicable taxes separately.**

| Offer hypothesis | Proposed monthly price | Commercial boundary |
|---|---:|---|
| Starter | PKR 3,000–5,000 per branch | One register, core sales/stock and standard support; controlled offline entitlement |
| Professional | PKR 6,000–10,000 per branch | More operating controls, approved extra registers, staff permissions and better reporting; price register limits explicitly |
| Chain | PKR 15,000–30,000 for first three branches | Central oversight and transfers after validated multi-branch release; additional branches PKR 4,000–7,000 each |
| Assisted setup/import/training | PKR 5,000–25,000 once | Based on agreed record cleanup and training scope; hardware, extensive digitization and travel separate |
| WhatsApp/AI/large-storage add-ons | Metered or capped bundles | Publish fair-use, consent and overage rules; do not promise unlimited external-provider spend |

- Keep safety, tenancy security, basic backups and data export in every paid tier. Price convenience, usage and workflow sophistication, not access to essential safeguards.
- Begin with founder-assisted onboarding and a timeboxed pilot contract; consider a credited setup fee rather than indefinite free usage. Validate price through actual conversion/renewal, not only “would you pay?” interviews.
- Allow manual invoicing/bank transfer with reconciled activation during early pilots. Add automated SaaS recurring collection only after provider approval and reliable billing webhooks; retain transparent grace, cancellation and data-export policies.
- Marketplace experiments: test **3–7% commission on completed eligible merchandise sales** or a modest completed-order fee, subject to pharmacy margin interviews and legal/provider approval. These are proposed experiment ranges, not evidence of feasible pharmacy margins.
- Charge delivery transparently; pharmacy-managed fulfillment or pickup can reduce early operational exposure. Separately identify delivery fee, merchandise, tax, discount, platform subsidy and commission.
- Do not simultaneously subsidize delivery, waive SaaS and discount medicine without an explicit experimental budget. Sponsored discovery, if ever introduced, needs clear labelling and must not override eligibility or prescription safety.

#### Cost model and financial scenarios

Budget spreadsheet structure should separate:

1. **Fixed platform cash cost:** web/worker hosting, production/staging database, backup/PITR/object copies, observability, domains, security tooling and minimum support operations.
2. **Per-branch variable cost:** storage/egress, queue/events, message usage, support effort, outsourced field assistance and amortized onboarding.
3. **Per-order cost:** payment fee, courier, COD handling/remittance cost, messaging, customer support, refunds, failure/return reserve, fraud and promotions.
4. **Fixed people/build cost:** engineering, QA, product/operations and administration. Avoid presenting gross margin before this line as company profitability.
5. **One-time costs:** development, data rights/cleanup, training material, legal/accounting work, security review and any hardware subsidies.

**Illustrative SaaS scenario only, with no vendor quotes or asserted exchange rate:**

- Hypothesize PKR **100,000–250,000/month** fixed platform infrastructure/operations and **800–1,800/month per paying branch** incremental cost at early scale. These are placeholders to replace with metered pilot bills and support logs, not established cost benchmarks.
- Example: 100 paying branches × PKR 7,500 average monthly revenue = **PKR 750,000 MRR**.
- At PKR 1,200 variable cost per branch and PKR 150,000 fixed platform cost: 750,000 − 120,000 − 150,000 = **PKR 480,000 before fixed people/build costs, tax and acquisition**.
- If fixed people/admin cost is hypothetically PKR 800,000/month, that example is **PKR 320,000/month negative** before acquisition/tax. Simplified operating break-even is `(150,000 + 800,000) / (7,500 − 1,200)`, approximately **151 paying branches**, assuming constant costs and collections. It excludes new hiring steps, setup revenue and marketplace results.
- Treat these inputs independently of the delivery-team staffing estimate; the PKR 800,000 line is arithmetic, not a researched salary budget for the team below.
- Track collected revenue versus billed revenue, discounts, churn and delinquency. Recalculate costs at 10/50/100/500 branches and stress-test heavier Rx storage, a large tenant, FX changes, restoration and support demand.
- For USD-denominated providers, record the actual billing currency, dated FX assumption, bank conversion/tax charges and a stress scenario. No PKR/USD rate is asserted here.

**Illustrative marketplace completed prepaid order, not a provider fee quote:**

| Assumption | PKR |
|---|---:|
| Merchandise basket | 1,500 |
| Platform commission, hypothetical 5% | +75 |
| Delivery fee collected | +180 |
| Courier cost | −200 |
| Payment cost, hypothetical 3% of merchandise | −45 |
| Messaging | −5 |
| Variable support/failure/fraud reserve | −25 |
| Contribution before acquisition/fixed operations | **−20** |

- Merchandise value is **GMV, not platform revenue**. In the example the commission plus delivery fee is PKR 255; confirm principal/agent accounting with an accountant.
- If the payment provider charges the delivery component or a fixed fee/tax as well, the example worsens. If pharmacies collect/pay costs directly, change the platform cash flows accordingly.
- COD is a separate model: do not apply a prepaid processing percentage by default. Replace it with quoted courier/COD costs, expected failed delivery, cash shortage, remittance delay and working-capital exposure. Expected contribution must be measured per **placed order**, not only successes.
- Calculate `expected contribution per placed order = completion probability × completed-order contribution − expected failed-order costs − promotional subsidy`; use observed cohorts, not guessed profitability.
- Measure acquisition payback using contribution, not GMV or gross commission. Expand geography only after density, reliable availability and non-subsidized contribution improve.

#### Team assumptions and cumulative roadmap

**Reference team:** 3 experienced engineers including a technical lead/backend owner, 1 dedicated QA/release engineer, 0.5–1 product/implementation operator, part-time designer, and available pharmacist/accountant/legal advisers. At least one engineer must have offline synchronization and transactional data experience. These are proposed staffing assumptions, not an existing MTK team.

The ranges below overlap only where a named owner and test capacity exist; they are cumulative planning envelopes, not guaranteed deadlines. Reserve roughly **20–30% capacity** for integration, field feedback, data cleanup and risk retirement rather than filling the whole schedule with feature tickets.

| Phase and indicative elapsed time | Deliverables | Gate before expansion |
|---|---|---|
| Discovery/risk spikes, weeks 1–2 | Pilot contracts and exclusions; workflow observations in 3–5 pharmacies; legal/accounting questions; sample imports; device/printer/connectivity matrix; architecture/tenancy decisions; offline/restore spike | Named pharmacist/owner sponsors, usable authorized source data, and no unresolved launch-blocking workflow/legal issue |
| Restricted build and supervised pilot, weeks 3–8 | Tenant/branch/membership foundation; one-register cash POS; curated catalog/import; batch/expiry ledger; receipt and close-of-day; durable queue with review UI; basic audit/export/backup; staff onboarding/runbooks | Tests for access isolation, duplicate replay and power/network interruption pass; restore demonstrated; 2–3 nearby pharmacies run supervised, limited use |
| Operational hardening, approximately weeks 9–16 | Purchase/returns/accountant exports; reconciliation; import QA; support console with least privilege; monitoring; migration/update recovery; improved backup and restore; selected register/hardware support | 4 consecutive weeks of agreed pilot reliability; no open critical safety/security/data-loss defects; owners approve cash/stock reports and operating procedures |
| Paid ERP and controlled multi-branch expansion, approximately months 4–6 | Billing/grace/export lifecycle; central reports/transfers and tested branch isolation; assisted onboarding; release/security procedures; paid cohort of roughly 10–25 branches | Reconciled balances, repeatable onboarding, verified willingness to pay, sustainable support load and measured recovery |
| Single-area marketplace transaction beta, approximately months 6–9 | Freshness-qualified nearest search; one-pharmacy orders; pharmacist review/private Rx; reservations; pickup/pharmacy delivery; payment/refund webhook and COD reconciliation; daily settlement operations | Pharmacy supply density, required licenses/contracts, reliable inventory signals, completed-order reconciliation and controlled failure costs |
| Broader production readiness/expansion, approximately months 9–12+ | Independent security review, load/restore drills, improved automation and operating coverage; selected additional areas; more registers only after sync model is proven | Stable paid retention, safety/operational gates, funded support and satisfactory contribution economics |

- With a usable existing codebase, clean authorized data and integrations already approved, some phases may compress. Do not assume those assets exist.
- A **two-engineer team with shared QA** should instead plan approximately **12–16 weeks for the restricted pilot** and **9–15+ months** for the broader scope, with more exclusions. One developer is not a credible substitute for the full reference-team timeline.
- A marketplace **directory/availability-request prototype** can be explored sooner, but it is not a transacting, reconciled marketplace. Keep it out of the eight-week critical path.
- The eight-week pilot explicitly excludes broad unattended rollout, multi-device offline stock guarantees, complex full accounting/tax filing, automated marketplace payments/payouts, fleet logistics, nationwide licensed catalog coverage and AI clinical decision-making.
- Do not call a pilot “production-ready” merely because its screens work. Release gates need evidence of consistency, recovery, security, real operating use and support ownership.

#### Proposed pilot scorecard and adoption metrics

All thresholds below are **initial proposed acceptance criteria**, not market benchmarks or observed MTK results. Tune with pilot owners and safety advisers.

| Area | Proposed measure/gate |
|---|---|
| Activation | First reconciled sale and opening inventory import within 1–2 working days after receiving clean, authorized input and training |
| Habit/adoption | At least 80% of eligible shop sales captured for 4 consecutive weeks, with manual exceptions counted; measure active branch-days against actual opening days |
| Paid validation | At least 2 of the initial 3 pilot owners agree to continue on a paid tier after stable use; report small sample size rather than extrapolate |
| Cash correctness | Every pilot close-of-day reconciled; every difference has an owner/reason; no unexplained software-created money discrepancy |
| Stock correctness | No duplicate accepted stock postings; sampled physical-count variance measured against baseline and all negative-stock/oversell exceptions investigated |
| Offline safety | No lost/duplicated committed sale in scripted failure tests; field queue age, failure count and unsynced value visible to staff/support |
| Sync recovery | Proposed 99% of queued pilot commands accepted or explicitly exceptioned within 5 minutes after stable connectivity returns; never hide rejected commands from the denominator |
| Catalog quality | Zero unresolved strength/pack mismatches in the audited pilot sample; measure sample size, unknown-barcode rate, top-seller coverage and provenance |
| Security/recovery | All critical authorization cases pass, no open critical vulnerabilities/data-loss defects, and signed restore drill evidence exists |
| Usability/support | Baseline and compare checkout time, training time, support tickets per branch-week, resolution time and manual workaround rate |
| Marketplace later | Availability-confirmation rate, fill rate, pharmacist response time, completed/placed order rate, on-time delivery, failed-delivery/refund rate and repeat customer cohorts |
| Commercial health | Trial-to-paid conversion, collected MRR/ARPA, gross and contribution margin, branch retention, churn reason, CAC/payback, support/onboarding cost and unpaid invoices |
| Settlement health | Every payment/COD/courier batch reconciled; track outstanding merchant payables, unexplained variance and aging rather than only “orders delivered” |

#### Mandatory rollout acceptance tests

These are **proposed concrete pilot gates**, to be evidenced in a signed test record before unattended selling; a calendar deadline does not override a failed gate. Run against the actual supported browser, shop hardware, printer and pilot dataset.

| Gate | Test and required evidence |
|---|---|
| No duplicate sale after retry | Replay a fixture of 1,000 distinct sales, including at least 100 repeated submissions per selected receipt; interrupt the connection after the server commits but before the client receives its acknowledgment, restart client/worker and retry. Require exactly one posted sale, one corresponding set of stock/financial movements and one receipt identity per distinct command. Gross sales, tax, cash and quantity totals must match the independent fixture calculation exactly. This is test evidence, not a promise of universal defect-free operation. |
| Safe replay when physical stock conflicts | While a register is offline, complete and print a six-unit cash sale; make the authoritative server balance two units before reconnecting. Require the same sale and cash amount to be retained and posted once through the documented reconciliation path, an explicit four-unit stock deficit/variance, a visible assigned exception, and no fabricated receipt of stock or deleted bill. Duplicate replay must not double the sale or deficit. Verify marketplace availability is reduced/paused and owner resolution uses traceable compensating entries. Repeat with a closed period or revoked operator and verify preserved evidence plus controlled review rather than disappearance. |
| Unsynced bills survive update/logout | Create at least 20 offline bills, including a partially attempted sync. Exercise tab close, browser restart, app/service-worker update, local schema migration and ordinary logout/relogin on the same supported profile. Require unchanged command IDs, line quantities, amounts and queue count until server acknowledgment; no routine cache cleanup or sign-out may delete them. A different operator must not see private bills without authorized recovery/handover. An incompatible update must defer activation or enter a safe recoverable state, not wipe the queue. |
| Device loss is honestly bounded | Clear the test browser profile on a spare device. Demonstrate recovery of server-acknowledged records; separately show whether unsynced records can be recovered from a pre-existing independently durable backup. If no such copy exists, record that loss is unrecoverable and obtain pilot-owner acknowledgment of the documented exposure and manual receipt/cash recovery procedure. Never count an encrypted local cache as an independent backup. |
| Database and Rx-object restore | Before rollout, restore a recent database backup **and separate object-byte backup** into an isolated environment. Verify a preselected sample of at least 20 sales, stock movements and journal/cash totals, plus 10 private attachments where Rx is enabled; verify object content checksums and denied cross-tenant access. Measure elapsed restore time and recoverable timestamp. Require the agreed phase-specific RPO/RTO, no unexplained sample differences and an operator-run runbook; if the pilot uses daily backups, disclose up to a day of cloud-data exposure rather than claim a 15-minute RPO. The paid-production target remains ≤15 minutes/≤4 hours only after it is demonstrated. |
| Restore does not repeat external effects | Keep workers/provider credentials fenced during the restore drill; replay stored and duplicate payment/message events against sandbox/stubs. Require no duplicate posting, charge, refund or unintended live message. Document provider reconciliation and approval before re-enabling side effects after real recovery. |
| Onboarding import validation | Retain source file, permission/provenance and import report. Account for 100% of rows as accepted, rejected or explicitly quarantined; reject/quarantine unresolved strength, pack, unit conversion, duplicate-barcode and malformed-money conflicts. Pharmacist/owner verifies all pilot-enabled medicine strength/pack mappings before use, with an independent spot-check of at least 100 records or the full set if smaller. Reconcile opening quantities/value to the signed input and perform scanner-to-pack checks for the top 30 selling packs or all if fewer. No unexplained stock/value difference or unresolved safety-critical identity mismatch may go live. |
| Staff readiness | Every pilot operator completes hands-on sale/return-permission, correct pack/unit selection, offline receipt, pending-sync visibility, logout/handover and incident-escalation exercises; managers additionally perform close-of-day and stock-conflict review. Require all safety-critical tasks passed, a named trained shift lead for every operating shift, Urdu/English quick reference as needed, and two consecutive supervised, reconciled trading days before unsupervised use. Any operator who fails a critical task receives retraining and reassessment. |
| Branch go/no-go | Owner, implementation/QA lead and pharmacist where required sign the fixture results, opening-stock approval, training attendance/assessment, restore report, support contact and known-limitations sheet. No open critical safety/security/data-loss defect; every noncritical exception has an owner and accepted workaround. Begin with one branch/register and daily review; expand only after the four-week reliability gate, not automatically after installation. |

Retain automated results, receipt/ledger comparisons, import reports and signed training/restore evidence without putting real Rx contents in general-purpose test logs. These gates can move the eight-week pilot date; preserve the gates and narrow scope instead of renaming unresolved data loss as a pilot limitation.

Instrument transaction/sync/support telemetry with privacy minimization. Avoid capturing Rx content or medicine-specific customer search histories in general analytics. Owners should see pending-sync status and operating exceptions without needing developer intervention.

#### Handoff deliverables expected from the planning/build program

1. Scope/exclusions, signed pilot terms, assumptions/risk register and decision log.
2. Conceptual data model, tenant/branch/role permission matrix and threat model.
3. Offline entitlement/sync/conflict policy, device support matrix and failure-test scenarios.
4. Inventory/financial posting rules, rounding examples, accountant-approved sample receipts and reconciliation checklists.
5. Catalog import templates, rights/provenance register and pharmacist validation procedure.
6. Order/Rx/reservation/payment/delivery/COD transition diagrams with responsible operators and exception runbooks.
7. Backup/object-copy policy, incident plan, tested restore evidence and measured RPO/RTO.
8. Version/support inventory, release/migration procedure, security test evidence and rollback/compatibility plan.
9. PKR pricing experiment sheet, metered cost model, SaaS/marketplace contribution model and adoption dashboard.
10. Pilot go/no-go review with actual evidence, unresolved defects and an explicitly funded next phase.

### Gaps

- No verified competitor pricing, pharmacy willingness-to-pay survey, local labor budget, CAC, churn, merchant gross margins, average basket, courier cost, payment fee or delivery density is claimed. Replace every hypothetical input with interviews, signed quotes and pilot measurements.
- Delivery ranges are engineering/operating estimates dependent on team experience, usable data, legal review and provider approvals; external onboarding can become the critical path.
- Final launch gates need an accountable product owner, pharmacist, accountant and security/release owner. If the project cannot fund those responsibilities, reduce scope and delay transactions rather than downgrade safety.
