# Migration package: moving a pharmacy onto MTK Meds

## Templates
| File | Used for | Checked by |
|---|---|---|
| `opening_stock.csv` | Opening stock per batch | Counter app → **Setup → Opening stock: dry run** (`dryRunOpeningStock`; checked in the browser, nothing uploaded). There is no bulk import yet: enter the checked rows through **Receive** (the owner checklist counts receipts and count adjustments as opening stock) |

Rules for `opening_stock.csv` (UTF-8, comma-separated, first row = header):
- `code` — barcode (6–14 digits) or local code. Save the column as **text** in Excel so leading zeros stay.
- `brand`, `strength` — exactly as on the pack, e.g. `500 mg`, `125 mg/5 ml`.
- `batch` — as printed. `expiry` — `YYYY-MM-DD` or `MM/YYYY` (end of month is used).
- `quantity` — whole sellable units on hand. `unit_cost_pkr` — cost per unit, e.g. `12.50`.
- One row per code + batch. Duplicates are reported, never merged silently.

The example rows are fictional; delete them before filling in.

## Go-live checklist (per store)
1. [ ] Owner and pharmacist named; roles created; devices enrolled (Setup ends in "Ready for offline billing").
2. [ ] Opening stock filled in the template; dry run shows **0 errors, 0 duplicates**; row count matches the shelf count sheet.
3. [ ] Supplier list and opening supplier balances entered; khata customers and opening balances entered.
4. [ ] Owner **and** pharmacist sign the opening stock and balances printout.
5. [ ] Recovery passphrase chosen and written down in the pharmacy safe; one recovery export tested.
6. [ ] Every operator passes the critical-scenario test (scan, look-alike block, hold, return, shift close).
7. [ ] Two supervised, reconciled days before unattended use.
8. [ ] Support hours and on-call number given to the owner ([support runbook](../../docs/runbooks/support.md)).

Training video in Urdu: not yet recorded — needs the pilot store and a final UI.
