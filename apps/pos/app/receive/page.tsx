"use client";

import { useEffect, useState } from "react";
import { applyLandedCost, baseUnitsPer, costReceiptLine, formatPKR, parseRupees, search, type CostedReceiptLine, unitLabel } from "@mtk/domain";
import { getMeta, queueOperation, type CatalogItem } from "@mtk/sync";
import { TillShell } from "@/components/TillShell";
import { tillDb, type CachedSupplier } from "@/lib/till";
import { Notice, type Tone } from "@/components/ui";

function ReceiveView({ onChange }: { onChange: () => void }) {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [suppliers, setSuppliers] = useState<CachedSupplier[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [query, setQuery] = useState("");
  const [pack, setPack] = useState<CatalogItem | null>(null);
  const [form, setForm] = useState({ batch: "", expiry: "", paid: "", bonus: "0", price: "" });
  const [lines, setLines] = useState<CostedReceiptLine[]>([]);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const [freight, setFreight] = useState("");
  const [orders, setOrders] = useState<{ id: string; supplierId: string; status: string; createdAt: string }[]>([]);
  const [poId, setPoId] = useState("");

  useEffect(() => {
    void (async () => {
      setCatalog(await tillDb().catalog.toArray());
      setSuppliers((await getMeta<CachedSupplier[]>(tillDb(), "suppliers")) ?? []);
      try { setOrders((await (await fetch("/api/suppliers", { cache: "no-store" })).json()).orders ?? []); } catch { /* offline: receive without a PO */ }
    })();
  }, []);

  function addLine() {
    if (!pack) return;
    try {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(form.expiry)) throw new Error("expiry must be a date");
      const line = costReceiptLine({
        packId: pack.id, batch: form.batch.trim().toUpperCase(), expiry: form.expiry,
        paidQty: Number(form.paid), bonusQty: Number(form.bonus || "0"), unitPrice: parseRupees(form.price),
        basePerPack: baseUnitsPer(pack.conversion, pack.conversion.levels[0]!.unit),
      });
      if (!line.batch) throw new Error("batch is required");
      setLines((l) => [...l, line]);
      setPack(null); setQuery(""); setForm({ batch: "", expiry: "", paid: "", bonus: "0", price: "" });
      setMsg(null);
    } catch (err) {
      setMsg({ tone: "block", text: err instanceof Error ? err.message : "check the line" });
    }
  }

  const invoiceTotal = lines.reduce((a, l) => a + l.lineCost, 0);
  let charges = 0;
  try { charges = freight.trim() ? parseRupees(freight) : 0; } catch { charges = 0; }
  const landed = lines.length ? applyLandedCost(lines, charges) : [];

  async function submit() {
    await queueOperation(tillDb(), "stock.received", { supplierId, invoiceNo: invoiceNo.trim(), invoiceTotal: invoiceTotal + charges, lines: landed, ...(poId ? { poId } : {}) });
    setLines([]); setInvoiceNo(""); setFreight(""); setPoId("");
    setMsg({ tone: "ok", text: "Receipt saved on this device · stock is added when it syncs" });
    onChange();
  }

  const name = (id: string) => catalog.find((c) => c.id === id);
  return (
    <section className="panel pad stack">
      <h1>Receive stock</h1>
      <div className="grid2">
        <div className="field"><label htmlFor="sup">Supplier</label>
          <select id="sup" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">Choose supplier…</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></div>
        <div className="field"><label htmlFor="inv">Supplier invoice no.</label><input id="inv" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} /></div>
        <div className="field"><label htmlFor="po">Against purchase order (optional)</label>
          <select id="po" value={poId} onChange={(e) => setPoId(e.target.value)}>
            <option value="">No purchase order</option>
            {orders.filter((o) => o.status === "open" && o.supplierId === supplierId).map((o) => <option key={o.id} value={o.id}>PO of {new Date(o.createdAt).toLocaleDateString("en-PK")}</option>)}
          </select></div>
        <div className="field"><label htmlFor="frt">Freight / other charges (PKR)</label><input id="frt" inputMode="decimal" value={freight} onChange={(e) => setFreight(e.target.value)} /></div>
      </div>
      <div className="field"><label htmlFor="find">Product (scan or search)</label>
        <input id="find" value={query} onChange={(e) => { setQuery(e.target.value); setPack(null); }} autoComplete="off" /></div>
      {!pack && query && (
        <ul className="list">{search(catalog, query, 6).hits.map((h) => (
          <li key={h.item.id}><span>{h.item.brand} <strong className="strength">{h.item.strength}</strong></span>
            <button type="button" className="btn small" onClick={() => setPack(h.item)}>Select</button></li>))}</ul>
      )}
      {pack && (
        <div className="panel">
          <p><strong>{pack.brand} {pack.strength}</strong> · 1 {pack.conversion.levels[0]!.unit} = {baseUnitsPer(pack.conversion, pack.conversion.levels[0]!.unit)} {unitLabel(pack.conversion.levels.at(-1)!.unit, 2)}</p>
          <div className="grid2">
            <div className="field"><label htmlFor="batch">Batch</label><input id="batch" value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} /></div>
            <div className="field"><label htmlFor="exp">Expiry</label><input id="exp" type="date" value={form.expiry} onChange={(e) => setForm({ ...form, expiry: e.target.value })} /></div>
            <div className="field"><label htmlFor="paid">Paid {unitLabel(pack.conversion.levels[0]!.unit, 2)}</label><input id="paid" inputMode="numeric" value={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.value })} /></div>
            <div className="field"><label htmlFor="bonus">Bonus (free) {unitLabel(pack.conversion.levels[0]!.unit, 2)}</label><input id="bonus" inputMode="numeric" value={form.bonus} onChange={(e) => setForm({ ...form, bonus: e.target.value })} /></div>
            <div className="field"><label htmlFor="price">Invoice price per {pack.conversion.levels[0]!.unit} (PKR)</label><input id="price" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></div>
          </div>
          <button type="button" className="btn" onClick={addLine}>Add line</button>
        </div>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {lines.length > 0 && (
        <table className="cart">
          <thead><tr><th>Product</th><th>Batch / expiry</th><th>Paid + bonus</th><th className="num">Cost / unit</th><th className="num">Line</th></tr></thead>
          <tbody>{landed.map((l, i) => (
            <tr key={i}><td>{name(l.packId)?.brand} {name(l.packId)?.strength}</td><td>{l.batch} · {l.expiry}</td>
              <td>{l.paidQty} + {l.bonusQty}</td><td className="num">{formatPKR(l.unitCostPerBase)}</td><td className="num">{formatPKR(l.lineCost)}</td></tr>))}</tbody>
        </table>
      )}
      <p>Invoice total: <strong>{formatPKR(invoiceTotal + charges)}</strong>{charges > 0 && <span className="muted"> (incl. {formatPKR(charges)} charges spread into unit cost)</span>} <span className="muted">(bonus stock lowers unit cost; it is never revenue)</span></p>
      <button type="button" className="btn primary" disabled={!supplierId || !invoiceNo.trim() || lines.length === 0} onClick={() => void submit()}>Save receipt</button>
    </section>
  );
}

export default function ReceivePage() {
  return <TillShell>{(onChange) => <ReceiveView onChange={onChange} />}</TillShell>;
}
