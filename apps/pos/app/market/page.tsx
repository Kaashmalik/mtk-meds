"use client";

import { useEffect, useState } from "react";
import { addToCart, formatPKR, stockFreshness, type CartLine } from "@mtk/domain";
import type { MarketHit } from "@mtk/server";

const CITIES: Record<string, [number, number]> = { Lahore: [31.5204, 74.3587], Karachi: [24.8607, 67.0011], Islamabad: [33.6844, 73.0479] };
type CartItem = CartLine & { label: string; pharmacy: string; pricePaisa: number; rx: boolean };

export default function MarketSearchPage() {
  const [q, setQ] = useState("");
  const [loc, setLoc] = useState<[number, number] | null>(null);
  const [hits, setHits] = useState<MarketHit[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [online, setOnline] = useState(false);
  const [onlineAvailable, setOnlineAvailable] = useState(false);
  /** The query the shown results belong to: "not in stock" only after that search has answered. */
  const [answered, setAnswered] = useState("");

  useEffect(() => {
    try { setCart(JSON.parse(sessionStorage.getItem("mtk_cart") ?? "[]") as CartItem[]); } catch { /* empty */ }
  }, []);
  useEffect(() => { sessionStorage.setItem("mtk_cart", JSON.stringify(cart)); }, [cart]);
  useEffect(() => {
    if (!loc || q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => {
      void fetch(`/api/market/search?q=${encodeURIComponent(q)}&lat=${loc[0]}&lng=${loc[1]}`).then(async (r) => { const out = r.ok ? await r.json() : { hits: [] }; setHits(out.hits); setOnlineAvailable(out.onlinePayments === true); setAnswered(q); });
    }, 250);
    return () => clearTimeout(t);
  }, [q, loc]);

  function locate() {
    navigator.geolocation?.getCurrentPosition((p) => setLoc([p.coords.latitude, p.coords.longitude]), () => setMsg({ ok: false, text: "Location blocked — choose your city instead." }), { maximumAge: 600_000, timeout: 8000 });
  }

  function add(h: MarketHit) {
    if (cart.length > 0 && cart[0]!.branchId !== h.branchId && !window.confirm(`Your cart is from ${cart[0]!.pharmacy}. Start a new cart at ${h.pharmacy}? (One pharmacy per order.)`)) return;
    const { cart: next } = addToCart(cart, { packId: h.packId, branchId: h.branchId, packs: 1 });
    setCart(next.map((c) => ({ ...c, ...(cart.find((x) => x.packId === c.packId) ?? { label: `${h.brand} ${h.strength} ${h.form}`, pharmacy: h.pharmacy, pricePaisa: h.pricePaisa, rx: h.rxRequired }) }) as CartItem));
  }

  async function order() {
    const res = await fetch("/api/market/orders", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "place", branchId: cart[0]!.branchId, lines: cart.map((c) => ({ packId: c.packId, packs: c.packs })), paymentMode: online && onlineAvailable ? "online" : "at_pickup" }) });
    const out = await res.json();
    if (res.status === 401) { window.location.assign("/market/account"); return; }
    if (res.status === 409) { window.location.assign("/market/account?profile=1"); return; }
    if (!res.ok) { setMsg({ ok: false, text: out.error }); return; }
    setCart([]);
    window.location.assign("/market/orders");
  }

  const total = cart.reduce((a, c) => a + c.pricePaisa * c.packs, 0);
  const needsRx = cart.some((c) => c.rx);
  return (
    <div className="stack" style={{ maxWidth: "48rem" }}>
      <h1>Find medicines near you</h1>
      <p className="muted">Only pharmacies with a licence verified by MTK Meds appear. Order online, collect in store.</p>
      <div className="form-row">
        <button type="button" className="btn" onClick={locate}>Use my location</button>
        <div className="field"><label htmlFor="city">or city</label>
          <select id="city" defaultValue="" onChange={(e) => setLoc(CITIES[e.target.value] ?? null)}>
            <option value="" disabled>Choose</option>{Object.keys(CITIES).map((c) => <option key={c}>{c}</option>)}
          </select></div>
        <div className="field grow"><label htmlFor="mq">Medicine name or salt</label>
          <input id="mq" value={q} onChange={(e) => setQ(e.target.value)} disabled={!loc} placeholder={loc ? "e.g. paracetamol" : "Choose a location first"} autoComplete="off" /></div>
      </div>
      {msg && <p className={`notice ${msg.ok ? "ok" : "block"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      <ul className="list" aria-live="polite">
        {hits.map((h) => {
          const f = stockFreshness(h.stockCheckedAt, new Date());
          return (
            <li key={`${h.branchId}-${h.packId}`}>
              <span><strong>{h.brand} {h.strength}</strong> {h.form} {h.rxRequired && <span className="pill warn">Prescription needed</span>}<br />
                <span className="muted">{h.pharmacy} · {h.branch} · {h.distanceKm} km · {f.label}{h.pickupHours ? ` · collect ${h.pickupHours}` : ""}</span><br />
                <a className="muted" href={`/market/complaint?branch=${h.branchId}&name=${encodeURIComponent(h.pharmacy)}`}>Report a problem</a>{" "}
                <span className="pill ok" title={`Licence ${h.licenceNumber}, verified ${new Date(h.licenceVerifiedAt).toLocaleDateString("en-PK")}`}>✓ Licence verified · retail pharmacy · {new Date(h.licenceVerifiedAt).toLocaleDateString("en-PK")}</span></span>
              <span><strong>{formatPKR(h.pricePaisa)}</strong> <button type="button" className="btn small" onClick={() => add(h)}>Add</button></span>
            </li>
          );
        })}
        {loc && q.trim().length >= 2 && hits.length === 0 && (answered === q
          ? <li className="muted">Not in stock at a verified pharmacy near you.</li>
          : <li className="muted">Searching…</li>)}
      </ul>
      {cart.length > 0 && (
        <section className="panel pad" aria-label="Cart">
          <h2>Your order from {cart[0]!.pharmacy}</h2>
          <ul className="list">{cart.map((c) => (
            <li key={c.packId}><span>{c.label} × {c.packs}</span><span>{formatPKR(c.pricePaisa * c.packs)} <button type="button" className="btn small" onClick={() => setCart(cart.filter((x) => x.packId !== c.packId))}>Remove</button></span></li>))}
          </ul>
          <p><strong>Total {formatPKR(total)}</strong> — {needsRx ? "the pharmacist will check your prescription and confirm the final price before anything is held for you." : "held for you for 2 hours."}</p>
          {onlineAvailable
            ? <label className="actions"><input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} /> Pay online (through our licensed payment partner) instead of at the counter</label>
            : <p className="muted">Pay at the counter when you collect.</p>}
          <button type="button" className="btn primary" onClick={() => void order()}>Place order for collection</button>
        </section>
      )}
    </div>
  );
}
