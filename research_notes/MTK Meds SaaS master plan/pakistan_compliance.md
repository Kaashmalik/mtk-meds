# MTK Meds — Pakistan regulatory and commercial guardrails

Research date: **4 December 2026**. Scope: pharmacy POS SaaS plus a nearest-pharmacy delivery marketplace; launch province/city not selected. **Planning research, not legal advice, a legal opinion, or permission to operate.** “Fact” below means supported by the cited material, not a conclusion that a particular business arrangement satisfies the law. “Recommended control” is a proposed product/operating safeguard, not necessarily a statutory obligation. “Counsel-dependent” identifies questions for qualified Pakistan counsel, tax advisers, relevant licensing authorities, or platform/payment providers.

Evidence: twelve principal sources, linked inline. Official HTML pages were read where accessible. DRAP/Punjab, GDP and FBR PDF provisions were checked through indexed passages because the fetch tool could not extract PDFs; MoITT pages returned transport errors, so its indexed official legislation entries were used. These limitations matter: check the operative Gazette texts, amendments and local directions before relying on an individual provision. No exhaustive Gazette search or all-province legal review was completed.

## 1. Which licences, prescription rules and professional responsibilities should determine launch scope?

### Takeaway

Select one province/city and verify each dispensing outlet, not just its owner or brand. An online marketplace, a prescription upload and a software subscription must not be treated as substitutes for the applicable premises licence, professional supervision or prescription conditions.

### Cited Findings

- **Fact — jurisdiction matters.** DRAP separately publishes federal rules and provincial/state rules: Punjab 2007; Sindh 2010; ICT 2013; Balochistan 2021; KP 1982 with amendments; and AJK 2021. Its listing, last updated 10 September 2026, also identifies the **Therapeutic Goods Advertisement Rules, 2025**. This supports a jurisdiction-specific assessment, not one universal “DRAP pharmacy licence” checklist. — [S1: DRAP rules directory](https://www.dra.gov.pk/about-us/legislation/rules/)
- **Fact — Punjab example, not a nationwide specification.** The Punjab rules distinguish pharmacies from medical stores and require continuous personal supervision by the qualified person referred to in rule 19, whose name is displayed at the premises. Rules 19–20 and the licence conditions should be checked for the actual outlet category and current amendments. A remote account assigned to a pharmacist is not evidence of that physical supervision. The last sentence is an operational inference. — [S2: Punjab Drugs Rules, DRAP-hosted copy](https://dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf)
- **Fact — Punjab prescription example.** Rule 20 includes prescription conditions for Schedule B/D medicines, including retention of the original prescription of a registered medical practitioner. The rules also define narcotic/psychotropic/controlled drugs by reference to those schedules. Consequently, do not label every medicine “OTC” merely because it is commonly sold without a prescription, and do not assume a photograph satisfies an original-prescription requirement. The latter two points are recommended interpretations for product design, not determinations about electronic prescribing. — [S2: Punjab rules](https://dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf)
- **Fact — records can have specific local periods.** Punjab rule 20 contains a requirement to preserve relevant supply records, bills or counterfoils for at least three years from sale. This is a particular drug-sale record provision; it is **not** a Pakistan-wide retention rule for every image, chat, location record or SaaS log. — [S2: Punjab rules](https://dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf)
- **Evidence boundary — online sale.** The reviewed provincial rules and DRAP directory do not establish a single national authorization for MTK’s proposed online prescription-upload, marketplace-routing and home-delivery model. That is an unresolved question, not evidence that online pharmacy is either categorically prohibited or automatically permitted. — [S1: applicable rule sets](https://www.dra.gov.pk/about-us/legislation/rules/); [S2: example prescription conditions](https://dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf)

### Inferences

**Recommended controls — licensing verification admin workflow**

1. **Application → under review → verified for a defined scope → suspended/expired/rejected.** Record legal entity, outlet trading name, exact premises address/geolocation, issuing authority, licence number/category, issue/expiry dates, permitted activities and conditions. Do not equate an uploaded certificate with verification.
2. Verify the licence against an official provincial system where available, or through a recorded enquiry to the issuing office. Store the evidence, verification method/date, reviewer and next review date. DRAP links a Punjab outlet lookup in S1; do not assume equivalent online verification exists everywhere.
3. Separately verify the responsible professional’s registration with the relevant pharmacy council, permitted role/category and current association with that branch. Record coverage arrangements and a pharmacy contact for escalation. Prefer actual pharmacist oversight for the proposed marketplace even where a different outlet category has different qualified-person rules. **A medical-store licence is not interchangeable with a pharmacy licence:** map each category’s permitted stock, dispensing/compounding activities and qualified-person requirements under the selected province’s current rules; do not grant either category a universal full-catalogue entitlement.
4. Require a second reviewer for activation and sensitive scope changes. Make the badge precise: “outlet licence checked on [date]”, not “DRAP-approved marketplace” or an unconditional guarantee.
5. Configure allowed products, prescription requirements, delivery area and excluded categories per branch/jurisdiction. Licence changes, expiry, adverse regulatory information or loss of required professional coverage trigger suspension of **new marketplace dispensing**, not deletion of historical records. Preserve necessary POS exports and read-only records.
6. Recheck at renewal and on ownership, address, pharmacist, licence-category or operating-scope changes. Maintain complaint investigation, appeal and reactivation records.

These are proposed controls derived from premises/professional requirements, not a claim that the rules prescribe this exact software workflow. — [S1](https://www.dra.gov.pk/about-us/legislation/rules/); [S2](https://dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf)

**Recommended commercial boundary:** the licensed pharmacy should remain the clearly identified seller/dispensing party; MTK supplies software and matching/logistics services under explicit contracts. Display that pharmacy’s identity, fees, delivery conditions and support route. This contractual allocation does not itself eliminate MTK’s possible statutory responsibilities. Keep public medicine promotions and sponsored listings disabled until their treatment under advertisement rules is assessed. — [S1](https://www.dra.gov.pk/about-us/legislation/rules/)

### Gaps

- **Counsel-dependent:** Which province, municipality and delivery geography? Which current consolidated rules, notifications, local licences and professional categories apply? DRAP’s copies are a starting point, not proof that every later amendment is incorporated.
- **Counsel/authority-dependent:** Does the selected jurisdiction permit this remote ordering/dispensing model? What applies to original versus electronic prescriptions, repeat supplies, controlled-drug registers, patient identity, prescription authenticity and interprovincial delivery?
- **Counsel-dependent:** Is MTK only a technology intermediary, or do its advertising, contracting, procurement, storage, transport, returns or fulfillment activities make it a seller/distributor or otherwise regulated operator? Avoid MTK inventory ownership, repacking, dark stores and multi-pharmacy consolidation hubs in the first release.
- **Counsel-dependent:** Exact SKU classification and currently operative restrictions, including controlled/narcotic/psychotropic products and Schedule G conditions. Do not reuse Punjab schedule labels across every province.

## 2. What operational controls are appropriate for dispensing, recalls, cold chain, delivery and AI?

### Takeaway

Route an order only among verified outlets capable of safely fulfilling it; distance alone is insufficient. Recommend an initial ambient-product, short-radius pilot, excluding controlled medicines and cold-chain delivery until their specific requirements and operating capability have been established.

### Cited Findings

- **Fact — distribution guidance is additional to law.** DRAP’s Good Distribution Practices guidance states that its recommendations are in addition to applicable federal/provincial drug laws. Its section 11.10 addresses controlled-temperature/cold-chain delivery in accordance with applicable storage and transport conditions. Treat guidance as guidance and check any binding incorporation separately. — [S3: DRAP GDP guidance](https://dra.gov.pk/wp-content/uploads/2023/03/Guidelines-on-Good-Distribution-Practices-for-Pharamceutical-Products.pdf)
- **Fact — recalls reach retail and consumers.** DRAP explains voluntary and statutory recalls; statutory recalls may be directed by DRAP or provincial authorities. Recall depth may be consumer/user, retail or wholesale. Marketing-authorization holders are responsible for making every supply-chain level aware of recall procedures; DRAP publishes website alerts. Do not transfer the authorization holder’s stated duty wholesale to MTK, but support pharmacy action on it. — [S4: DRAP Recalls and Rapid Alerts, updated 21 April 2026](https://www.dra.gov.pk/safety-information/product-recalls/rapid-alert-system/)
- **Fact — human professional responsibility remains material.** Punjab’s continuous-supervision and prescription conditions exist independently of an OCR or AI feature. No cited source establishes that AI extraction can replace those requirements. — [S2: Punjab rules](https://dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf)

### Inferences

**Recommended dispensing gate**

- Upload means **request pending review**, never “prescription accepted” or “medicine approved”. Use one dispensing branch per order for the pilot.
- A pharmacist reviews the source image and prescription authenticity/completeness, patient/prescriber details as applicable, medicine/strength/form/quantity, repeat-supply limits, duplication or other relevant concerns, stock batch/expiry and required counselling. Escalate illegible or questionable prescriptions to the prescriber/patient; do not guess.
- Record the actual reviewer, time, decision, rejection/escalation reason and final supplied items. Require appropriate patient/prescriber agreement where a lawful substitution needs it; do not silently substitute brands, strengths, forms or quantities.
- Drivers do not dispense, select substitutions, interpret prescriptions or give dose advice. No automatic refills or dispatch merely because payment succeeded.

**Recommended AI boundary**

- OCR/AI may propose structured fields, stock matches and confidence/ambiguity flags; keep the source beside the draft. Save model/version, proposed values, reviewer edits and final approval in the audit trail.
- No automated diagnosis, prescribing, dose/duration advice, clinical approval or dispensing. Low confidence, conflicting strength, handwriting ambiguity or possible controlled-product classification produces a hard review flag.
- Minimize what goes to an AI provider; use documented processing terms, no training/secondary use, defined retention and authorized hosting/subprocessors. Consent is not a substitute for vendor/security assessment.

These are safety-design recommendations derived from professional-supervision and prescription requirements, not a claimed Pakistan-specific AI statute. — [S2](https://dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf)

**Recommended traceability, recall and delivery checklist**

- [ ] Record supplier/invoice provenance, product identity/registration reference where applicable, strength/form/pack, batch/lot, expiry, branch stock movements and the batch/quantity allocated to each sale. Barcode support is useful, but do not claim every pack has a usable serial or that MTK is integrated with a national traceability system.
- [ ] Block expired, quarantined, suspect and recalled inventory at sale/dispatch; use first-expiry-first-out stock selection. Restrict and log overrides; do not permit an override that authorizes unlawful sale.
- [ ] Assign a daily alert-monitoring owner and backup for DRAP and relevant provincial notices. Match product/batch, quarantine stock, stop open dispatches and identify affected supplied orders. Record supplier/manufacturer/regulator communications and customer contact appropriate to the alert’s depth.
- [ ] Reconcile returned/recalled quantities, final disposition evidence and incident closure. Treat customer-returned medicines as quarantined pending authorized assessment, not automatically resalable.
- [ ] Use discreet tamper-evident packaging, branch-to-rider handover, delivery identity/OTP or equivalent proof, failed-delivery/return procedures and a pharmacist escalation contact. Riders see only necessary delivery data, not prescription images or diagnosis.
- [ ] Define service areas by actual travel time, product stability, safe transport and coverage, not a universal legal kilometre limit. Ambient medicines still require label-appropriate handling in Pakistan’s heat.
- [ ] For any later cold-chain service, validate packaging and routes against product-specific conditions, use appropriate monitoring/calibration, contingency plans and excursion quarantine/pharmacist assessment. Do not impose “2–8°C” on every medicine or assume a cooler bag proves compliance.
- [ ] Drill recall, suspected counterfeit, temperature excursion, lost package and privacy incident scenarios before scaling.

These are proposed implementations of safer distribution and recall capability, not a verbatim statutory checklist. — [S3](https://dra.gov.pk/wp-content/uploads/2023/03/Guidelines-on-Good-Distribution-Practices-for-Pharamceutical-Products.pdf); [S4](https://www.dra.gov.pk/safety-information/product-recalls/rapid-alert-system/)

### Gaps

- **Counsel/authority-dependent:** whether third-party delivery, storage in transit, failed-delivery holding or returns require particular permissions or conditions in the chosen location.
- **Pharmacist/operations-dependent:** product-specific transport validation, permitted delivery categories, counselling arrangements and acceptable excursion decisions. Neither “nearest pharmacy” nor fast delivery establishes suitability.
- **Unverified:** universal retail serialization obligations, applicable track-and-trace implementation dates/APIs, and any specific authorization of AI clinical functions. Do not promise these as existing capabilities or settled legal requirements.

## 3. What privacy, payment, tax and WhatsApp constraints belong in the commercial plan?

### Takeaway

Do not present Pakistan’s draft Personal Data Protection Bill as enacted law. Build strong privacy/processor controls nevertheless; use regulated payment partners without an MTK wallet/custody model, obtain qualified tax advice, and treat WhatsApp pharmacy messaging as a restricted-channel question rather than a routine notification integration.

### Cited Findings

- **Fact with current-status limitation — privacy legislation.** MoITT’s official indexed legislation page labels the May 2023 Personal Data Protection Bill **“Draft”**. A Pakistan practitioner-authored ICLG chapter published **20 July 2026** says the bill is yet to pass Parliament and identifies PECA 2016 and sector-specific banking/telecom provisions as existing relevant law. This review found no verified subsequent enactment as of the research date, but did not establish the negative through a complete Gazette check. Correct planning wording: **“No enacted comprehensive personal-data-protection statute was verified in this review; recheck current legislation before launch.”** — [S5: MoITT legislation listing](https://moitt.gov.pk/Legislations); [S6: ICLG Pakistan 2026, questions 1.1–1.4](https://iclg.com/practice-areas/data-protection-laws-and-regulations/pakistan)
- **Fact — distinguish proposed obligations.** The ICLG chapter explicitly discusses proposed commission powers, a 72-hour breach rule and international-transfer/localization concepts as provisions of the **Bill**. They must not be relabelled existing general obligations on MTK. The absence of a verified comprehensive statute does not mean no privacy, confidentiality, criminal, contractual or sectoral duties exist. — [S6](https://iclg.com/practice-areas/data-protection-laws-and-regulations/pakistan)
- **Fact — regulated stored value is a separate activity.** SBP describes EMIs as non-bank entities licensed to issue e-money, including stored value/payment instruments, and maintains an EMI/PSO/PSP information directory. This is not evidence that every listed applicant has unrestricted live commercial authorization. — [S7: SBP EMI and PSO/PSP information](https://www.sbp.org.pk/our-operations/payments-ecosystem-and-infrastructure/emis-and-pso-psps)
- **Fact — Raast merchant possibility.** SBP tells businesses/merchants to enable Raast acceptance through their respective banks or payment providers. Therefore, explore partner-provided merchant acceptance rather than assuming MTK has direct Raast access or can onboard submerchants itself. — [S8: SBP Join Raast](https://www.sbp.org.pk/raast/join-raast)
- **Fact — POS and digital invoicing are not identical scopes.** FBR’s older POS FAQ says integration is mandatory for **Tier-1 retailers irrespective of items sold**. Its digital-invoicing FAQ separately addresses corporate/non-corporate registered persons and requires notified persons to use a valid licensed integrator, including PRAL’s stated facilitation route. The digital FAQ expressly says the Act/Rules prevail over FAQ errors. Do not infer that every pharmacy is Tier-1, or that being non-Tier-1 removes all digital-invoicing obligations. — [S9: FBR POS FAQ](https://download1.fbr.gov.pk/Docs/20201201313212651FAQs-POSIntegration.pdf); [S10: FBR digital-invoicing FAQ](https://fbr.gov.pk/faqs/173967/173969)
- **Fact — e-commerce adds a separate tax workstream.** FBR’s Circular 02 of 2025–26 explains e-commerce changes involving marketplaces, payment intermediaries and COD couriers, including supplier-wise monthly sales-tax statements. Its historical explanation is not proof of unchanged December 2026 rates, thresholds, exemptions or deadlines. — [S11: FBR sales-tax/federal-excise explanatory circular](https://download1.fbr.gov.pk/Docs/202584118361586CircularNO02of2025-26SalesTax&FederalExcise.pdf)
- **Fact — WhatsApp opt-in/templates.** The official Business Messaging Policy, last updated **23 September 2026**, requires recipients to provide their number/username and opt in, requires opt-outs to be respected, permits business-initiated conversations only through approved templates and generally requires templates outside the 24-hour customer-service window. It also requires privacy notices/permissions and restricts sensitive identifiers. — [S12: WhatsApp Business Messaging Policy, sections 1–3](https://whatsappbusiness.com/policy/)
- **Fact — pharmacy-specific platform barrier.** The same policy prohibits buying/selling/promoting or otherwise facilitating exchange of drugs and medical/healthcare products, irrespective of local licences, subject to limited regulated-vertical exceptions. The listed drug exception concerns **OTC drugs**, selected countries and specific Platform conditions; regulated-vertical messaging is prohibited on the Business App, and regulated-vertical commerce experiences are prohibited. The fetched page did not expose the OTC country list, so **Pakistan eligibility was not verified**. Template approval/opt-in does not override these restrictions. — [S12: sections 4–5 and Commerce Features](https://whatsappbusiness.com/policy/)

### Inferences

**Recommended privacy and processor responsibilities**

- Treat prescriptions, medicine histories, patient contacts and precise locations as highly sensitive by design. Use private object storage, encryption in transit/at rest, short-lived authenticated image access, tenant isolation, least-privilege roles and access/export logs. No public image URLs, prescription thumbnails in push previews, health details in analytics/crash logs or support staff’s personal chat accounts.
- Map responsibilities per activity: the pharmacy determines dispensing records; MTK processes POS data under documented instructions, but may determine purposes for marketplace accounts, matching, fraud/support and its own analytics. Do not label MTK “processor only” for everything or import draft statutory terminology as binding law.
- Contractually define instructions, confidentiality, security, approved subprocessors/locations, AI use, incident reporting/cooperation, inspection support, backup handling, deletion/return and termination exports. Minimize rider and support access. Appoint an accountable internal privacy/security owner as a recommendation, not an asserted statutory DPO requirement.
- Make consent/notice intelligible and separate service fulfilment from marketing. Obtain authorized caregiver arrangements where relevant; do not sell patient lists or target ads by prescription/condition.
- Maintain a **record-category × jurisdiction × legal basis × period × disposal** retention schedule. Pharmacy transaction/prescription requirements, tax requirements, dispute holds, images, messages, precise location and logs may differ. Do not invent universal “seven-year medical retention”, blanket localization or a mandatory 72-hour Pakistan-wide breach notification rule. Have incident triage and prompt contractual escalation even where no general deadline was verified.

These are proposed contractual/security safeguards under an incompletely verified legal landscape, not a declaration that the draft bill is operative. — [S2](https://dra.gov.pk/wp-content/uploads/2022/11/Punjab-Drug-Sale-Rules.pdf); [S5](https://moitt.gov.pk/Legislations); [S6](https://iclg.com/practice-areas/data-protection-laws-and-regulations/pakistan)

**Recommended payments and fiscal controls**

- Offer COD through documented pharmacy/courier arrangements and hosted checkout or merchant APIs through a bank or appropriately authorized local provider. Verify the provider’s **current legal entity, regulatory status, permitted activity, production approval, pharmacy acceptance and marketplace/submerchant terms** before naming it as supported.
- Money should settle through the provider’s approved flow to the identified pharmacy/merchant. No MTK-funded balances, transferable credits, pooled customer funds, escrow or proprietary wallet in the MVP. Platform commissions should follow an approved partner settlement arrangement or separate invoicing; merely calling an account a “ledger” does not remove custody risk.
- Record signed/verified provider events and unique transaction references; reconcile paid/COD-collected, settled, refunded and disputed amounts separately. Do not treat screenshots or a customer redirect as proof of payment. Refund to the original route through the provider where available; no wallet-credit default.
- Have a qualified Pakistan tax adviser assess MTK and each seller: registration, Tier-1 status/current definition, notified digital-invoicing scope and licensed integration, pharmaceutical item treatment, SaaS/commission/delivery service taxes, marketplace statements/withholding, COD courier duties and subsequent Finance Act 2026 changes. Do not hard-code rates or a blanket “all medicines exempt” assumption.
- Use a conditional FBR adapter with per-entity credentials, fiscal invoice IDs/status, error/retry evidence and prescribed correction/credit-note handling. A plain POS receipt must not be labelled a verified FBR fiscal invoice. Avoid promising that MTK itself is an FBR licensed integrator.

These are recommended low-custody architecture and tax-discovery controls; they do not determine MTK’s regulatory or tax classification. — [S7](https://www.sbp.org.pk/our-operations/payments-ecosystem-and-infrastructure/emis-and-pso-psps); [S8](https://www.sbp.org.pk/raast/join-raast); [S9](https://download1.fbr.gov.pk/Docs/20201201313212651FAQs-POSIntegration.pdf); [S10](https://fbr.gov.pk/faqs/173967/173969); [S11](https://download1.fbr.gov.pk/Docs/202584118361586CircularNO02of2025-26SalesTax&FederalExcise.pdf)

**Recommended WhatsApp decision**

- Make WhatsApp **optional and off by default for medicine-related messaging**, pending provider/Meta confirmation of the exact Pakistan use case. An online pharmacy or prescription-drug order is not authorized merely because the business is locally licensed or a template was approved; an OTC exception must not be stretched to prescription medicines. Do not use unofficial browser bots, prescription catalogs, drug promotions or WhatsApp checkout.
- A generic “order update” is **not automatically policy-compliant** if it facilitates a prohibited drug transaction. Enable generic WhatsApp notifications only when the actual use case, product category and destination country are allowed; otherwise omit the channel. Do not disguise the transaction to evade review. Use authenticated **in-app notifications and privacy-preserving push as the baseline**, with sensitive details available only after opening the app; assess SMS/email rules separately.
- If a specific permitted messaging use case is confirmed, use the official Business Platform, record scoped opt-in/time/source and opt-out, approved template/version/purpose and message status. Avoid medicine/diagnosis names, prescription attachments, full CNIC/card/account details and persistent image links in messages.

These restrictions are platform-contract questions in addition to Pakistan-law questions. — [S12](https://whatsappbusiness.com/policy/)

**Recommended shared audit trail:** append-only/tamper-evident events for licence verification/suspension, staff role changes, prescription views/edits/approval, AI output/version, stock batch allocations, recall blocks, dispatch/receipt, refunds/settlements, fiscal submissions/corrections, consents and messaging. Record actor, branch, time, reason, before/after or immutable reference; minimize copied health content. Review access, export and break-glass use. This is a proposed operational control, not a claimed universal statutory log schema.

### Gaps

- **Counsel-dependent, time-sensitive:** confirm current privacy enactments/Gazette status through launch, PECA amendments, provincial health confidentiality duties, cross-border cloud/AI processing, sector-specific directions, government contracts if any, and category-specific record retention. No comprehensive privacy enactment was verified here.
- **Payment-provider-dependent:** approved seller/merchant of record, pharmacy underwriting, submerchant onboarding, split settlement/commissions, refunds, Raast merchant APIs/QR reconciliation, COD cash handling and any MTK collection-agent obligations. No particular gateway’s current approval or pharmacy contract was verified.
- **Tax-adviser-dependent:** 2026 amendments, current notifications and deadlines, exemptions/rates by SKU, marketplace status and reporting, provincial service taxes, registration and COD obligations. A Tier-1-only compliance module is insufficient as a planning assumption.
- **Meta/provider-dependent:** whether any proposed Pakistan pharmacy service/utility messaging is permitted; OTC country eligibility; whether an approved account/template actually covers the use case. Do not promise WhatsApp prescription ordering or notifications before this is resolved.
- **Pilot operating gate, not “legal clearance”:** select locality and licence scope; document unresolved interpretations and their owners; verify branches/professional coverage; train pharmacist/rider teams; approve supplier, privacy, payment and tax procedures; test recall/incident handling; enable only the assessed product/channel/delivery scope and recheck on material change.
