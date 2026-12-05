"use client";

import { useCallback, useEffect, useState } from "react";
import { formatPKR, pakistanDate, parseRupees, search, supplierPosition, threeWayMatch, type SupplierEntry, unitLabel } from "@mtk/domain";
import { getMeta, queueOperation, type CatalogItem } from "@mtk/sync";
import { TillShell } from "@/components/TillShell";
import { tillDb, type CachedSupplier } from "@/lib/till";
import { Notice, type Tone } from "@/components/ui";

interface Ledger { supplierId: string; name: string; entries: SupplierEntry[] }
interface Order { id: string; supplierId: string; status: string; lines: { packId: string; qty: number; price: number }[]; received: { packId: string; paidQty: number; unitPrice: number }[]; createdAt: string }

const BUCKET_TONE: Record<string, string> = { none: "ok", "0-30": "neutral", "31-60": "warn", "61-90": "warn", "90+": "block" };

function SuppliersView({ onChange }: { onChange: () => void }) {
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [suppliers, setSuppliers] = useState<CachedSupplier[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [offline, setOffline] = useState(false);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const [action, setAction] = useState<{ kind: "return" | "credit" | "payment"; supplierId: string } | null>(null);
  const [form, setForm] = useState({ q: "", lotId: "", qty: "", amount: "", ref: "", reason: "" });
  const [po, setPo] = useState<{ supplierId: string; q: string; lines: { packId: string; qty: number; price: number }[]; qty: string; price: string; pick: CatalogItem | null }>({ supplierId: "", q: "", lines: [], qty: "", price: "", pick: null });
  const today = pakistanDate(new Date());

  const load = useCallback(async () => {
    setSuppliers((await getMeta<CachedSupplier[]>(tillDb(), "suppliers")) ?? []);
    setCatalog(await tillDb().catalog.toArray());
    try {
      const res = await fetch("/api/suppliers", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setLedgers(data.ledgers); setOrders(data.orders); setOffline(false);
    } catch { setOffline(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const pack = (id: string) => catalog.find((c) => c.id === id);

  async function submitAction() {
    if (!action) return;
    try {
      if (action.kind === "return") {
        await queueOperation(tillDb(), "supplier.returned", { supplierId: action.supplierId, lotId: form.lotId, quantity: Number(form.qty),
          expectedCredit: parseRupees(form.amount || "0"), reason: form.reason.trim() });
      } else {
        await queueOperation(tillDb(), action.kind === "credit" ? "supplier.credit_received" : "supplier.payment",
          { supplierId: action.supplierId, amount: parseRupees(form.amount), ref: form.ref.trim() });
      }
      setMsg({ tone: "ok", text: "Saved on this device · applies when it syncs" });
      setAction(null); setForm({ q: "", lotId: "", qty: "", amount: "", ref: "", reason: "" });
      onChange();
    } catch (err) { setMsg({ tone: "block", text: err instanceof Error ? err.message : "check the amounts" }); }
  }

  async function submitPo() {
    await queueOperation(tillDb(), "purchase.ordered", { poId: crypto.randomUUID(), supplierId: po.supplierId, lines: po.lines });
    setPo({ supplierId: "", q: "", lines: [], qty: "", price: "", pick: null });
    setMsg({ tone: "ok", text: "Purchase order saved · appears below after sync" });
    onChange();
  }

  return (
    <div className="stack">
      {offline && <Notice tone="warn">Balances need a connection. You can still record returns, credits and payments; they apply on sync.</Notice>}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <section className="panel pad">
        <h1>Suppliers</h1>
        <ul className="list">
          {suppliers.map((s) => {
            const l = ledgers.find((x) => x.supplierId === s.id);
            const p = l ? supplierPosition(l.entries, today) : null;
            return (
              <li key={s.id}>
                <span><strong>{s.name}</strong><br />
                  {p ? <span className="muted">We owe {formatPKR(p.payable)} · credit due to us {formatPKR(p.creditOutstanding)}</span> : <span className="muted">balance unavailable offline</span>}</span>
                {p && p.creditOutstanding > 0 && <span className={`pill ${BUCKET_TONE[p.bucket]}`}>Credit {p.oldestCreditDays} days old</span>}
                <span className="row2" style={{ gridTemplateColumns: "repeat(3, auto)" }}>
                  <button type="button" className="btn small" onClick={() => setAction({ kind: "return", supplierId: s.id })}>Return stock</button>
                  <button type="button" className="btn small" onClick={() => setAction({ kind: "credit", supplierId: s.id })}>Credit received</button>
                  <button type="button" className="btn small" onClick={() => setAction({ kind: "payment", supplierId: s.id })}>Payment made</button>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {action && (
        <section className="panel pad" aria-label="Supplier action">
          <h2>{action.kind === "return" ? "Return stock to supplier" : action.kind === "credit" ? "Credit note received" : "Payment to supplier"}</h2>
          {action.kind === "return" ? (
            <>
              <div className="field"><label htmlFor="rq">Product</label><input id="rq" value={form.q} onChange={(e) => setForm({ ...form, q: e.target.value, lotId: "" })} autoComplete="off" /></div>
              {form.q && <div className="field"><label htmlFor="rl">Batch</label>
                <select id="rl" value={form.lotId} onChange={(e) => setForm({ ...form, lotId: e.target.value })}>
                  <option value="">Choose batch…</option>
                  {search(catalog, form.q, 4).hits.flatMap((h) => h.item.lots.map((l) => <option key={l.id} value={l.id}>{h.item.brand} {h.item.strength} · {l.batch} · exp {l.expiry} · {l.available} on hand</option>))}
                </select></div>}
              <div className="grid2">
                <div className="field"><label htmlFor="rqty">Quantity (smallest unit)</label><input id="rqty" inputMode="numeric" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value.replace(/\D/g, "") })} /></div>
                <div className="field"><label htmlFor="rcr">Expected credit (PKR)</label><input id="rcr" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              </div>
              <div className="field"><label htmlFor="rr">Reason</label><input id="rr" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
            </>
          ) : (
            <div className="grid2">
              <div className="field"><label htmlFor="am">Amount (PKR)</label><input id="am" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              <div className="field"><label htmlFor="ref">{action.kind === "credit" ? "Credit note no." : "Cheque / transfer ref"}</label><input id="ref" value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} /></div>
            </div>
          )}
          <div className="row2"><button type="button" className="btn" onClick={() => setAction(null)}>Cancel</button>
            <button type="button" className="btn primary" onClick={() => void submitAction()}
              disabled={action.kind === "return" ? !form.lotId || !form.qty || form.reason.trim().length < 3 : !form.amount || !form.ref.trim()}>Save</button></div>
        </section>
      )}

      <section className="panel pad">
        <h2>New purchase order</h2>
        <div className="field"><label htmlFor="pos">Supplier</label>
          <select id="pos" value={po.supplierId} onChange={(e) => setPo({ ...po, supplierId: e.target.value })}>
            <option value="">Choose supplier…</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></div>
        <div className="field"><label htmlFor="poq">Add product</label><input id="poq" value={po.q} onChange={(e) => setPo({ ...po, q: e.target.value, pick: null })} autoComplete="off" /></div>
        {po.q && !po.pick && <ul className="list">{search(catalog, po.q, 5).hits.map((h) => <li key={h.item.id}><span>{h.item.brand} {h.item.strength}</span><button type="button" className="btn small" onClick={() => setPo({ ...po, pick: h.item })}>Select</button></li>)}</ul>}
        {po.pick && (
          <div className="grid2">
            <div className="field"><label htmlFor="poqty">{unitLabel(po.pick.conversion.levels[0]!.unit, 2)} to order</label><input id="poqty" inputMode="numeric" value={po.qty} onChange={(e) => setPo({ ...po, qty: e.target.value.replace(/\D/g, "") })} /></div>
            <div className="field"><label htmlFor="popr">Agreed price per {po.pick.conversion.levels[0]!.unit} (PKR)</label><input id="popr" inputMode="decimal" value={po.price} onChange={(e) => setPo({ ...po, price: e.target.value })} /></div>
            <button type="button" className="btn" disabled={!po.qty || !po.price} onClick={() => { try { setPo({ ...po, lines: [...po.lines, { packId: po.pick!.id, qty: Number(po.qty), price: parseRupees(po.price) }], q: "", qty: "", price: "", pick: null }); } catch { setMsg({ tone: "block", text: "check the price" }); } }}>Add line</button>
          </div>
        )}
        {po.lines.length > 0 && <ul className="list">{po.lines.map((l, i) => <li key={i}><span>{pack(l.packId)?.brand} {pack(l.packId)?.strength} × {l.qty}</span><span>{formatPKR(l.price)} each</span></li>)}</ul>}
        <button type="button" className="btn primary" disabled={!po.supplierId || po.lines.length === 0} onClick={() => void submitPo()}>Save purchase order</button>
      </section>

      <section className="panel pad">
        <h2>Purchase orders · order vs delivery</h2>
        <ul className="list">
          {orders.map((o) => {
            const issues = threeWayMatch(o.lines.map((l) => {
              const got = o.received.filter((r) => r.packId === l.packId);
              const received = got.reduce((a, r) => a + r.paidQty, 0);
              return { packId: l.packId, ordered: l.qty, received, invoiced: received, orderedPrice: l.price, invoicedPrice: got[0]?.unitPrice ?? l.price };
            }));
            return (
              <li key={o.id}>
                <span><strong>{suppliers.find((s) => s.id === o.supplierId)?.name ?? "Supplier"}</strong> · {new Date(o.createdAt).toLocaleDateString("en-PK")} · {o.status}</span>
                {o.status === "open" ? <span className="pill neutral">Awaiting delivery</span>
                  : issues.length === 0 ? <span className="pill ok">✓ Matches order</span>
                  : <span className="pill warn">▲ {issues.map((i) => `${pack(i.packId)?.brand ?? ""}: ${i.kind.replace(/_/g, " ")}${"quantity" in i ? ` ${i.quantity}${pack(i.packId) ? ` ${unitLabel(pack(i.packId)!.conversion.levels[0]!.unit, i.quantity)}` : ""}` : ""}`).join("; ")}</span>}
              </li>
            );
          })}
          {orders.length === 0 && <li className="muted">No purchase orders yet.</li>}
        </ul>
      </section>
    </div>
  );
}

export default function SuppliersPage() {
  return <TillShell>{(onChange) => <SuppliersView onChange={onChange} />}</TillShell>;
}
