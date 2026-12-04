"use client";

import { useCallback, useEffect, useState } from "react";
import { formatPKR } from "@mtk/domain";
import type { MarketOrderView } from "@mtk/server";
import { TillShell } from "@/components/TillShell";

interface Settings { lat: number | null; lng: number | null; service_radius_km: string; marketplace_enabled: boolean; pickup_hours: string | null }

/** Online click-and-collect orders for this pharmacy. Prescription orders need a pharmacist's quote. */
function OnlineView() {
  const [data, setData] = useState<{ role: string; orders: MarketOrderView[]; settings: Settings; refundsDue: { number: string; order_state: string; payment_state: string; refund_due_paisa: string }[] } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [s, setS] = useState({ lat: "", lng: "", radius: "5", enabled: false, pickupHours: "" });
  const load = useCallback(async () => {
    const r = await fetch("/api/market/pharmacy", { cache: "no-store" });
    const out = await r.json();
    if (!r.ok) { setMsg({ ok: false, text: out.error }); return; }
    setData(out);
    setS({ lat: String(out.settings?.lat ?? ""), lng: String(out.settings?.lng ?? ""), radius: String(out.settings?.service_radius_km ?? "5"),
      enabled: !!out.settings?.marketplace_enabled, pickupHours: out.settings?.pickup_hours ?? "" });
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function act(body: object, done: string) {
    const r = await fetch("/api/market/pharmacy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await r.json();
    setMsg(r.ok ? { ok: true, text: done } : { ok: false, text: out.error }); await load();
  }
  const pharmacist = data?.role === "pharmacist";
  const open = data?.orders.filter((o) => ["awaiting_quote", "quoted", "reserved", "ready"].includes(o.state)) ?? [];
  const closed = data?.orders.filter((o) => !open.includes(o)) ?? [];
  return (
    <div className="stack">
      <h1>Online orders</h1>
      {msg && <p className={`notice ${msg.ok ? "ok" : "block"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      <section className="panel pad">
        <h2>To do</h2>
        <ul className="list">
          {open.map((o) => (
            <li key={o.id} className="stack">
              <span><strong>{o.number}</strong> · <span className="pill neutral">{o.state.replace("_", " ")}</span> · {o.customerName} · {o.customerPhone}
                {o.paymentMode === "online" && <span className="pill neutral">online payment: {o.payment?.state ?? "not yet"}</span>}<br />
                <span className="muted">{o.lines.map((l) => `${l.brand} ${l.strength} × ${l.packs}${l.rxRequired ? " (Rx)" : ""}`).join(", ")} · {formatPKR(o.totalPaisa)}
                  {o.holdExpiresAt && ` · held until ${new Date(o.holdExpiresAt).toLocaleString("en-PK")}`}</span></span>
              <span className="actions">
                {o.prescription && <a className="btn small" href={`/api/market/rx?id=${o.prescription.id}`} target="_blank" rel="noopener">View prescription</a>}
                {o.state === "awaiting_quote" && !o.prescription && <span className="muted">Waiting for the customer to share a prescription</span>}
                {o.state === "awaiting_quote" && o.prescription && (pharmacist ? <>
                  <button type="button" className="btn small" onClick={() => { const n = window.prompt("Why can this not be supplied? (shown to the customer)"); if (n) void act({ action: "quote", id: o.id, accept: false, note: n }, "Rejected"); }}>Reject</button>
                  <button type="button" className="btn small primary" onClick={() => { const n = window.prompt("Note for the customer (optional)") ?? ""; void act({ action: "quote", id: o.id, accept: true, note: n }, "Quote sent"); }}>Approve and quote</button>
                </> : <span className="muted">A pharmacist must check the prescription</span>)}
                {o.state === "reserved" && <button type="button" className="btn small primary" onClick={() => void act({ action: "ready", id: o.id }, "Marked ready — customer told")}>Packed, ready</button>}
                {o.state === "ready" && <button type="button" className="btn small primary" onClick={() => void act({ action: "collected", id: o.id }, "Handed over")}>Handed over</button>}
                <button type="button" className="btn small" onClick={() => { const r = window.prompt("Reason for cancelling (shown to the customer)"); if (r) void act({ action: "cancel", id: o.id, reason: r }, "Cancelled — hold released"); }}>Cancel</button>
              </span>
            </li>
          ))}
          {data && open.length === 0 && <li className="muted">No open online orders.</li>}
        </ul>
      </section>
      {data && data.refundsDue.length > 0 && (
        <section className="panel pad">
          <h2>Refunds due</h2>
          <p className="muted">Paid online but not collected. Refund through the payment provider; this list clears when the provider confirms the refund.</p>
          <ul className="list">{data.refundsDue.map((r) => <li key={r.number}><span>{r.number} · order {r.order_state} · payment {r.payment_state}</span><strong>{formatPKR(Number(r.refund_due_paisa))}</strong></li>)}</ul>
        </section>
      )}
      {data?.role === "owner" && (
        <section className="panel pad">
          <h2>Online ordering for this branch</h2>
          <p className="muted">Shown only while your licence is verified and current, and only if a till here has checked in within 24 hours.</p>
          <form className="form-row" onSubmit={(e) => { e.preventDefault(); void act({ action: "settings", lat: Number(s.lat), lng: Number(s.lng), radius: Number(s.radius), enabled: s.enabled, pickupHours: s.pickupHours }, "Saved"); }}>
            <label className="actions"><input type="checkbox" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} /> Take online orders</label>
            <div className="field"><label htmlFor="lat">Latitude</label><input id="lat" inputMode="decimal" value={s.lat} onChange={(e) => setS({ ...s, lat: e.target.value })} /></div>
            <div className="field"><label htmlFor="lng">Longitude</label><input id="lng" inputMode="decimal" value={s.lng} onChange={(e) => setS({ ...s, lng: e.target.value })} /></div>
            <div className="field"><label htmlFor="rad">Radius (km)</label><input id="rad" type="number" min={0.5} max={50} step={0.5} value={s.radius} onChange={(e) => setS({ ...s, radius: e.target.value })} /></div>
            <div className="field grow"><label htmlFor="ph">Collection hours</label><input id="ph" maxLength={120} value={s.pickupHours} onChange={(e) => setS({ ...s, pickupHours: e.target.value })} /></div>
            <button type="submit" className="btn">Save</button>
          </form>
        </section>
      )}
      {closed.length > 0 && (
        <section className="panel pad"><h2>Finished</h2>
          <ul className="list">{closed.map((o) => <li key={o.id}><span>{o.number} · {o.customerName} · {formatPKR(o.totalPaisa)}</span><span className="pill neutral">{o.state}</span></li>)}</ul>
        </section>
      )}
    </div>
  );
}

export default function OnlinePage() {
  return <TillShell>{() => <OnlineView />}</TillShell>;
}
