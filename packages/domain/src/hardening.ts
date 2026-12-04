import type { Paisa } from "./money";

// ---------------------------------------------------------------------------
// CSV import dry run (Master §5 "Import and training" gate; Module 15)
// ---------------------------------------------------------------------------

/** Minimal RFC-4180 CSV parser: quotes, escaped quotes, commas/newlines in quotes. Values stay strings (leading zeros kept). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

export interface ImportRowError { row: number; column?: string; message: string }

export interface OpeningStockRow {
  code: string;
  brand: string;
  strength: string;
  batch: string;
  expiry: string;
  quantity: number;
  unitCost: Paisa;
}

export interface DryRun<T> {
  accepted: T[];
  errors: ImportRowError[];
  duplicates: { row: number; key: string; firstRow: number }[];
  /** Every input row is accounted for: accepted + rows with errors (+ duplicate rows). */
  totalRows: number;
}

export const OPENING_STOCK_COLUMNS = ["code", "brand", "strength", "batch", "expiry", "quantity", "unit_cost_pkr"] as const;

/**
 * Validate an opening-stock CSV WITHOUT importing anything.
 * Codes keep leading zeros; expiry must be YYYY-MM-DD or MM/YYYY; nothing is guessed.
 */
export function dryRunOpeningStock(csv: string): DryRun<OpeningStockRow> {
  const [header, ...rows] = parseCsv(csv);
  const errors: ImportRowError[] = [];
  const accepted: OpeningStockRow[] = [];
  const duplicates: DryRun<OpeningStockRow>["duplicates"] = [];
  if (!header) return { accepted, errors: [{ row: 1, message: "file is empty" }], duplicates, totalRows: 0 };
  const cols = header.map((h) => h.trim().toLowerCase());
  const missing = OPENING_STOCK_COLUMNS.filter((c) => !cols.includes(c));
  if (missing.length) return { accepted, errors: [{ row: 1, message: `missing columns: ${missing.join(", ")}` }], duplicates, totalRows: rows.length };

  const seen = new Map<string, number>();
  rows.forEach((cells, i) => {
    const rowNo = i + 2;
    const get = (c: string) => (cells[cols.indexOf(c)] ?? "").trim();
    const rowErrors: ImportRowError[] = [];
    const code = get("code");
    if (!/^\d{6,14}$|^[A-Z0-9-]{3,20}$/i.test(code)) rowErrors.push({ row: rowNo, column: "code", message: "code must be a barcode (6–14 digits) or local code" });
    const brand = get("brand");
    if (!brand) rowErrors.push({ row: rowNo, column: "brand", message: "brand is required" });
    const strength = get("strength");
    if (!/\d/.test(strength)) rowErrors.push({ row: rowNo, column: "strength", message: "strength must include a number and unit, e.g. 500 mg" });
    const batch = get("batch").toUpperCase();
    if (!batch) rowErrors.push({ row: rowNo, column: "batch", message: "batch is required" });
    let expiry = get("expiry");
    const mm = /^(\d{1,2})\/(\d{4})$/.exec(expiry);
    if (mm) {
      const last = new Date(Date.UTC(Number(mm[2]), Number(mm[1]), 0)).getUTCDate();
      expiry = `${mm[2]}-${mm[1]!.padStart(2, "0")}-${String(last).padStart(2, "0")}`;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || Number.isNaN(Date.parse(expiry))) rowErrors.push({ row: rowNo, column: "expiry", message: "expiry must be YYYY-MM-DD or MM/YYYY" });
    const quantity = Number(get("quantity"));
    if (!Number.isSafeInteger(quantity) || quantity < 0) rowErrors.push({ row: rowNo, column: "quantity", message: "quantity must be a whole number ≥ 0" });
    const costText = get("unit_cost_pkr");
    const costMatch = /^(\d+)(?:\.(\d{1,2}))?$/.exec(costText);
    if (!costMatch) rowErrors.push({ row: rowNo, column: "unit_cost_pkr", message: "unit cost must be a PKR amount like 12.50" });

    if (rowErrors.length) { errors.push(...rowErrors); return; }
    const key = `${code}|${batch}`;
    if (seen.has(key)) { duplicates.push({ row: rowNo, key, firstRow: seen.get(key)! }); return; }
    seen.set(key, rowNo);
    accepted.push({ code, brand, strength, batch, expiry, quantity, unitCost: Number(costMatch![1]) * 100 + Number((costMatch![2] ?? "").padEnd(2, "0")) });
  });
  return { accepted, errors, duplicates, totalRows: rows.length };
}

// ---------------------------------------------------------------------------
// Supplier aging and credit recovery (Phase 3)
// ---------------------------------------------------------------------------

export interface SupplierEntry {
  kind: "invoice" | "payment" | "credit_expected" | "credit_received";
  amount: Paisa;
  at: string;
}

export interface SupplierPosition {
  /** What we owe the supplier: invoices − payments − credits received. */
  payable: Paisa;
  /** Credit the supplier owes us and has not yet given. */
  creditOutstanding: Paisa;
  /** Age in days of the oldest still-unrecovered expected credit (FIFO). */
  oldestCreditDays: number | null;
  bucket: "none" | "0-30" | "31-60" | "61-90" | "90+";
}

export function supplierPosition(entries: readonly SupplierEntry[], today: string): SupplierPosition {
  const sum = (k: SupplierEntry["kind"]) => entries.filter((e) => e.kind === k).reduce((a, e) => a + e.amount, 0);
  const received = sum("credit_received");
  const payable = sum("invoice") - sum("payment") - received;
  const creditOutstanding = Math.max(0, sum("credit_expected") - received);
  let left = received;
  let oldestCreditDays: number | null = null;
  for (const e of entries.filter((x) => x.kind === "credit_expected").sort((a, b) => a.at.localeCompare(b.at))) {
    if (left >= e.amount) { left -= e.amount; continue; }
    oldestCreditDays = Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${e.at.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
    break;
  }
  const d = oldestCreditDays;
  const bucket = d === null ? "none" : d <= 30 ? "0-30" : d <= 60 ? "31-60" : d <= 90 ? "61-90" : "90+";
  return { payable, creditOutstanding, oldestCreditDays, bucket };
}

// ---------------------------------------------------------------------------
// Device health alerts (Phase 3 alerting)
// ---------------------------------------------------------------------------

export interface DeviceHealth {
  deviceId: string;
  name: string;
  lastSeenAt: string | null;
  pendingCount: number;
  oldestPendingAt: string | null;
  rejectedCount: number;
  storageFreeMb: number | null;
  appVersion: string | null;
}

export type DeviceAlert =
  | { deviceId: string; level: "critical" | "warning"; kind: "silent_with_pending" | "sync_lag" | "rejected_bills" | "low_storage" | "outdated_app" | "never_seen"; message: string };

/** Proposed thresholds (Master §5 targets); tune after the pilot. */
export const HEALTH_THRESHOLDS = { syncLagMinutes: 30, silentMinutes: 60, lowStorageMb: 200 } as const;

export function deviceAlerts(d: DeviceHealth, now: Date, currentVersion: string | null): DeviceAlert[] {
  const alerts: DeviceAlert[] = [];
  const mins = (iso: string | null) => (iso ? (now.getTime() - Date.parse(iso)) / 60_000 : Infinity);
  if (!d.lastSeenAt) alerts.push({ deviceId: d.deviceId, level: "warning", kind: "never_seen", message: `${d.name} has never reported in` });
  else if (d.pendingCount > 0 && mins(d.lastSeenAt) > HEALTH_THRESHOLDS.silentMinutes) {
    alerts.push({ deviceId: d.deviceId, level: "critical", kind: "silent_with_pending", message: `${d.name} is silent with ${d.pendingCount} unsynced bill(s) — call the branch` });
  }
  if (d.pendingCount > 0 && mins(d.oldestPendingAt) > HEALTH_THRESHOLDS.syncLagMinutes) {
    alerts.push({ deviceId: d.deviceId, level: "warning", kind: "sync_lag", message: `${d.name}: oldest unsynced bill is ${Math.round(mins(d.oldestPendingAt))} min old` });
  }
  if (d.rejectedCount > 0) alerts.push({ deviceId: d.deviceId, level: "warning", kind: "rejected_bills", message: `${d.name}: ${d.rejectedCount} operation(s) need review` });
  if (d.storageFreeMb !== null && d.storageFreeMb < HEALTH_THRESHOLDS.lowStorageMb) {
    alerts.push({ deviceId: d.deviceId, level: "critical", kind: "low_storage", message: `${d.name}: only ${d.storageFreeMb} MB free — bills may fail to save` });
  }
  if (currentVersion && d.appVersion && d.appVersion !== currentVersion) {
    alerts.push({ deviceId: d.deviceId, level: "warning", kind: "outdated_app", message: `${d.name} runs ${d.appVersion}; current is ${currentVersion}` });
  }
  return alerts;
}
