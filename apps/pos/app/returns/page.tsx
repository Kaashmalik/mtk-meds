"use client";

import { useEffect, useState } from "react";
import { formatPKR, fromBaseUnits, quoteReturn, type PricedLine, type PriorReturn, unitLabel } from "@mtk/domain";
import { getMeta, queueOperation, setMeta, type LocalSale } from "@mtk/sync";
import { TillShell } from "@/components/TillShell";
import { tillDb } from "@/lib/till";
import { Notice, type Tone } from "@/components/ui";

interface LocalReturn extends PriorReturn { saleOpId: string }

function ReturnsView({ onChange }: { onChange: () => void }) {
  const [sales, setSales] = useState<LocalSale[]>([]);
  const [returns, setReturns] = useState<LocalReturn[]>([]);
  const [sale, setSale] = useState<LocalSale | null>(null);
  const [lineIndex, setLineIndex] = useState(0);
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);

  useEffect(() => {
    void (async () => {
      setSales(await tillDb().sales.orderBy("createdAt").reverse().limit(50).toArray());
      setReturns((await getMeta<LocalReturn[]>(tillDb(), "returns")) ?? []);
    })();
  }, []);

  const lines = (sale?.payload.lines ?? []) as PricedLine[];
  const line = lines[lineIndex];
  let quote: ReturnType<typeof quoteReturn> | null = null;
  let error: string | null = null;
  if (sale && line && qty) {
    try {
      const prior = returns.filter((r) => r.saleOpId === sale.opId);
      quote = quoteReturn({ lineId: String(lineIndex), baseQuantity: line.baseQuantity, net: line.net }, prior, Number(qty));
    } catch (e) { error = e instanceof Error ? e.message : "invalid"; }
  }

  async function submit() {
    if (!sale || !quote || !line) return;
    const lotId = sale.payload.allocations.find((a) => a.packId === line.snapshot.packId)?.lotId;
    await queueOperation(tillDb(), "sale.returned", { saleOpId: sale.opId, lineIndex, baseQuantity: quote.baseQuantity, refund: quote.refund, lotId, reason: reason.trim() });
    const next = [...returns, { saleOpId: sale.opId, lineId: String(lineIndex), baseQuantity: quote.baseQuantity, refund: quote.refund }];
    await setMeta(tillDb(), "returns", next);
    setReturns(next);
    setMsg({ tone: "ok", text: `Return saved · refund ${formatPKR(quote.refund)} · item goes to QUARANTINE, not back on the shelf` });
    setQty(""); setReason("");
    onChange();
  }

  return (
    <section className="panel pad stack">
      <h1>Return against a sale</h1>
      <p className="muted">Returns must reference the original bill. Returned medicine is quarantined; it is never resold automatically.</p>
      <div className="field"><label htmlFor="sale">Original bill</label>
        <select id="sale" value={sale?.opId ?? ""} onChange={(e) => { setSale(sales.find((s) => s.opId === e.target.value) ?? null); setLineIndex(0); }}>
          <option value="">Choose a recent bill…</option>
          {sales.map((s) => <option key={s.opId} value={s.opId}>#{s.deviceSeq} · {new Date(s.createdAt).toLocaleString("en-PK")} · {formatPKR(s.total)}</option>)}
        </select></div>
      {sale && (
        <>
          <div className="field"><label htmlFor="line">Item</label>
            <select id="line" value={lineIndex} onChange={(e) => setLineIndex(Number(e.target.value))}>
              {lines.map((l, i) => <option key={i} value={i}>{l.snapshot.name} {l.snapshot.strength} · sold {l.baseQuantity} {unitLabel(l.snapshot.conversion.levels.at(-1)!.unit, l.baseQuantity)} · {formatPKR(l.net)}</option>)}
            </select></div>
          <div className="grid2">
            <div className="field"><label htmlFor="rq">Quantity returned ({line ? unitLabel(line.snapshot.conversion.levels.at(-1)!.unit, 2) : "units"})</label><input id="rq" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
            <div className="field"><label htmlFor="why">Reason</label><input id="why" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          </div>
          {line && quote && <p className="notice ok">Refund {formatPKR(quote.refund)} for {Object.entries(fromBaseUnits(line.snapshot.conversion, quote.baseQuantity)).map(([u, n]) => `${n} ${u}`).join(" + ")} · {quote.remainingReturnable} still returnable</p>}
          {error && <p className="notice block" role="alert">{error}</p>}
          <button type="button" className="btn primary" disabled={!quote || reason.trim().length < 3} onClick={() => void submit()}>Record return</button>
        </>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </section>
  );
}

export default function ReturnsPage() {
  return <TillShell>{(onChange) => <ReturnsView onChange={onChange} />}</TillShell>;
}
