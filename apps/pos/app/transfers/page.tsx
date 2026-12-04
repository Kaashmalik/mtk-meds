"use client";

import { useCallback, useEffect, useState } from "react";
import { search, unitLabel } from "@mtk/domain";
import type { CatalogItem } from "@mtk/sync";
import { TillShell } from "@/components/TillShell";
import { tillDb } from "@/lib/till";

interface Line { id: number; brand: string; strength: string; batch: string; expiry: string; qtySent: number; qtyReceived: number | null; shortageReason: string | null }
interface Transfer { id: string; fromBranch: string; fromName: string; toBranch: string; toName: string; status: string; dispatchedAt: string; note: string | null; lines: Line[] }
interface StockRequest { id: string; toBranch: string; fromBranch: string; status: string; lines: { packId: string; qty: number; brand?: string }[]; note: string | null; requestedBy: string; decisionNote: string | null; createdAt: string }
interface Suggestion { branchId: string; packId: string; brand: string; strength: string; need: number; fromBranchId: string | null; transferQty: number; buyQty: number }
interface Data { role: string; userId: string; branchId: string; branches: { id: string; name: string; city: string | null }[]; transfers: Transfer[]; requests: StockRequest[]; suggestions: Suggestion[] }

function TransfersView({ onChange }: { onChange: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [q, setQ] = useState("");
  const [to, setTo] = useState("");
  const [cart, setCart] = useState<{ lotId: string; label: string; qty: number; max: number }[]>([]);
  const [counts, setCounts] = useState<Record<number, { qty: string; reason: string }>>({});
  const [branchName, setBranchName] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/transfers", { cache: "no-store" });
    const out = await res.json();
    if (!res.ok) { setError(out.error ?? "Transfers need a connection"); return; }
    setData(out); setError(null);
  }, []);
  useEffect(() => { void load(); void tillDb().catalog.toArray().then(setCatalog); }, [load]);

  async function post(body: object, done: string) {
    const res = await fetch("/api/transfers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await res.json();
    setMsg(res.ok ? { ok: true, text: done } : { ok: false, text: out.error });
    if (res.ok) { setCart([]); setCounts({}); onChange(); }
    await load();
    return res.ok;
  }

  const others = data?.branches.filter((b) => b.id !== data.branchId) ?? [];
  const incoming = data?.transfers.filter((t) => t.toBranch === data.branchId && t.status === "in_transit") ?? [];

  return (
    <div className="stack">
      <h1>Branch transfers</h1>
      {error && <p className="notice block" role="alert">{error}</p>}
      {msg && <p className={`notice ${msg.ok ? "ok" : "block"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}

      <section className="panel pad">
        <h2>To receive here</h2>
        <p className="muted">Count what actually arrived. Any shortage needs a reason; nothing is written off silently.</p>
        {incoming.length === 0 && <p className="muted">Nothing in transit to this branch.</p>}
        {incoming.map((t) => (
          <form key={t.id} className="stack" onSubmit={(e) => {
            e.preventDefault();
            void post({ action: "receive", id: t.id, lines: t.lines.map((l) => ({ lineId: l.id, qtyReceived: Number(counts[l.id]?.qty ?? l.qtySent), reason: counts[l.id]?.reason ?? "" })) }, "Received — stock added to this branch");
          }}>
            <strong>From {t.fromName} · {new Date(t.dispatchedAt).toLocaleString("en-PK")}{t.note ? ` · ${t.note}` : ""}</strong>
            {t.lines.map((l) => {
              const c = counts[l.id] ?? { qty: String(l.qtySent), reason: "" };
              const short = Number(c.qty) < l.qtySent;
              return (
                <div key={l.id} className="form-row">
                  <span>{l.brand} {l.strength} · batch {l.batch} · exp {l.expiry} · sent {l.qtySent}</span>
                  <div className="field"><label htmlFor={`rq-${l.id}`}>Received</label>
                    <input id={`rq-${l.id}`} type="number" min={0} max={l.qtySent} value={c.qty} onChange={(e) => setCounts({ ...counts, [l.id]: { ...c, qty: e.target.value } })} /></div>
                  {short && <div className="field grow"><label htmlFor={`rr-${l.id}`}>Reason for shortage</label>
                    <input id={`rr-${l.id}`} required minLength={3} value={c.reason} onChange={(e) => setCounts({ ...counts, [l.id]: { ...c, reason: e.target.value } })} /></div>}
                </div>
              );
            })}
            <button type="submit" className="btn primary">Confirm receipt</button>
          </form>
        ))}
      </section>

      <section className="panel pad">
        <h2>Send stock to another branch</h2>
        {others.length === 0 ? <p className="muted">This pharmacy has one branch.</p> : (
          <>
            <div className="field"><label htmlFor="to">Send to</label>
              <select id="to" value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">Choose a branch</option>
                {others.map((b) => <option key={b.id} value={b.id}>{b.name}{b.city ? ` · ${b.city}` : ""}</option>)}
              </select></div>
            <div className="field"><label htmlFor="tq">Product</label><input id="tq" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" /></div>
            <ul className="list">
              {q && search(catalog, q, 5).hits.flatMap((h) => h.item.lots.filter((l) => l.status === "eligible" && l.available > 0).map((l) => (
                <li key={l.id}><span>{h.item.brand} {h.item.strength} · batch {l.batch} · exp {l.expiry} · {l.available} {unitLabel(h.item.conversion.levels.at(-1)!.unit, l.available)}</span>
                  <button type="button" className="btn small" disabled={cart.some((c) => c.lotId === l.id)}
                    onClick={() => setCart([...cart, { lotId: l.id, label: `${h.item.brand} ${h.item.strength} · ${l.batch}`, qty: 1, max: l.available }])}>Add</button></li>)))}
              {q && to && search(catalog, q, 3).hits.map((h) => (
                <li key={`req-${h.item.id}`}><span className="muted">Need {h.item.brand} {h.item.strength} here instead?</span>
                  <button type="button" className="btn small" onClick={() => {
                    const n = Math.trunc(Number(window.prompt(`How many ${unitLabel(h.item.conversion.levels.at(-1)!.unit, 2)} to request from ${others.find((b) => b.id === to)?.name}?`)));
                    if (n > 0) void post({ action: "request", from: to, lines: [{ packId: h.item.id, qty: n }] }, "Request sent to head office");
                  }}>Request from branch</button></li>))}
            </ul>
            {cart.length > 0 && (
              <form className="stack" onSubmit={(e) => { e.preventDefault(); void post({ action: "dispatch", to, lines: cart.map((c) => ({ lotId: c.lotId, qty: c.qty })) }, "Sent — the stock is now in transit"); }}>
                {cart.map((c, i) => (
                  <div key={c.lotId} className="form-row"><span>{c.label}</span>
                    <div className="field"><label htmlFor={`sq-${c.lotId}`}>Quantity (base units)</label>
                      <input id={`sq-${c.lotId}`} type="number" min={1} max={c.max} value={c.qty} onChange={(e) => setCart(cart.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)))} /></div>
                    <button type="button" className="btn small" onClick={() => setCart(cart.filter((_, j) => j !== i))}>Remove</button></div>
                ))}
                <button type="submit" className="btn primary" disabled={!to}>Dispatch</button>
              </form>
            )}
          </>
        )}
        {data?.role === "owner" && (
          <form className="form-row" onSubmit={(e) => { e.preventDefault(); void post({ action: "addBranch", name: branchName }, "Branch added"); setBranchName(""); }}>
            <div className="field"><label htmlFor="bn">New branch name</label><input id="bn" value={branchName} onChange={(e) => setBranchName(e.target.value)} /></div>
            <button type="submit" className="btn" disabled={!branchName.trim()}>Add branch</button>
          </form>
        )}
      </section>

      <section className="panel pad">
        <h2>Stock requests (head office approves)</h2>
        <ul className="list">
          {data?.requests.map((r) => {
            const name = (id: string) => data.branches.find((b) => b.id === id)?.name ?? "branch";
            return (
              <li key={r.id}><span>{name(r.toBranch)} asks {name(r.fromBranch)} for {r.lines.map((l) => `${l.brand ?? "item"} × ${l.qty}`).join(", ")}{r.note ? ` · ${r.note}` : ""}{r.decisionNote ? ` · ${r.decisionNote}` : ""}</span>
                <span className="actions">
                  <span className={`pill ${r.status === "approved" ? "ok" : r.status === "rejected" ? "block" : "neutral"}`}>{r.status}</span>
                  {r.status === "requested" && data.role === "owner" && r.requestedBy !== data.userId && <>
                    <button type="button" className="btn small" onClick={() => void post({ action: "decide", id: r.id, approve: false, note: window.prompt("Reason (optional)") ?? "" }, "Rejected")}>Reject</button>
                    <button type="button" className="btn small primary" onClick={() => void post({ action: "decide", id: r.id, approve: true }, "Approved")}>Approve</button></>}
                  {r.status === "approved" && r.fromBranch === data.branchId && (
                    <button type="button" className="btn small primary" onClick={() => void post({ action: "sendRequest", id: r.id }, "Sent first-expiry-first — now in transit")}>Send now</button>)}
                </span></li>
            );
          })}
          {data && data.requests.length === 0 && <li className="muted">No requests.</li>}
        </ul>
        {others.length > 0 && cart.length === 0 && q && (
          <p className="muted">Tip: to ask another branch for stock instead, choose it above and use “Request from branch” on a product.</p>
        )}
      </section>

      {data && data.suggestions.length > 0 && (
        <section className="panel pad">
          <h2>Replenishment suggestions</h2>
          <p className="muted">Two weeks of average sales per branch. Surplus at a sister branch is moved before buying.</p>
          <ul className="list">
            {data.suggestions.slice(0, 30).map((s) => {
              const name = (id: string | null) => data.branches.find((b) => b.id === id)?.name ?? "";
              return (
                <li key={`${s.branchId}-${s.packId}`}><span>{name(s.branchId)}: {s.brand} {s.strength} — short {s.need}
                  {s.transferQty > 0 && ` · move ${s.transferQty} from ${name(s.fromBranchId)}`}{s.buyQty > 0 && ` · buy ${s.buyQty}`}</span>
                  {s.transferQty > 0 && <button type="button" className="btn small" onClick={() => void post({ action: "request", to: s.branchId, from: s.fromBranchId, lines: [{ packId: s.packId, qty: s.transferQty }], note: "replenishment suggestion" }, "Request created")}>Request transfer</button>}</li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="panel pad">
        <h2>History</h2>
        <ul className="list">
          {data?.transfers.map((t) => (
            <li key={t.id}><span>{t.fromName} → {t.toName} · {new Date(t.dispatchedAt).toLocaleDateString("en-PK")} · {t.lines.map((l) => `${l.brand} ${l.qtySent}${l.qtyReceived !== null && l.qtyReceived < l.qtySent ? ` (received ${l.qtyReceived}: ${l.shortageReason})` : ""}`).join(", ")}</span>
              <span className={`pill ${t.status === "received" ? "ok" : t.status === "received_short" ? "warn" : "neutral"}`}>{t.status.replace("_", " ")}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function TransfersPage() {
  return <TillShell>{(onChange) => <TransfersView onChange={onChange} />}</TillShell>;
}
