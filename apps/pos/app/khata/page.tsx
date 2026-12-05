"use client";

import { useEffect, useState } from "react";
import { formatPKR, parseRupees } from "@mtk/domain";
import { getMeta, queueOperation, setMeta } from "@mtk/sync";
import { TillShell } from "@/components/TillShell";
import { tillDb, type CachedCustomer } from "@/lib/till";
import { Notice, type Tone } from "@/components/ui";

function KhataView({ onChange }: { onChange: () => void }) {
  const [customers, setCustomers] = useState<CachedCustomer[]>([]);
  const [payFor, setPayFor] = useState<CachedCustomer | null>(null);
  const [amount, setAmount] = useState("");
  const [form, setForm] = useState({ name: "", phone: "", limit: "" });
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);

  const [reminders, setReminders] = useState<{ due: number; sms: boolean } | null>(null);
  useEffect(() => { void getMeta<CachedCustomer[]>(tillDb(), "customers").then((c) => setCustomers(c ?? [])); }, []);
  // Owner/pharmacist only (the server refuses others); medicine names are never in reminders.
  const loadReminders = async () => {
    const r = await fetch("/api/khata-reminders", { cache: "no-store" }).catch(() => null);
    if (r?.ok) { const out = await r.json(); setReminders({ due: out.due.length, sms: out.sms }); }
  };
  useEffect(() => { void loadReminders(); }, []);
  async function sendReminders() {
    const r = await fetch("/api/khata-reminders", { method: "POST" });
    const out = await r.json();
    setMsg(r.ok ? { tone: "ok", text: `${out.sent} reminder(s) ${reminders?.sms ? "sent by SMS" : "recorded"}${out.failed ? `, ${out.failed} failed` : ""}` } : { tone: "block", text: out.error });
    await loadReminders();
  }

  async function receivePayment() {
    if (!payFor) return;
    let paisa: number;
    try { paisa = parseRupees(amount); } catch { setMsg({ tone: "block", text: "Enter a valid amount" }); return; }
    if (paisa <= 0) return;
    await queueOperation(tillDb(), "credit.payment", { customerId: payFor.id, amount: paisa });
    const next = customers.map((c) => (c.id === payFor.id ? { ...c, balance: c.balance - paisa } : c));
    await setMeta(tillDb(), "customers", next);
    setCustomers(next);
    setMsg({ tone: "ok", text: `Payment of ${formatPKR(paisa)} recorded for ${payFor.name}` });
    setPayFor(null); setAmount("");
    onChange();
  }

  async function addCustomer() {
    try {
      const limit = form.limit ? parseRupees(form.limit) : 0;
      const res = await fetch("/api/customers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: form.name, phone: form.phone, limit }) });
      if (!res.ok) throw new Error((await res.json()).error ?? "could not add customer");
      const { id } = (await res.json()) as { id: string };
      const next = [...customers, { id, name: form.name.trim(), phone: form.phone.trim() || null, limit, balance: 0 }];
      await setMeta(tillDb(), "customers", next);
      setCustomers(next);
      setForm({ name: "", phone: "", limit: "" });
      setMsg({ tone: "ok", text: "Customer added" });
    } catch (err) {
      setMsg({ tone: "block", text: `${err instanceof Error ? err.message : "failed"} (adding customers needs a connection)` });
    }
  }

  return (
    <section className="panel pad stack">
      <h1>Khata · customer credit</h1>
      {reminders && reminders.due > 0 && (
        <Notice tone="warn">{reminders.due} customer(s) owe money and have not been reminded this week.{" "}
          <button type="button" className="btn small" onClick={() => void sendReminders()}>{reminders.sms ? "Send SMS reminders" : "Mark reminded"}</button></Notice>
      )}
      <ul className="list">
        {customers.map((c) => (
          <li key={c.id}>
            <span><strong>{c.name}</strong> <span className="muted">{c.phone}</span></span>
            <span>Owes <strong className={c.balance > c.limit ? "warn-text" : ""}>{formatPKR(c.balance)}</strong> <span className="muted">/ limit {formatPKR(c.limit)}</span></span>
            <button type="button" className="btn small" onClick={() => setPayFor(c)}>Receive payment</button>
          </li>
        ))}
        {customers.length === 0 && <li className="muted">No credit customers yet.</li>}
      </ul>
      {payFor && (
        <div className="panel">
          <div className="field"><label htmlFor="amt">Amount received from {payFor.name} (PKR)</label><input id="amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></div>
          <div className="row2"><button type="button" className="btn" onClick={() => setPayFor(null)}>Cancel</button><button type="button" className="btn primary" onClick={() => void receivePayment()}>Record payment</button></div>
        </div>
      )}
      <details>
        <summary>Add a credit customer</summary>
        <div className="grid2">
          <div className="field"><label htmlFor="cn">Name</label><input id="cn" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="field"><label htmlFor="cp">Phone</label><input id="cp" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div className="field"><label htmlFor="cl">Credit limit (PKR)</label><input id="cl" inputMode="decimal" value={form.limit} onChange={(e) => setForm({ ...form, limit: e.target.value })} /></div>
        </div>
        <button type="button" className="btn" disabled={!form.name.trim()} onClick={() => void addCustomer()}>Add customer</button>
      </details>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <p className="muted">Reminders never include medicine names (gap analysis §2.3). SMS reminders arrive in Phase 4.</p>
    </section>
  );
}

export default function KhataPage() {
  return <TillShell>{(onChange) => <KhataView onChange={onChange} />}</TillShell>;
}
