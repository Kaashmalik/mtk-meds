"use client";

import { useState } from "react";
import { dryRunOpeningStock, formatPKR, type DryRun, type OpeningStockRow } from "@mtk/domain";
import { Notice } from "@/components/ui";

const MAX_BYTES = 5 * 1024 * 1024;
const PREVIEW_ROWS = 25;

/**
 * Opening-stock dry run (templates/import). Runs entirely in the browser: the file is read and checked
 * on this computer, nothing is uploaded or posted. The printout is what the owner and pharmacist sign.
 */
export function ImportDryRun() {
  const [result, setResult] = useState<(DryRun<OpeningStockRow> & { file: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function check(f: File | undefined) {
    setResult(null);
    setError(null);
    if (!f) return;
    if (f.size > MAX_BYTES) { setError("This file is larger than 5 MB. Split it into smaller files."); return; }
    if (!/\.csv$/i.test(f.name)) { setError("Choose a .csv file. In Excel: File → Save As → CSV UTF-8."); return; }
    // Excel adds a byte-order mark to "CSV UTF-8": strip it so the first column name is read correctly.
    const text = (await f.text()).replace(/^﻿/, "");
    setResult({ ...dryRunOpeningStock(text), file: f.name });
  }

  const units = result?.accepted.reduce((n, r) => n + r.quantity, 0) ?? 0;
  const value = result?.accepted.reduce((n, r) => n + r.quantity * r.unitCost, 0) ?? 0;
  const clean = result !== null && result.errors.length === 0 && result.duplicates.length === 0 && result.totalRows > 0;

  return (
    <div className="stack import-dry-run">
      <h2>Opening stock: dry run</h2>
      <p className="muted">
        Check a filled-in <code>opening_stock.csv</code> before the stock is entered. The file is checked on this computer
        only; nothing is saved or sent. Enter the stock through Receive only when the result shows 0 errors and
        0 duplicates, and the owner and pharmacist have signed the printout.
      </p>
      <label className="btn" style={{ textAlign: "center" }}>
        Choose opening_stock.csv… <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => void check(e.target.files?.[0])} />
      </label>
      {error && <p className="notice block" role="alert">{error}</p>}
      {result && (
        <>
          <Notice tone={clean ? "ok" : "block"}>
            <strong>{result.file}:</strong> {result.totalRows} row{result.totalRows === 1 ? "" : "s"} read · {result.accepted.length} accepted ·{" "}
            {result.errors.length} error{result.errors.length === 1 ? "" : "s"} · {result.duplicates.length} duplicate{result.duplicates.length === 1 ? "" : "s"}.{" "}
            {clean ? "Ready to sign." : "Fix the rows below in the spreadsheet, save, and check again."}
          </Notice>
          {result.errors.length > 0 && (
            <table className="admin-table">
              <caption className="sr-only">Rows with errors</caption>
              <thead><tr><th>Row</th><th>Column</th><th>Problem</th></tr></thead>
              <tbody>{result.errors.map((e, i) => <tr key={i}><td>{e.row}</td><td>{e.column ?? "—"}</td><td>{e.message}</td></tr>)}</tbody>
            </table>
          )}
          {result.duplicates.length > 0 && (
            <table className="admin-table">
              <caption className="sr-only">Duplicate code and batch</caption>
              <thead><tr><th>Row</th><th>Same code and batch as row</th><th>Code | batch</th></tr></thead>
              <tbody>{result.duplicates.map((d) => <tr key={d.row}><td>{d.row}</td><td>{d.firstRow}</td><td>{d.key}</td></tr>)}</tbody>
            </table>
          )}
          {result.accepted.length > 0 && (
            <>
              <p><strong>{units.toLocaleString("en-PK")}</strong> units, cost value <strong>{formatPKR(value)}</strong> in the accepted rows.</p>
              <table className="admin-table">
                <caption className="sr-only">Accepted rows</caption>
                <thead><tr><th>Code</th><th>Brand</th><th>Strength</th><th>Batch</th><th>Expiry</th><th>Qty</th><th>Unit cost</th></tr></thead>
                <tbody>{result.accepted.slice(0, PREVIEW_ROWS).map((r) => (
                  <tr key={`${r.code}|${r.batch}`}><td>{r.code}</td><td>{r.brand}</td><td><strong>{r.strength}</strong></td><td>{r.batch}</td><td>{r.expiry}</td><td>{r.quantity}</td><td>{formatPKR(r.unitCost)}</td></tr>
                ))}</tbody>
              </table>
              {result.accepted.length > PREVIEW_ROWS && <p className="muted">Showing the first {PREVIEW_ROWS} of {result.accepted.length} accepted rows.</p>}
            </>
          )}
          {clean && <button type="button" className="btn" onClick={() => window.print()}>Print for signing</button>}
        </>
      )}
    </div>
  );
}
