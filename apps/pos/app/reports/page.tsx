"use client";

import { useCallback, useEffect, useState } from "react";
import { formatPKR, pakistanDate } from "@mtk/domain";
import { TillShell } from "@/components/TillShell";

interface Gp { revenue: number; refunds: number; cogs: number; grossProfit: number; uncostedUnits: number; bills: number }

function ReportsView() {
  const today = pakistanDate(new Date());
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [gp, setGp] = useState<Gp | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/reports?from=${from}&to=${to}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setGp(data); setError(null);
    } catch (err) { setError(err instanceof Error ? err.message : "Reports need a connection"); setGp(null); }
  }, [from, to]);
  useEffect(() => { void load(); }, [load]);

  const margin = gp && gp.revenue - gp.refunds > 0 ? Math.round((gp.grossProfit / (gp.revenue - gp.refunds)) * 1000) / 10 : null;
  return (
    <section className="panel pad stack">
      <h1>Gross profit</h1>
      <div className="grid2">
        <div className="field"><label htmlFor="from">From</label><input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="field"><label htmlFor="to">To</label><input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      </div>
      {error && <p className="notice block" role="alert">{error}</p>}
      {gp && (
        <>
          <dl className="figures">
            <dt>Sales ({gp.bills} {gp.bills === 1 ? "bill" : "bills"})</dt><dd>{formatPKR(gp.revenue)}</dd>
            <dt>Refunds</dt><dd>− {formatPKR(gp.refunds)}</dd>
            <dt>Cost of goods sold</dt><dd>− {formatPKR(gp.cogs)}</dd>
            <dt><strong>Gross profit</strong></dt><dd>{formatPKR(gp.grossProfit)}{margin !== null && <span className="muted"> · {margin}%</span>}</dd>
          </dl>
          {gp.uncostedUnits > 0 && <p className="notice warn">Estimated: {gp.uncostedUnits} unit(s) sold from batches without a purchase cost. Record their cost to finalise this figure.</p>}
          <p className="muted">Gross profit is not cash: credit sales, unverified QR and supplier payments are separate. Expenses are not included. Have your accountant approve this report before relying on it.</p>
        </>
      )}
    </section>
  );
}

export default function ReportsPage() {
  return <TillShell>{() => <ReportsView />}</TillShell>;
}
