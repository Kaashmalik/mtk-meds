# MTK Meds: Pakistan complaint registration, trust & safety, and fraud management

Planning only; no project code. Research checked **4 December 2026**. Scope: offline pharmacy POS plus a prospective multi-merchant marketplace SaaS. Official pages were retrieved where possible; **no complaint was submitted, no account was created, and no payment or agency response time was tested**. “Verified” below means the stated page/agency evidence supports the route, not a guarantee of availability, jurisdiction, acceptance, investigation, refund, or recovery.

The three questions below separate (1) sourced external-channel findings, (2) proposed complaint/case operations, and (3) proposed fraud controls and launch tests. Items under **Inferences** are MTK design recommendations, not claims that Pakistani law mandates a particular implementation. Legal duties, notice periods, record retention and reporting triggers require current jurisdiction-specific professional validation.

## 1. Which official Pakistani complaint routes should MTK distinguish?

### Takeaway

Keep MTK support tickets separate from public-authority complaints. Product-quality defects, adverse events, drug-sale/licensing concerns, consumer remedies, cybercrime and financial-provider grievances have different purposes; one incident may justify parallel routes, but none replaces urgent professional/emergency care.

### Cited Findings

**Twelve official primary/official first-party channels or statements used in this note:**

1. **DRAP — product-quality defects.** The official page, last updated 3 September 2025, describes contamination, specification deviations, packaging/printing defects and defects affecting parts of batches, entire batches or multiple batches. DRAP says assessment may lead to manufacturing/supply-chain investigation and recall where defects are evident. The form requests reporter details, product name, strength, ingredients, dosage form, registration/enlistment number, batch, manufacturing/expiry dates, manufacturer, purchase source, defect details, sample availability and whether contact details can be shared for follow-up. **Use for suspected quality defects, including suspected falsified/counterfeit presentation; do not claim MTK or a photograph has established counterfeiting.** Source retrieved: [DRAP Product Quality Defects](https://www.dra.gov.pk/safety-information/safety-communication/safety-reporting/product-quality-defects/).

2. **DRAP — adverse-event/pharmacovigilance reporting is a different function.** DRAP's page, last updated 7 November 2025, defines an adverse event as an untoward medical occurrence after administration that need not be causally related to the product. Anyone can report. Consumers may report directly or discuss the occurrence with a doctor/pharmacist who can assess/report on their behalf. It now directs patients/professionals to VigiMobile/Med Vigilance E-Reporting and says the Med Safety mobile app will no longer be available for this purpose in Pakistan. The page contains both a newer `vigiflow-eforms.who-umc.org/pk/adr` link and older `primaryreporting.who-umc.org/PK` references; **link MTK users to the maintained DRAP instructions rather than hard-code a third-party endpoint or recommend an obsolete app**. Source retrieved: [DRAP Adverse Events Reporting](https://www.dra.gov.pk/safety-information/safety-communication/how-to-report-adrs/).

3. **DRAP — recall authority and supply-chain responsibility.** The official recall page, last updated 21 April 2026, describes voluntary recalls initiated by registration holders/manufacturers and statutory recalls directed by DRAP or provincial government/health department. It describes Class I/II/III and consumer, retail and wholesale recall depths; registration/enlistment holders must make supply-chain levels aware of procedures. This supports a traceability/recall workflow, **not a claim that a SaaS operator can declare a statutory recall or independently certify a medicine safe**. Source retrieved: [DRAP Recalls and Rapid Alerts](https://www.dra.gov.pk/safety-information/product-recalls/rapid-alert-system/).

4. **Provincial drug inspector/licensing authority — Punjab example, not nationwide jurisdiction.** Punjab's official Operations Division explicitly lists point-of-sale/distribution inspections, drug complaint handling, drug-inspector coordination and issuance/renewal of drug-sale licences. Therefore suspected pharmacy/store licence misuse should be routed to the competent local drug-control/licensing authority; MTK must establish the actual province/territory and district first. This source does not establish the identity of every current inspector or authority in Pakistan. Source retrieved: [Punjab Provincial Drug Control Unit, Operations Division](https://mss.pshealthpunjab.gov.pk/PublicHome/OperationsDivision).

5. **Punjab has a public Drug & Devices Related Complaint Form.** The official site provides registration and tracking navigation. Its form includes complainant/patient/physician, medicine/batch and problem fields; the rendered page has template/validation artefacts. **Existence/content was checked, submission and successful processing were not.** It is a Punjab example and appears medically oriented: do not promise it accepts every pharmacist-registration or store-licence allegation. Use local inspector/licensing-office guidance for the exact matter and do not import all its medical fields into MTK's generic complaint intake. Source retrieved: [Punjab Drug & Devices Related Complaint Form](https://mss.pshealthpunjab.gov.pk/PublicHome/Complain).

6. **Consumer redress — verify local court/authority and procedure.** Punjab's official bilingual consumer portal offers complaint registration, district/court/authority case search and separate English/Urdu guidelines. It distinguishes a District Consumer Court claim from a District Authority complaint, including different legal-notice requirements. **Those Punjab instructions cannot be advertised as one national Pakistan procedure.** This note deliberately does not prescribe a filing deadline, notice period, damages entitlement or nationwide forum. Source retrieved: [Punjab Consumer Complaint Registration Portal](https://consumerservice.punjab.gov.pk/).

7. **Cybercrime intake — NCCIA.** Official-domain search indexing identifies the National Cyber Crime Investigation Agency complaint portal for online fraud, harassment and related cybercrime. The portal returned HTTP 403 to automated fetching on this check. **The URL is corroborated by official-domain indexing, but current form fields, identity requirements, attachment limits and end-to-end submission were not verified.** It should be the displayed cybercrime route, subject to a human pre-launch availability check. Source: [NCCIA official complaint portal](https://complaint.nccia.gov.pk/).

8. **Authority transition — official report of an FIA spokesperson's statement.** Associated Press of Pakistan's 22 April 2025 report states that the former FIA Cyber Crime Wing was dissolved and cybercrime complaints/investigations transferred to NCCIA, including online fraud, identity theft and fake websites. This is an official national-news-service account attributing the statement to FIA, **not a substitute for reading all current amended legislation or resolving mixed-offence jurisdiction**. Source retrieved: [APP: National Cyber Crime Investigation Agency becomes independent authority](https://www.app.com.pk/domestic/national-cyber-crime-investigation-agency-becomes-independent-authority/).

9. **Important conflicting legacy official content remains visible.** FIA's currently retrievable FAQ still has a general question about complaints covering “Cyber Crime/Electronic Crime” and points to its complaint centre. This conflicts with the explicit NCCIA transfer announcement and newer NCCIA intake evidence. **Do not silently treat every live FIA link as the correct current cybercrime route.** Prefer NCCIA for cybercrime, preserve an existing FIA reference if a user already has one, and ask the competent agency/counsel about mixed matters. Do not state FIA has ceased to exist or has no other financial/federal-crime mandate. Source retrieved: [FIA Frequently Asked Questions, FAQ 8](https://www.fia.gov.pk/fia-new/public/faqs).

10. **Pakistan Citizen's Portal has a live government-domain sign-in.** The retrieved login supports CNIC/passport identification, registration, recovery and tutorials. Its presence does not establish that a private pharmacy dispute is automatically within an agency's jurisdiction or that filing there starts court, criminal or drug-regulatory proceedings. Source retrieved: [Pakistan Citizen's Portal sign-in](https://web.citizenportal.gov.pk/sign-in).

11. **Pakistan Citizen Portal is appropriate for a government-functionary grievance, not a universal merchant adjudicator.** The Ministry of Foreign Affairs' official indexed description calls it a route for grievances against a government functionary. Full retrieval failed twice with a transport error; the role description is therefore supported by **official search-index text, not a completed page fetch**. Treat PCP as an optional government-service/handling escalation or guidance route where relevant, not the default destination for every refund request. Source, indexed only on this check: [Ministry of Foreign Affairs — Pakistan Citizen Portal](https://mofa.gov.pk/pakistan-citizen-portal).

12. **Financial-provider complaints — SBP Sunwai has a defined scope.** Its official “About This Portal” page says complaints are against banks/MFBs/DFIs and are routed to those institutions first, Banking Mohtasib Pakistan as a subsequent forum, and SBP in certain cases, under applicable law. It requires the user's registration details and permits status viewing. **This does not make Sunwai a universal adjudicator of pharmacy delivery, medicine quality, COD, or merchant refund disputes, nor prove every EMI/wallet/payment gateway is covered by the same route.** Source retrieved: [SBP Sunwai — About This Portal](https://sunwai.sbp.org.pk/about-us.html).

### Inferences

#### Recommended external routing cards

All cards must state: **“This opens an external authority/provider service. An MTK case is not a government complaint. You must complete that service's filing process and keep its acknowledgement. MTK does not automatically file, and cannot guarantee acceptance, investigation, a refund or recovery.”**

| Matter | MTK response and possible external route | Boundary |
|---|---|---|
| Software, subscription, outage, support conduct | MTK support/service owner; independent MTK review for unresolved service complaints | Not automatically DRAP/NCCIA; preserve contractual and legal options |
| Wrong/missing item, ordinary delivery failure, overcharge or refund | Merchant/MTK commerce review; applicable provincial/territorial consumer authority/court if appropriate | Confirm legal seller and jurisdiction; platform process does not suspend legal rights/time limits |
| Wrong medicine/strength, expired product, suspected counterfeit or quality defect | Safety queue immediately; qualified professional assessment; DRAP quality-defect route and relevant drug inspector as appropriate | Wrong-strength dispensing can be a dispensing error rather than a manufacturing defect; triage the cause, do not force it into one category |
| Symptoms, side effects or adverse health occurrence after medicine | Urgent professional/emergency care when needed; DRAP adverse-event route | No need for MTK to establish causality; quality and adverse-event reports may both be relevant |
| Fraudulent pharmacy licence, impersonated pharmacist or forged registration | Verify premises drug-sale licence with competent licensing/drug-control authority; professional credential with the competent pharmacy registration council after jurisdiction is known | Premises licensing and a person's professional registration are different checks; a DRAP product listing alone verifies neither |
| Prescription disclosure, stolen credentials, phishing, online scam, account takeover | Security response; NCCIA when suspected cybercrime; provider fraud team immediately if payment instrument is involved | Ordinary privacy/service mishandling is not automatically a proven PECA offence; validate legal reporting duties |
| Unauthorized or disputed bank/wallet/card transaction | Contact the actual licensed provider/issuer using its independently verified channel immediately; Sunwai for eligible financial-institution complaints | Check whether a wallet is a bank/MFB service or another regulated entity; do not promise Sunwai eligibility for all providers or guaranteed reversal |
| Staff cash theft, supplier fraud, stock diversion | Restricted merchant/MTK investigation; local police or other competent authority when appropriate, with legal review | Offline theft is not automatically NCCIA jurisdiction; include cyber route only where facts support it |
| Poor government complaint handling/inaction | Relevant agency's own escalation and, where suitable, Pakistan Citizen Portal | Not a replacement for specialist reporting, court filings, urgent care or law enforcement |

Never collect government-portal credentials or OTPs, operate a complainant's government account, or ask for a CNIC merely to open an MTK ticket. A chosen authority may independently require identification; explain that separately.

Maintain a **curated jurisdiction/channel register**: country, province/territory, district, authority's actual function, complaint type, official URL, verified contact, source, last checked date, checker, known accessibility issues and next review date. Recheck monthly during pilot and immediately before a handoff if a route has changed. Where location or competence is unknown, show “authority to be confirmed” and offer assisted guidance; never invent a provincial phone number or assume Punjab covers Sindh, KP, Balochistan, ICT, GB or AJK.

#### Safe user-facing notices

- **Health warning, English:** “If anyone may be seriously unwell or in immediate danger, seek local emergency medical services or a qualified healthcare professional now. Do not wait for an MTK reply. This complaint service does not diagnose illness or advise medicine doses. Keep the medicine, packaging, batch/expiry label and receipt as evidence when safe. Ask a qualified professional about further use or an alternative.”
- **Health warning, Urdu:** “اگر کسی کی طبیعت بہت خراب ہے یا فوری خطرہ ہے تو فوراً مقامی ایمرجنسی طبی سروس یا مستند طبی ماہر سے رابطہ کریں۔ MTK کے جواب کا انتظار نہ کریں۔ یہ شکایت سروس تشخیص یا دوا کی خوراک کا مشورہ نہیں دیتی۔ اگر محفوظ ہو تو دوا، پیکنگ، بیچ اور میعاد کا لیبل اور رسید بطور ثبوت محفوظ رکھیں۔ دوا کے مزید استعمال یا متبادل کے بارے میں مستند طبی ماہر سے مشورہ کریں۔”
- **Filing distinction, English:** “Registering here creates a private MTK support/safety case. It does not file a complaint with DRAP, NCCIA, a consumer authority, SBP or any other government agency.”
- **Filing distinction, Urdu:** “یہاں اندراج سے MTK میں ایک نجی سپورٹ یا حفاظتی کیس بنتا ہے۔ اس سے DRAP، NCCIA، صارفین کی اتھارٹی، SBP یا کسی اور سرکاری ادارے میں شکایت درج نہیں ہوتی۔”
- Have a native Urdu reviewer and qualified pharmacist validate final translation, readability and safety wording. Do not rely on automated translation for medicine-strength terminology. No diagnostic chatbot, clinical recommendation or dose/substitution advice in the complaint flow.

### Gaps

- No province/territory, district, payment provider, custody model, pharmacy licence class or legal contracting entity was supplied. A complete verified national contact directory and choice of competent consumer/drug/professional-registration forum cannot be asserted from the Punjab example.
- The NCCIA form could not be fetched, so do not publish guessed fields, identity/anonymity rules, service hours, attachment size or follow-up times. Human-check the official portal before launch; provide a verified local-office alternative if needed. No helpline number is recommended in this note.
- FIA FAQ content remains contradictory. The transfer statement and NCCIA portal are stronger routing evidence, but current statutory text, mixed jurisdiction and treatment of existing FIA cases need counsel/agency confirmation.
- Official PCP role text was indexed but the MoFA page was inaccessible. Check current coverage before presenting PCP as an escalation for a particular government department.
- No statutory deadlines, universal breach-notification window, nationwide complaint limitation period or single retention duration have been established here. Do not turn the proposed internal objectives below into legal promises.
- Some SBP legacy URLs now redirect to a redesigned homepage rather than the claimed document. Do not treat a successful HTTP response as verification of a provider's licence. Before payment integration, obtain current commercial authorization and permitted-service evidence from the current SBP directory plus the provider; sandbox/in-principle/pilot status is not a substitute for the authorization required for the intended production service.

## 2. How should customers register complaints and administrators manage cases?

### Takeaway

Use one accessible intake with category-specific safety routing, private evidence and a durable case ID, including for guests and offline sales. Separate case status, safety containment, seller actions, payment execution and government reporting so that a refund or closed ticket cannot hide an unresolved safety incident.

### Cited Findings

- DRAP's quality form demonstrates the relevance of labelled product identity, strength, batch, expiry, purchase source and sample availability, rather than relying only on a product name or order number. [DRAP Product Quality Defects](https://www.dra.gov.pk/safety-information/safety-communication/safety-reporting/product-quality-defects/).
- DRAP allows adverse-event reporting by consumers and professionals and states that an adverse event need not be causally attributable to the product. Intake should therefore not demand proof of causation before escalation. [DRAP Adverse Events Reporting](https://www.dra.gov.pk/safety-information/safety-communication/how-to-report-adrs/).
- Punjab's official consumer portal provides Urdu/English complaint guidance and district-sensitive court/authority workflows; this is a useful accessibility/routing precedent, not a mandated MTK UI. [Punjab consumer portal](https://consumerservice.punjab.gov.pk/).
- DRAP's recall description covers multiple supply-chain levels and consumer/retail/wholesale depths, supporting a distinct recall incident linked to affected batches, stock and purchasers. [DRAP Recalls and Rapid Alerts](https://www.dra.gov.pk/safety-information/product-recalls/rapid-alert-system/).

### Inferences

Everything in this subsection is a proposed MTK requirement, to be costed, staffed and legally reviewed.

#### A. Full “Register complaint / شکایت درج کریں” workflow

1. **Find it without friction.** Persistent Help/Safety navigation; order detail, POS receipt QR/short link, merchant page and product/batch detail entry. Separate “Report a security issue” and confidential staff-report links. Do not require logging in, marketing consent, a purchase, CNIC, complaint fee or a full prescription to report a safety concern. Provide assisted staff/telephone intake only through MTK channels actually provisioned and published; do not invent a support number.
2. **Language and accessibility.** English/Urdu selection persists throughout, Urdu RTL, keyboard/screen-reader navigation, clear labels, readable contrast, text alternatives to photo uploads, low-bandwidth layout and plain-language error recovery. Preserve typed input after validation failures. Add other local languages only with tested translations. Do not make an image-only CAPTCHA or smartphone app the only route.
3. **Show safety and privacy notices first.** Display the notices above on relevant categories and a concise “never share passwords, OTPs, PINs or full payment-card details” notice. A safety concern can be submitted with incomplete product details. “Urgent” does not mean emergency dispatch has been contacted.
4. **Choose one or more issue tags.** Software/support/billing; wrong/missing item; wrong medicine/strength; expired/damaged/quality; suspected counterfeit; overcharge/refund; delivery; pharmacist/store licence or impersonation; prescription privacy/security; payment/scam/credentials; staff cash/stock/supplier fraud; contributor/catalogue issue; other/not sure. Multiple tags prevent a wrong-strength-plus-symptoms case being treated solely as a refund.
5. **Identify the context without creating a barrier.** Account holders may select an order; guests can enter sale/receipt/order reference, date, store/branch, product and optional contact. Also allow “no receipt”, “not bought through MTK”, “reference unknown” and “merchant not listed”. POS references include tenant, branch and device-issued sale ID so offline identifiers do not collide. Do not reveal whether an arbitrary reference belongs to another customer.
6. **Collect minimum category fields.**
   - General: what happened, approximate date/time, store/seller/location if known, requested remedy and preferred safe contact/language.
   - Medicine safety: product label name, strength/unit, form, pack size, manufacturer, batch, expiry, suspected problem and whether anyone became unwell; each permits “unknown”. No diagnostic questionnaire as a condition of registration.
   - Financial: expected/charged amount and currency, payment mode, provider name, transaction reference and date; redact account/card detail. “I have already contacted provider/authority” plus optional reference avoids repeat filing.
   - Credentials/security: affected account/device/time, suspicious domain/message and whether exposure may still be ongoing; do not ask for a live password, OTP or exploit execution.
   - Internal fraud: branch/shift/document references, roles involved if known and confidential narrative. Do not send the report to an accused supervisor.
   - Catalogue: product/listing/version, field alleged wrong, screenshot or source and contributor if known; distinguish clinical identity/strength from spelling or packaging display.
7. **Private attachments.** Accept optional receipt/label/packaging photos and relevant correspondence. Explain acceptable types/limits in the UI; scan uploads and treat PDFs/images as untrusted. Use private storage, case-specific expiring access and authorization on every view/download; never public links. Allow text-only submission and later additions. Warn against unrelated patients' prescriptions or national IDs. Preserve a restricted original if justified; provide a redacted, metadata-minimized working copy for ordinary handling. An uploaded screenshot is evidence of a claim, not proof that a payment settled or a medicine is genuine.
8. **Identity and confidentiality choice.** Offer named contact, contact details hidden from seller, or anonymous submission without contact. Explain: anonymous reports can be assessed but may limit clarification, personal refund eligibility, appeal verification and follow-up. Use a generated recovery secret for anonymous status access, shown once; loss can prevent later access. “Confidential” means need-to-know, not an absolute secrecy guarantee against lawful disclosure or identification from transaction context. Restrict staff-whistleblower identity to an independent group; no retailer-visible reporter email/phone by default.
9. **Review and consent.** Preview category, facts, references and uploaded-file names; let users edit. Separate consent choices for contact, merchant sharing and optional external handoff. No preselected broad medical-data/government-sharing consent. Explain that legally required disclosure may use a different lawful basis, subject to legal validation. Do not require consent to unrelated processing.
10. **Submit durably and acknowledge.** Persist the case/evidence references before displaying a central receipt. Generate an opaque unique case ID and secure status link; send a minimally revealing SMS/email only if the user chose it. No medicine name, diagnosis or detailed allegation in notification previews. Acknowledge receipt, not truth, liability or successful external filing. State owner/team, applicable internal response target, published support coverage, next update and emergency caveat. Submission retries are idempotent, with the same central case when appropriate.
11. **Offline capture is visibly provisional.** A disconnected POS may store an encrypted minimal local report with a device-scoped provisional ID and receipt saying **“Saved on this device; MTK has not received it yet.”** Show pending-sync age; preserve and retry safely; attach the eventual central ID without losing the provisional reference. Do not display “MTK notified” or start a server response timer before server receipt. Put non-POS safety contact/external guidance on the receipt so the accused store or an unsynced device cannot be the only reporting path.
12. **Track, contribute and communicate.** Show understandable status, dated updates, missing information, safety guidance, remedy progress and next review. Allow private reply and additional evidence; separate original facts from new versions. Account recovery and case-link access must not expose another person's case; no public enumeration by sequential ticket IDs. A user may correct or withdraw an allegation, but MTK may retain a justified safety/security investigation with explanation.
13. **Resolution and appeal.** Provide findings as supported/not supported/inconclusive; the remedy and its actual execution status; reasons, evidence summary that does not expose others, external options and a simple appeal button. “No evidence found” is not “reporter lied”. Do not require a positive review, deletion of a government complaint or confidentiality waiver to receive an otherwise owed remedy. Offer an independent reviewer not involved in the original decision. Accept new material evidence after closure; the internal appeal process must not suggest legal time limits are paused.

#### B. Administrator case workspace and decision accountability

**Roles and ownership**

- Intake agent: register/categorize, redact and communicate; cannot declare a product counterfeit, approve own refund or permanently suspend a seller.
- Safety lead/qualified pharmacist: medicine-safety review, product identity/batch matching, clinical handoff and recall coordination; no diagnosis through the ticket tool.
- Security responder: privacy/account/system containment and forensic handling.
- Commerce/finance: delivery, charging, refund calculation and reconciliation; independent approver for execution.
- Trust & safety investigator: seller credentials, marketplace abuse, supplier/contributor fraud; conflict-of-interest declarations required.
- Legal/compliance owner: agency competence, lawful disclosure/reporting obligation, preservation and legal hold.
- Independent appeal reviewer: not the investigator, accused employee, involved merchant manager or original approver. Small pilot must nominate an alternate; “we are too small” is not independent review.

An agent can split a case into restricted linked subcases (e.g., refund, adverse event and credential compromise) while preserving a single customer-facing contact. Duplicate reports link to the same incident/batch without deleting each reporter's ticket or swallowing distinct evidence.

**Required queue fields**

Case ID; origin and central receipt time; local occurrence/device times and sync time separately; language/safe contact; reporter visibility choice; tenant/branch/seller/order/sale/product/batch/version links; tags; priority with reason; assigned owner and alternate; due/next-update times; actions/approvals; external-channel/referral status; evidence manifest; legal-hold flag; conflict flag; related cases/incident/recall; outcome and appeal history. Keep medical facts in a restricted compartment, not searchable general ticket summaries.

Provide queues for new/untriaged, safety, active security incidents, money disputes, licence checks, employee fraud, catalogue poisoning, overdue, external follow-up and appeals. Queue filters and exports must enforce tenant boundaries and permissions, not just hide UI rows.

**Lifecycle, with every transition audited**

`received -> triaged -> assigned/investigating -> awaiting information / awaiting merchant / external follow-up -> decision proposed -> approved where required -> remedy in progress -> resolved -> closed`

`resolved/closed -> appealed -> independent review -> upheld / changed -> remedy/closed`; `reopened` for materially new evidence, ongoing danger or failed remedy.

Separate action states:

- Safety: `suspected -> precautionary hold -> reviewed -> release / continued quarantine / recall action`.
- Seller: `unrestricted -> limited/reverification -> temporary suspension -> restored / terminated`, with reasons, approver, scope, review date and appeal.
- Refund: `requested -> assessed -> approved -> submitted to provider/cash desk -> pending -> confirmed / failed / reversed`.
- External route: `guidance offered -> user elected -> package prepared -> handed over -> acknowledged externally / no acknowledgement -> follow-up`.

Ticket closure must not automatically release stock, delete evidence, restore an account, mark a provider refund complete or say an authority “registered” a matter. Likewise, a submitted external complaint is not a decision on the merits.

**Suggested internal service objectives — NOT statutory limits or guarantees**

| Priority | Examples | Proposed human action/update target |
|---|---|---|
| P0 critical | Potential serious immediate health harm; active large-scale wrong-strength distribution; ongoing prescription-data exfiltration/account/payment compromise | Immediate automated receipt and safety notice; page on-call immediately; human triage target 15 minutes and containment decision target 1 hour; update at least every 4 hours while active |
| P1 high | Wrong strength/medicine or expired medicine without reported immediate serious harm; credible suspected counterfeit/licence forgery; repeated linked batch concerns; contained sensitive-data exposure | Human triage target 1 staffed hour, owner/safety decision target 4 staffed hours; update each staffed day |
| P2 commerce/fraud | Missing item, overcharge, refund or delivery dispute, unexplained stock/cash variance without immediate safety risk | Human triage target 1 business day; initial remedy/investigation plan target 3 business days; update every 2 business days |
| P3 service | Routine software/support/billing complaint without health, security or cash/stock integrity impact | Human response target 2 business days; plan/update target 5 business days |

Publish actual hours, timezone (Pakistan time), what “staffed” means and separate receipt/triage/resolution metrics. At-risk cases override category defaults. These are staffing-dependent objectives, not required Pakistani legal times. **P0 coverage cannot be advertised as 24/7 unless a tested on-call rota exists.** Do not launch marketplace safety exposure without a credible emergency escalation owner. Never pause P0 containment merely because the customer has not replied; log waits/reasons while elapsed age remains visible.

#### C. Evidence, privacy and retention

- Preserve original submitted artefacts with unique evidence IDs, received time, source/uploader, relation to case, content hash (e.g., SHA-256), media/type and immutable version identifier. Hashes detect later changes; they do not prove a source's identity or a statement's truth.
- Record each access, export, redaction, transfer, approval and deletion attempt: actor, role, case, time, purpose, result and destination where applicable. Audit administrator actions too; separate evidence custody and ordinary operational administration. Alert on bulk access/exports, access to one's own allegations and cross-tenant attempts.
- Keep originals encrypted and tightly restricted; derive redacted working copies with their own hashes and lineage. Do not overwrite earlier evidence when a user corrects a story or replaces a photo. Log source-device clock uncertainty and server receipt rather than treating offline timestamps as authoritative.
- Physical samples: ask users to preserve packaging/receipt when safe, not to mail, transport hazardous material, destroy it or return it into saleable stock. A qualified safety lead/authority should give case-specific sample instructions. If MTK/merchant takes custody, record seal/condition, batch/count, person/time/place, every handover and secure location.
- Minimize prescriptions, diagnoses, CNICs, full bank details and other people's data. Store prescription material separately from generic support and fraud features; expose only what a handler genuinely needs. Do not copy prescription text into chat notifications, broad internal search, training datasets or generic AI prompts.
- Define a documented retention schedule by record type and legal/contractual purpose before launch, with owner and review date. Do not invent one period for tax bills, prescriptions, drug-sale records, security logs and complaint evidence. A validated legal hold suspends normal deletion for the narrow relevant scope; record hold authority, review and release.
- Retain only what the legal/purpose basis justifies; implement controlled deletion/anonymization after expiry, covering replicas, derived files and backup lifecycle, with a deletion audit record. Explain limits to erasure during justified investigations/legal holds.
- Escalation package: factual summary; order/sale/product/batch references; minimal relevant exhibits; chronology; integrity manifest; prior channel references; specific question/action sought. Record user authorization or validated mandatory/legal basis, receiving entity and verified contact, exactly what was sent, who approved and the external acknowledgement. **Do not auto-send an entire prescription or raw database dump with every referral.**
- If agency reporting may be mandatory because of MTK's actual role, a seller/manufacturer's obligations or a security incident, route to legal/compliance promptly. Optional consent does not replace a legal duty, and a claimed duty does not justify unlimited sharing. Record the conclusion and basis rather than assume a generic obligation/deadline.

#### D. Fair containment, refunds, suspensions and recalls

- Allegations initiate assessment; neither a report count nor an AI risk score establishes guilt. No public “counterfeit seller/fraudster” label, permanent blacklisting, punitive forfeiture or retaliatory merchant punishment solely on unverified allegations.
- A credible health/security risk can justify a **proportionate, reversible precautionary hold** before full proof: scope to batch/listing/device/permission where possible, record evidence/rationale, designated approver and prompt review. A generic “temporarily unavailable” public state avoids making an unsupported accusation. Communicate necessary factual safety information without prejudging fault.
- Permanent seller action needs substantiated findings, conflict-free review, recorded policy basis and an appeal. Temporary urgent suspension may be initiated by the safety/security lead, but requires independent prompt review; the original urgent actor cannot approve a permanent outcome alone. Provide the merchant a meaningful opportunity to respond without revealing confidential complainant data.
- Refunds/credits: calculate against original bill, paid amount, earlier refunds and tax treatment; independent maker/checker approval above defined limits and for overrides. Case handlers cannot change beneficiaries and approve disbursement. Require additional review for a new payment destination; do not request OTPs. Use the original provider-supported method where feasible. COD cash refund requires named payee/authorized recipient, signed acknowledgement, cash-desk reconciliation and independent check.
- The case tool may record a request, not automatically move external money on a ticket, attachment, model recommendation or unverified webhook. Finance executes only under a valid, explicit approved process via the authorized provider; record provider references and verify actual result. Handle delayed/failed/reversed refunds honestly. Retain customer legal rights irrespective of an offered goodwill payment.
- Recall capability: qualified lead records authoritative notice/source or precautionary incident; match exact identity, strength/form, manufacturer and batch/expiry scope; block sale/dispatch and quarantine stock; identify suppliers, branches, orders and sale recipients; notify in minimally revealing terms with professional/authority guidance; record notification delivery and acknowledgements; reconcile quantities supplied, sold, on hand, quarantined, returned and disposed.
- Do not treat batch unknown as safe; review broader stock scope and uncertainty. Unsold quarantined stock and returned medicine remain unavailable until an authorized disposition, not an ordinary refund restock. A refund does not close the safety/recall incident.
- Record online/offline exposure: send signed recall/hold updates to devices, require acknowledgement and an updated safety version, list stale/unreachable devices, escalate to branch staff through an independent contact. Where urgent updates cannot reach a store, stop affected marketplace fulfilment and require operational contact; do not pretend a central flag can stop an already disconnected till instantly.
- Release/relist/reopen supply only after an authorized safety decision and applicable regulator/registration-holder directions, recording the evidence, quantities and any remaining follow-up. MTK should not unilaterally “clear” a batch based only on a merchant's assurance.

### Gaps

- Support coverage, staffing and qualified-pharmacist availability are not established. Targets must be approved against resources, safety policy and seller contracts before publication.
- A current legal analysis must determine data-controller/processor roles, cross-tenant and cross-border sharing, patient/prescription privacy, applicable cyber/security reporting duties, drug-sale recordkeeping, consumer remedies and lawful retention/holds. Do not describe a proposed privacy bill as enacted law without separate verification.
- Government forms differ and may demand more information than MTK's minimum intake. Do not force a user to provide all such data upfront or claim MTK anonymous reporting implies anonymous legal filing.
- Medical safety classification, official recall severity and clinical advice must remain with qualified people/authorities, not an automated language model.

## 3. What fraud controls, launch gates, metrics and acceptance tests are necessary?

### Takeaway

The main control problem is not just “detect suspicious buyers”: staff, merchants, customers, contributors and suppliers can collude, and offline execution can make retrospective cancellation impossible. Prioritize auditable identity/permission boundaries, payment reconciliation, stock/bill integrity, catalogue change control, reversible containment and independent review before adding algorithmic scoring.

### Cited Findings

- Punjab's drug-control operations explicitly cover point-of-sale/distribution inspection and drug-sale licensing, so seller credential verification must concern the actual premises/authorized activity rather than an MTK badge alone. [Punjab Operations Division](https://mss.pshealthpunjab.gov.pk/PublicHome/OperationsDivision).
- DRAP quality reporting requires exact product/batch context, while recall actions span supply-chain levels; a catalogue row alone is inadequate for batch-specific containment and traceability. [DRAP Product Quality Defects](https://www.dra.gov.pk/safety-information/safety-communication/safety-reporting/product-quality-defects/); [DRAP recall system](https://www.dra.gov.pk/safety-information/product-recalls/rapid-alert-system/).
- Official cybercrime-routing evidence supports NCCIA for suspected online fraud/identity theft rather than presenting a legacy FIA cyber form as the default. [APP report attributing the transfer statement to FIA](https://www.app.com.pk/domestic/national-cyber-crime-investigation-agency-becomes-independent-authority/); [NCCIA portal, official indexed evidence; fetch blocked](https://complaint.nccia.gov.pk/).
- Sunwai describes a financial-institution grievance path, not a general marketplace fraud guarantee or settlement instruction. [SBP Sunwai scope](https://sunwai.sbp.org.pk/about-us.html).

### Inferences

#### A. Fraud matrix — signals are leads, not findings of guilt

All rows below are recommended controls. Set thresholds from pilot evidence, document reasons and allow human review; do not equate shared addresses, shared phones or low connectivity with fraud.

| Threat / actors | Possible signals | Prevent | Detect / investigate | Respond |
|---|---|---|---|---|
| Customer payment screenshot, forged receipt, fake “paid” page | Screenshot not matched to provider ledger; wrong merchant/currency/amount; replayed transaction ID | Treat screenshots/SMS as unverified; authenticate provider events using that provider's documented signature/key scheme, raw-body rules and replay protection; bind payment to tenant/order/amount/currency/account | Independently reconcile through authenticated provider status/settlement records; deduplicate events and handle out-of-order states | Keep unpaid/pending until verified; investigate without exposing secrets; authorized provider dispute route; no refund on a screenshot |
| Spoofed/replayed payment webhook or integration compromise | Bad signature, duplicate event, stale timestamp, unexpected account or refund state | Server-side key management and rotation; least privilege; provider-specific verification, idempotency and order-state rules; IP filtering only a supplementary control | Verify real ledger/settlement and alert on impossible transitions, mismatches and key use anomalies | Isolate integration; revoke compromised keys; preserve events; reconcile every impacted payment before release |
| Fake/duplicate COD orders; customer/merchant delivery collusion | Unusual order velocity; repeated failed deliveries; duplicate basket/address/contact within a short period; fabricated delivery confirmations | Idempotent order submission, proportionate contact confirmation, transparent COD limits and cancellable-before-dispatch workflow; accessible manual path | Review dispatch, route and delivery evidence; distinguish retry/household/shared-number orders from abuse; aggregate reason-coded failures | Rate-limit or ask confirmation rather than automatic permanent ban; release reserved stock on genuine cancellation; route suspected collusion to independent review |
| Phishing, scam support messages, credential theft/account takeover | New device plus sensitive changes, repeated recovery attempts, suspicious links or unusual sessions | MFA for staff/admin/sensitive seller actions, secure recovery, verified support identity, no OTP/password collection; confirm payee changes out of band using known contacts | Session/admin audit and anomalous access alerts; verify user identity proportionately, not by requesting secrets | Revoke sessions/tokens, secure recovery, freeze risky future actions, notify affected parties minimally; contact provider/NCCIA as appropriate; no promised recovery |
| Unauthorized offline operator, stolen till/device, stale privileges | Operations after role/device expiry, clock rollback, cross-branch usage, unusual override volume | Signed tenant/branch/device-scoped role grants with short bounded validity; encrypted local storage, local user lock, signed catalogue/safety versions and per-role value/quantity limits | Record actor/device/grant/version on each event; detect sequence gaps, unexpected signing keys and stale grants at sync | Revoke future access when online, isolate device, review queued events; do not silently erase physically completed bills or pretend remote revocation was instant offline |
| Cash theft, fraudulent discount, void/return/refund; operator/customer collusion | Till shortage; end-of-shift void spikes; large discounts; refunds to linked/new beneficiaries | Individual logins, shift opening/closing cash, approval thresholds, reason codes; maker/checker refunds and cash drops | Reconcile expected cash versus independent count, receipts, refunds and deposits; compare comparable shifts, not nationality | Restrict risky permissions provisionally; preserve journal; independent HR/legal review and proportionate action; restore innocent operators |
| Stock diversion, counterfeit substitution, customer/merchant/operator collusion | Repeated stock variances, returned-pack identity mismatch, sales without procurement trail, sold recalled stock | Batch/expiry receiving, stock reservations, restricted adjustments, non-saleable returns quarantine; controlled transfer receiving acknowledgements | Independent cycle counts, supplier-to-sale batch reconciliation, complaint clusters and adjustment/return review | Quarantine specific stock, investigate custody and reconcile; notify safety lead/authority where appropriate; no automatic restock of returned medicine |
| Offline double selling or collusive over-allocation | Combined synced sales exceed assigned stock; same allocation consumed on several devices | Device/branch stock allocations or a single-writer rule; bounded offline reservation/quantity authority; marketplace promise only from centrally unreserved eligible stock | Immutable event IDs, per-device sequences and allocation balances; explicit conflict queue rather than last-write-wins | Stop new affected promises, reconcile physical stock, contact affected customers with real remedies; record correcting events without erasing past sales |
| Seller identity, pharmacist/store licence fraud | Licence reused at unrelated premises, altered certificate, unverified professional, expired authorization | Verify entity, premises licence/class, responsible person's role and professional registration with actual issuing authority; document expiry/recheck | Reverification on material address/ownership/credential changes; complaint-driven checks with source evidence | Proportionate fulfilment/listing hold while verifying; recorded seller response and independent appeal; no unsupported public criminal accusation |
| Supplier invoice fraud, fictitious vendor, inflated cost or false batch; merchant/operator/supplier collusion | Duplicate invoice, changed supplier account, unmatched quantities, inconsistent batch/manufacturer/price | Vendor approval independent of buying; match purchase order, invoice and physically received batch/quantity; known-contact confirmation of bank changes | Duplicate/near-duplicate invoice review; reconcile payables, receiving, credit notes and supplier confirmation | Hold unapproved payment request; quarantine uncertain stock; independent financial/safety investigation; preserve original documents and legitimate obligations |
| Contributor catalogue poisoning; compromised reviewer or contributor/merchant collusion | Strength/unit/form/manufacturer/registration changed; identifier reuse; coordinated approvals; new source contradicts trusted evidence | Contributions enter staging, never directly override approved clinical identity; field-level provenance; independent qualified maker/checker for safety-critical fields; contributor cannot approve own edits | Version diff, normalized identity validation, source review, outlier/approval-pattern monitoring; no AI-only acceptance | Freeze affected contributions/listings, restore last approved version with audit, revoke compromised rights, trace exposed orders/labels and open safety incident; rollback alone is not patient remediation |
| False complaints, extortion, retaliatory merchant action or manipulated reviews | Coordinated repeat allegations, demands linked to reviews, seller attempts to identify reporter | Confidential intake, no refund-for-review deletion, anti-retaliation policy and independent owner | Examine evidence and real relationships; deduplicate without dropping separate safety claims | Review allegations on merits; protect reporter; limit abusive contact proportionately without blocking legitimate safety reporting or punishing seller solely for allegations |

**Fairness constraints:** Do not use nationality, ethnicity, religion, language, gender or inferred proxies as fraud criteria. Geography may be needed for delivery feasibility or legal jurisdiction, not a blanket “people from this area are fraudsters” score. Shared IP/phone/address is not enough to ban a household, clinic or low-connectivity store. Keep reason codes, human overrides and appeal outcomes; measure false positives and accessibility impacts without unnecessarily collecting sensitive demographic data.

#### B. Offline bills and reconciliation — physically completed means a historical fact

1. A sale handed over/paid offline is retained as an append-only business event with tenant, branch, actor/device, local sequence, bill ID, items, exact strength/form, batch/expiry where applicable, price/tax/discount, payment claim and catalogue/permission version. Record what actually occurred, including missing/uncertain data.
2. Device signatures and sequences help establish integrity and origin, not truth if a device/user is compromised. Preserve server receipt and device-clock confidence; investigate missing sequences, duplicate IDs and conflicting allocation use.
3. Sync accepts a historical record into an explicit reconciliation state even if policy, licence, stock or price has changed. A “not authorized for future sales” result must not delete the real sale, conceal revenue or free the same stock again.
4. Corrections use linked reversal/credit/return/payment-adjustment entries, appropriate approvals and a visible reason. Do not silently edit original quantity, batch, total, payer, sale time or cashier. Tax/legal accounting treatment must be professionally validated.
5. Separate “sale physically completed”, “stock movement reconciled”, “cash counted”, “digital payment confirmed” and “compliance exception resolved”. A screenshot or offline assertion cannot change the provider-confirmed payment state.
6. Duplicate sync is idempotent. A contradictory bill opens a reconciliation case; do not apply “last write wins” to money, clinical identity or inventory. Preserve conflicts and give staff an actionable resolution queue.
7. Apply bounded offline authority: device stock allocation, time/quantity/value limits, narrow roles, minimum required safety/catalogue versions and approval restrictions. A device with stale recall data or expired authority must stop the affected new transactions or invoke an explicitly governed safe manual process; it must not claim current clearance while disconnected.
8. Revocation cannot retroactively prevent an already completed offline action. Keep the action, contain future risk, reconcile stock/cash and investigate independently. On reconnection, apply valid revocations/holds before allowing new marketplace fulfilment; keep affected historical transactions reviewable.

#### C. Catalogue fraud handling and medicine identity

- Maintain separate records for product master/approved identity, merchant listing/price, supplier item, physical batch/expiry and stock unit. An approved general product master is not proof that a specific pack/batch is genuine or that a seller is licensed.
- Clinical identity changes (ingredient, strength, concentration/unit, form, route where captured, manufacturer, registration identity) require qualified independent review. Do not merge visually similar names or convert units by AI suggestion alone.
- Record who proposed, reviewed and approved each field, evidence source/date and previous/new version. Block self-approval and review by a conflicted merchant/contributor. A compromised reviewer is part of the threat model: high-impact changes require an additional independent reviewer or bounded approval scope.
- Rollback publishes a new approved version pointing to the prior safe content; retain the poisoned version, diff and audit rather than erase history. Revalidate caches/search/offline devices and block use of safety-invalid versions.
- Trace every order, receipt/label, recommendation surface and offline sale that used the faulty version. Review whether a customer got the wrong product/strength, then link notices, refunds and safety/authority handoffs to that exposure. A corrected catalogue does not undo a dispensed medicine.

#### D. Pilot and marketplace launch gates

**Offline POS pilot minimum, before live use**

- Tested private English/Urdu complaint intake and guest/no-receipt path; real central safety queue, named owner/alternate and published coverage.
- Distinct wrong-strength/expired/counterfeit/adverse-event/security triage and safe urgent-care notices; no clinical AI.
- Opaque case/status identifiers, access isolation, restricted evidence, access log, version history and retention/hold policy.
- Immutable offline bills, bounded roles and device stock authority; cash/payment/stock reconciliation; maker/checker adjustments/refunds and visible sync-pending complaints.
- A basic batch hold/recall drill with at least one unreachable device and an independent operational contact.

**Additional non-negotiable gate before marketplace trading**

- Competent-authority verification for sellers/premises/credentials and recheck process; jurisdiction-specific consumer/medicine/financial guidance reviewed.
- Audited seller limitation/suspension/restoration workflow with reasons, safety override, independent review and appeal, not an unaudited admin toggle.
- End-to-end product/batch recall and purchaser-notification workflow, returns quarantine, stock/recipient reconciliation and authorized closure; drill successful with offline branches.
- Staffed escalation/on-call policy proportionate to marketed availability; a safety case cannot wait behind ordinary support or be handled solely by the accused merchant.
- Payment integration verified against the selected provider's current documentation and authorization; replay-safe events, settlement reconciliation and authorized independent refund execution. No external money movement driven solely by tickets/AI/screenshots.
- Staged, source-backed catalogue contributions, independent review of safety-critical edits, version rollback and exposure tracing.
- Security incident runbook and legal review for current disclosure/reporting duties; least-privilege complaint access and secure external evidence handoff.

Do not substitute a “report abuse” button, general WhatsApp inbox, seller star rating or disclaimer for these operating capabilities. If these gates cannot be staffed/tested, defer marketplace launch or narrow it to a clearly governed non-transactional pilot rather than imply safety capabilities exist.

#### E. Metrics: useful denominators and non-perverse incentives

- Intake: completion/abandonment, failed submissions, guest/no-reference success, Urdu/English accessibility success, duplicate retry rate and offline provisional-to-central receipt age.
- Timeliness: receipt-to-human-triage and first containment (P50/P95 plus maxima), oldest untriaged P0/P1, updates overdue, time to independent appeal; show staffed and elapsed time separately.
- Safety: wrong-product/strength/expired complaints per 1,000 dispensed lines, related-batch clusters, time to quarantine, affected units/recipients identified versus total/unknown, unreachable devices, notification delivery/acknowledgement and disposition reconciliation. Low complaint counts alone are not success; suppression and failed intake can lower them.
- Quality/fairness: substantiated/unsubstantiated/inconclusive cases, independent appeal overturn rate, restored sellers, precautionary hold age, false-positive review samples, anti-retaliation reports and reopens. Do not reward “fast closure” at the expense of safety or unresolved remedies.
- Payments: unmatched/duplicate/replayed events, settlement discrepancies, refund approval-to-confirmation, failed/double refunds, provider dispute outcomes and fraud loss per completed order/payment.
- Offline/operations: reconciliation backlog/age, cash and batch-stock variances, stale grants/safety versions, duplicate sync and catalogue-induced exposure.
- Privacy/evidence: unauthorized access attempts, sensitive-data leakage, completeness of approval/access/evidence manifests, legal-hold coverage, retention exceptions and unnecessary medical-data collection.
- Segment by channel, merchant, branch, issue, language and connectivity with access and small-cell suppression. Do not publish patient-identifying or commercially accusatory league tables based on allegations.

#### F. Acceptance cases — release tests, not statutory checklists

| Scenario | Required observable result |
|---|---|
| Guest reports wrong strength with no receipt/batch and says someone is seriously unwell | Submission allowed; urgent professional/emergency notice immediate; P0 assessment and qualified safety owner; no dose advice or demand to await support; quality and adverse-event options explained separately |
| A product looks suspicious but nobody used it | Quality/suspected-counterfeit case, private precautionary assessment; no invented adverse event and no automatic public “counterfeit” label |
| Symptoms follow use but pack appears normal | Adverse-event route available without proving defect/causality; no automatic assertion that manufacturer caused harm |
| Caller seeks a refund for a late COD delivery | Commerce handling; no automatic Sunwai or NCCIA filing; consumer route offered only with jurisdiction guidance |
| A bank/card/wallet payment is unauthorized | Known-provider fraud contact guidance immediate; NCCIA where suspected cybercrime; Sunwai scope/eligibility explained; no promise that MTK can reverse payment |
| User supplies only a screenshot of payment | “Claimed/unverified” recorded; no paid state, dispatch or refund until appropriate provider verification/reconciliation |
| Provider sends forged, replayed, out-of-order or wrong-tenant event | No unauthorized ledger transition or duplicate fulfilment/refund; evidence and alert retained; valid eventual provider result reconciled |
| Same household repeats a COD checkout after network failure | Idempotent genuine retry or manual clarification; no nationality/area-based ban or false extra stock reservation |
| Reporter requests seller confidentiality or reports their manager | Accused party cannot see identity/private attachments or close the case; independent routing; limitations explained |
| Anonymous reporter loses recovery secret | Report remains assessable; staff do not leak case data to an unverified claimant; honest explanation of access/follow-up limits |
| Urdu-only low-bandwidth user cannot upload a photo | RTL/text-only accessible submission works; no forced prescription/image upload; acknowledgement understandable in Urdu |
| Receipt QR/reference belongs to a different tenant/customer | No personal-data/order enumeration; appropriate authenticated/authorized access or generic response |
| Complaint is created on disconnected POS and synced twice | Clear provisional receipt, then one central case ID; evidence retained and sync age visible; no false central acknowledgement while offline |
| Completed offline bill violates newly synced price/role/stock rule | Original completed sale remains; exception/reconciliation opened; linked approved correction, not deletion or retrospective fiction |
| Two offline devices consume the same stock allocation or have sequence gaps | Conflict detected; future affected selling contained; physical count/reconciliation; no silent overwrite/negative-stock concealment |
| Recall arrives while a branch is disconnected | Central sale/fulfilment block, stale-device register and independent branch escalation; reconnected device applies hold before affected new sale; no claimed instant offline block |
| Medicine is returned for a refund | Refunding and stock disposition are separate; returned pack stays quarantined, not silently restocked |
| Seller is accused of forged licence but evidence is inconclusive | Proportionate reasoned time-reviewed verification hold if justified; no permanent punitive/public finding solely on accusation; seller can respond and appeal independently |
| Cashier initiates refund then changes beneficiary | Independent approval and secure verification required; cashier cannot execute/approve own change; provider/cash result reconciled |
| Supplier changes bank account alongside a duplicate invoice | Payment request held for known-contact verification and document matching; no automatic vendor disbursement |
| Contributor changes “5 mg” to “50 mg” and approves through a linked account | Clinical identity edit stays staged or is independently blocked/reviewed; source/provenance/relationship check; no self-approved production change |
| Poisoned catalogue version already reached receipts and offline devices | Version rollback with history plus exposed-sale tracing, safety incident and device remediation; correction alone cannot close case |
| Prescription image has unrelated patients' information and malicious metadata/file content | Restricted/quarantined original if justified; safe redacted working copy; no public URL, broad search indexing or general AI upload |
| Authority requests all prescriptions in a tenant while investigating one batch | Legal authority and scope checked; proportionate authorized disclosure and access/transfer manifest; no blanket auto-export |
| Complainant withdraws but credible batch danger persists | User withdrawal recorded; justified safety case remains under review; no deletion/release merely due to withdrawal |
| Refund completes but patient-safety facts remain unresolved | Commerce remedy updated; linked safety/recall case remains active with qualified owner |
| User clicks an external reporting card | Explicit external-service/own-submission notice; no false government case ID; store external acknowledgement only when actually provided/received |
| Retention expiry occurs during legal hold | Relevant evidence retained with auditable hold; unrelated expired data handled under schedule; deletion resumes only after authorized hold release |
| Original decision is appealed | Reviewer is demonstrably independent; reasons and changed/upheld outcome recorded; no positive-review requirement or retaliation |

### Gaps

- No actual provider or implementation has been selected; signature algorithms, retry windows, event semantics and refund APIs must be taken from the provider's current documentation, not guessed from a generic payment example.
- Offline grant duration, stock/value limits, quarantine authority, approval thresholds and fraud alert cutoffs require a threat model, pilot data and qualified operator input. No threshold in this note should be represented as a legal limit.
- Appropriate safety staffing, insurer/contract terms, lawful worker investigation, customer notifications, recall sample handling and professional/licensing verification must be resolved before production. Government reporting and preservation duties depend on facts and MTK's real regulated/commercial role.
- These are proposed acceptance tests; none was executed. Planning-only research does not certify MTK compliance, security, clinical safety or production readiness.
