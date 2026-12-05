"use client";

import { useEffect, useState } from "react";
import { closeShift, formatPKR, parseRupees, type Tender } from "@mtk/domain";
import { getMeta, queueOperation, setMeta, type LocalSale } from "@mtk/sync";
import { TillShell } from "@/components/TillShell";
import { tillDb } from "@/lib/till";
import { Notice } from "@/components/ui";

function CloseView({ onChange }: { onChange: () => void }) {
  const [sales, setSales] = useState<LocalSale[]>([]);
  const [float, setFloat] = useState("5000");
  const [counted, setCounted] = useState("");
  const [reason, setReason] = useState("");
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    const since = (async () => (await getMeta<string>(tillDb(), "shiftStartedAt")) ?? "1970-01-01")();
    void since.then((s) => tillDb().sales.where("createdAt").above(s).toArray().then(setSales));
  }, [done]);

  const tenders = sales.flatMap((s) => s.payload.tenders as Tender[]);
  const cashSales = sales.reduce((a, s) => a + s.total, 0) - tenders.filter((t) => t.kind !== "cash").reduce((a, t) => a + t.amount, 0);
  const qr = tenders.filter((t) => t.kind === "raast_qr");
  let parsed: { float: number; counted: number } | null = null;
  try { parsed = { float: parseRupees(float || "0"), counted: parseRupees(counted || "0") }; } catch { parsed = null; }
  const close = parsed && closeShift({
    openingFloat: parsed.float, cashSales, cashRefunds: 0, cashPayouts: 0, countedCash: parsed.counted,
    qrTotal: qr.reduce((a, t) => a + t.amount, 0),
    qrUnverified: qr.filter((t) => t.kind === "raast_qr" && !t.verified).reduce((a, t) => a + t.amount, 0),
    creditGiven: 0,
  });

  async function submit() {
    if (!close || !close.canClose(reason)) return;
    const db = tillDb();
    const op = await queueOperation(db, "shift.closed", {
      expectedCash: close.expectedCash, variance: close.variance, qrPendingVerification: close.qrPendingVerification,
      creditGiven: close.creditGiven, reason, bills: sales.length,
    });
    await setMeta(db, "shiftStartedAt", op.createdAt);
    setDone(`Shift closed and queued for sync · variance ${formatPKR(close.variance)}`);
    setCounted(""); setReason("");
    onChange();
  }

  return (
    <section className="panel pad close">
      <h1>Close shift</h1>
      <p className="muted">{sales.length} bill(s) this shift.</p>
      <div className="grid2">
        <div className="field"><label htmlFor="float">Opening float (PKR)</label><input id="float" inputMode="decimal" value={float} onChange={(e) => setFloat(e.target.value)} /></div>
        <div className="field"><label htmlFor="counted">Cash counted (PKR)</label><input id="counted" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} autoFocus /></div>
      </div>
      {close && (
        <dl className="figures">
          <dt>Expected cash</dt><dd>{formatPKR(close.expectedCash)}</dd>
          <dt>Variance</dt><dd className={close.variance === 0 ? "" : "warn-text"}>{formatPKR(close.variance)}</dd>
          <dt>Raast QR waiting for verification</dt><dd>{formatPKR(close.qrPendingVerification)}</dd>
        </dl>
      )}
      {close?.needsReason && (
        <div className="field"><label htmlFor="reason">Explain the variance (required)</label><textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} /></div>
      )}
      <button type="button" className="btn primary" disabled={!close || !close.canClose(reason)} onClick={() => void submit()}>Close shift</button>
      {done && <Notice tone="ok">{done}</Notice>}
    </section>
  );
}

export default function ClosePage() {
  return <TillShell>{(onChange) => <CloseView onChange={onChange} />}</TillShell>;
}
