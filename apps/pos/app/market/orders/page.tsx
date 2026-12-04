"use client";

import { useCallback, useEffect, useState } from "react";
import { formatPKR, prescriptionConsentText } from "@mtk/domain";
import type { MarketOrderView } from "@mtk/server";

const STATE_TEXT: Record<string, string> = {
  awaiting_quote: "Waiting for your prescription and the pharmacist's check", quoted: "Pharmacist has confirmed — accept to hold it", reserved: "Held for you",
  ready: "Ready to collect", collected: "Collected", cancelled: "Cancelled", expired: "Hold expired", rejected: "Pharmacist could not supply this",
};

/**
 * Phone photos are often 5-12 MB; uploads are capped at 4 MB. Re-encode large JPG/PNG photos
 * at up to 2400 px on the long side (still easily readable). PDFs are sent as they are.
 */
async function shrinkPhoto(file: File): Promise<File> {
  if (!/^image\/(jpeg|png)$/.test(file.type) || file.size <= 1.5 * 1024 * 1024) return file;
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 2400 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? new File([blob], "prescription.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

export default function MyOrdersPage() {
  const [orders, setOrders] = useState<MarketOrderView[]>([]);
  const [rxs, setRxs] = useState<{ id: string; state: string; shared_order: string | null }[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    const r = await fetch("/api/market/orders", { cache: "no-store" });
    if (r.status === 401 || r.status === 409) { window.location.assign("/market/account"); return; }
    const out = await r.json(); setOrders(out.orders); setRxs(out.prescriptions);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function act(body: object, done: string) {
    const r = await fetch("/api/market/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await r.json();
    setMsg(r.ok ? { ok: true, text: done } : { ok: false, text: out.error }); await load();
  }
  async function uploadAndShare(o: MarketOrderView, picked: File) {
    const file = await shrinkPhoto(picked);
    if (file.size > 4 * 1024 * 1024) { setMsg({ ok: false, text: "file is over 4 MB; take a closer photo or use a smaller PDF" }); return; }
    const fd = new FormData(); fd.append("file", file);
    const r = await fetch("/api/market/rx", { method: "POST", body: fd });
    const out = await r.json();
    if (!r.ok) { setMsg({ ok: false, text: out.error }); return; }
    const consent = prescriptionConsentText(o.pharmacy, o.number);
    if (!window.confirm(consent)) { setMsg({ ok: true, text: "Prescription saved privately. It has not been shared." }); await load(); return; }
    await act({ action: "shareRx", id: o.id, rxId: out.id, consent }, "Prescription shared with the pharmacist");
  }

  return (
    <div className="stack" style={{ maxWidth: "48rem" }}>
      <h1>My orders</h1>
      {msg && <p className={`notice ${msg.ok ? "ok" : "block"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      <ul className="list">
        {orders.map((o) => (
          <li key={o.id} className="stack">
            <span><strong>{o.number}</strong> · {o.pharmacy} · <span className="pill neutral">{STATE_TEXT[o.state] ?? o.state}</span>
              {o.payment && <span className="pill neutral">payment {o.payment.state}</span>}<br />
              <span className="muted">{o.lines.map((l) => `${l.brand} ${l.strength} × ${l.packs}`).join(", ")} · {formatPKR(o.totalPaisa)}
                {o.holdExpiresAt && ` · held until ${new Date(o.holdExpiresAt).toLocaleString("en-PK")}`}{o.pharmacyNote && ` · Pharmacist: ${o.pharmacyNote}`}</span></span>
            <span className="actions">
              {o.state === "awaiting_quote" && !o.prescription && (
                <label className="btn small">Upload prescription<input type="file" accept="image/jpeg,image/png,application/pdf" hidden
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadAndShare(o, f); }} /></label>
              )}
              {o.prescription && <a className="btn small" href={`/api/market/rx?id=${o.prescription.id}`} target="_blank" rel="noopener">View my prescription</a>}
              {o.prescription?.state === "shared" && <button type="button" className="btn small" onClick={() => void act({ action: "withdrawRx", rxId: o.prescription!.id }, "Prescription withdrawn")}>Withdraw prescription</button>}
              {o.state === "quoted" && <button type="button" className="btn small primary" onClick={() => void act({ action: "accept", id: o.id }, "Accepted — held for you")}>Accept {formatPKR(o.totalPaisa)}</button>}
              <a className="btn small ghost" href={`/market/complaint?branch=${o.branchId}&name=${encodeURIComponent(o.pharmacy)}`}>Report a problem</a>
              {["awaiting_quote", "quoted", "reserved", "ready"].includes(o.state) && <button type="button" className="btn small" onClick={() => void act({ action: "cancel", id: o.id }, "Cancelled")}>Cancel</button>}
            </span>
          </li>
        ))}
        {orders.length === 0 && <li className="muted">No orders yet. <a href="/market">Search</a></li>}
      </ul>
      {rxs.length > 0 && <p className="muted">{rxs.length} prescription(s) on file; each is private until you share it with one pharmacy for one order.</p>}
    </div>
  );
}
