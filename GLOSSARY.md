# MTK Meds — Glossary

Shared vocabulary for product, engineering, design and pharmacy staff. Index: [README](README.md).

The Urdu labels are **draft UI candidates**. A native Urdu reviewer and the pharmacist must approve them before release (see [README conventions](README.md#documentation-conventions)).

## Pharmacy and inventory

| Term | Meaning in MTK | Urdu (draft) |
|---|---|---|
| **Medicine identity** | Ingredient(s) + exact strength/concentration + dosage form. It carries no brand or pack | دوا کی شناخت |
| **Trade pack** | A marketed brand from a manufacturer, in a specific pack (e.g. a box of 10 strips × 10 tablets), with its GTIN or local code | پیک |
| **Sale unit** | The unit actually sold: box, strip or tablet. Conversions are versioned and snapshotted at sale time | فروخت کی اکائی |
| **Batch / lot** | The manufacturer's batch number plus its expiry. Stock, cost and recalls are tracked per lot | بیچ |
| **FEFO** | *First Expiry, First Out.* Proposes the earliest-expiring **eligible** batch. It does not set the accounting cost method | پہلے ختم ہونے والا پہلے |
| **Quarantine** | Stock that cannot be sold until an authorized person decides what happens to it (returns, recalls, disputes) | قرنطینہ |
| **Hold** | A targeted, reversible block on specific stock or listings while a safety question is open | روک |
| **Bonus stock** | Free goods from a supplier. They lower the effective unit cost and are never booked as revenue | بونس |
| **Supplier credit** | Money the supplier owes for returns or claims. Tracked as expected → received → unresolved | سپلائر کریڈٹ |
| **Blind count** | A stock count where staff cannot see the expected quantity | |
| **MRP** | Maximum Retail Price as printed or notified. Evidence only: it is not automatically the selling price or a ceiling for every pack | زیادہ سے زیادہ قیمت |
| **Recall** | A regulator or manufacturer withdrawing specific batches. It closes only after physical reconciliation | واپسی (ریکال) |
| **Rx** | Prescription | نسخہ |

## Regulators and bodies (Pakistan)

| Term | Meaning |
|---|---|
| **DRAP** | Drug Regulatory Authority of Pakistan: registration, pricing, recalls, safety reporting |
| **Provincial drug rules** | Pharmacy and medical-store licensing is provincial. The Punjab rules are an example, not a national template |
| **FBR** | Federal Board of Revenue. **Tier-1 POS integration** and **digital/e-invoicing** are separate regimes |
| **SBP / Raast** | State Bank of Pakistan / its instant-payment system. Accessed only through authorized providers |
| **NCCIA** | National Cyber Crime Investigation Agency (the cybercrime referral route) |
| **SBP Sunwai** | SBP complaint portal for eligible bank, MFB and DFI complaints |
| **MoITT** | Ministry of IT & Telecom (the draft data-protection bill) |

## Identifiers and data

| Term | Meaning |
|---|---|
| **GTIN** | GS1 Global Trade Item Number on the barcode. It identifies a trade item, **not** the authenticity of the box in hand |
| **Local code** | An MTK- or store-assigned code for a unit with no GTIN (e.g. a single strip) |
| **Rights ledger** | A signed record of each data or image source: origin, licence, permitted uses, attribution, exit obligations |
| **Data steward** | The person accountable for catalogue sources, imports and reconciliation |
| **ODbL / DbCL / CC BY-SA** | Open-data licences (Open Food/Beauty Facts) with attribution and share-alike duties |

## Architecture and offline

| Term | Meaning |
|---|---|
| **PWA** | Progressive Web App: installable browser software. Install and offline capability differ by OS and browser |
| **Tenant** | One pharmacy business (organization). It contains branches, users, memberships and registers |
| **RLS** | PostgreSQL Row-Level Security. Supabase service-role keys bypass it and must never reach clients |
| **Outbox** | A durable local queue of operations, written in the same transaction as the sale |
| **Operation ID / idempotency** | A globally unique ID per operation. Sending it again returns the original result and never creates a duplicate |
| **Dead-letter queue** | Rejected operations held for human review instead of being dropped |
| **Movement ledger** | Append-only stock movements. Balances are derived from it. Nothing is overwritten |
| **Deficit reconciliation** | How a valid offline sale that exceeds server stock is posted once and then investigated |
| **Recovery export** | An encrypted local copy of unsynced operations that can be replayed idempotently. A CSV report is not one |
| **Keyboard-wedge scanner** | A USB scanner that types like a keyboard. It is not WebUSB |
| **Print bridge** | A signed local helper for silent receipt printing and cash-drawer pulses |
| **RPO / RTO** | Recovery Point / Time Objective: maximum data loss and maximum downtime after a cloud restore |
| **p95** | The 95th-percentile measurement. 95% of samples are at or below this value |
| **ATP** | Available-to-promise: the stock that can safely be shown as available online |

## Product, commerce and design

| Term | Meaning |
|---|---|
| **Surface** | One user-facing app: marketplace, staff POS, owner companion, admin, delivery |
| **Clinical Precision / Calm Care / Operations** | The three design modes: fast counter, calm customer, evidence-led owner and admin |
| **Serviceability** | Whether a pharmacy can actually serve the customer (licence scope, hours, area, fresh stock). This is more than distance |
| **Quote** | A pharmacist-reviewed offer for a prescription request, with items, changes, fees and total. Acceptance is not permission to dispense |
| **COD** | Cash on delivery. It stays a courier receivable until remitted |
| **Contribution** | Revenue minus variable costs per store or per placed order, before fixed costs |
| **Branch-day (reconciled)** | One branch completing cash and stock reconciliation for one day. This is the north-star unit |
| **Release gate** | A tested pass/fail condition that must hold before a scope expands |
| **P0 / P1 / P2** | Mandatory for the release / operational depth after proof / expansion that needs evidence |
