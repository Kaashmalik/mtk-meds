"use client";

import { useCallback, useEffect, useState } from "react";
import { deviceAlerts, formatPKR, search, type DeviceHealth } from "@mtk/domain";
import { queueOperation, type CatalogItem } from "@mtk/sync";
import { TillShell } from "@/components/TillShell";
import { tillDb } from "@/lib/till";
import { Notice } from "@/components/ui";

interface ManageData {
  userId: string;
  role: string;
  counts: { id: string; batch: string; brand: string; expected: number; counted: number; difference: number; countedBy: string }[];
  complaints: { id: string; caseRef: string; severity: string; state: string; tags: string[]; description: string; createdAt: string }[];
  exceptions: { id: number; kind: string; quantity: number; brand: string | null; createdAt: string }[];
  devices: DeviceHealth[];
  conflicts: { id: number; opId: string; reason: string; type: string | null; receivedAt: string }[];
  currentVersion: string | null;
  supportAccess: { id: string; reason: string; minutes: number; breakGlass: boolean; approvedAt: string | null; expiresAt: string | null; active: boolean }[];
  exports: { id: string; status: string; createdAt: string }[];
  billing: { id: string; kind: string; number: string; amountPaisa: number; createdAt: string; status?: string; periodStart?: string; periodEnd?: string; coveredUntil?: string }[];
  autoRenew: boolean | null;
  staff: { userId: string; email: string | null; role: string; active: boolean }[];
}

const ROLES = ["cashier", "pharmacist", "buyer", "accountant", "owner"] as const;

const NEXT_STATE: Record<string, string[]> = {
  received: ["triaged"], triaged: ["investigating", "awaiting_information", "decision"],
  investigating: ["awaiting_information", "decision"], awaiting_information: ["investigating", "decision"],
  decision: ["remedy_in_progress", "resolved"], remedy_in_progress: ["resolved"], resolved: ["closed", "investigating"], closed: ["investigating"],
};
const SEVERITY_TONE: Record<string, string> = { critical: "block", high: "warn", routine_commerce: "neutral", routine_support: "neutral" };

function ManageView({ onChange }: { onChange: () => void }) {
  const [data, setData] = useState<ManageData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [tillName, setTillName] = useState("");
  const [newTill, setNewTill] = useState<{ name: string; id: string } | null>(null);
  const [staffEmail, setStaffEmail] = useState("");
  const [staffRole, setStaffRole] = useState<string>("cashier");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/manage", { cache: "no-store" });
      if (!res.ok) throw new Error(`server responded ${res.status}`);
      setData(await res.json()); setError(null);
    } catch (err) { setError(`Manager queue needs a connection (${err instanceof Error ? err.message : "offline"})`); }
  }, []);
  useEffect(() => { void load(); void tillDb().catalog.toArray().then(setCatalog); }, [load]);

  async function act(body: object) {
    const res = await fetch("/api/manage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await res.json();
    setMsg(res.ok ? "Saved" : out.error);
    await load();
  }

  async function enrol() {
    const res = await fetch("/api/manage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "enrolTill", name: tillName }) });
    const out = (await res.json()) as { deviceId?: string; error?: string };
    if (res.ok && out.deviceId) { setNewTill({ name: tillName, id: out.deviceId }); setTillName(""); setMsg(null); } else setMsg(out.error ?? "failed");
    await load();
  }

  async function invite() {
    const res = await fetch("/api/manage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "inviteStaff", email: staffEmail, role: staffRole }) });
    const out = (await res.json()) as { invited?: boolean; error?: string };
    if (res.ok) {
      setMsg(out.invited ? `Invitation e-mailed to ${staffEmail}. They choose a password from the link, then sign in on a till.`
        : `${staffEmail} added. They sign in with their existing password.`);
      setStaffEmail("");
    } else setMsg(out.error ?? "failed");
    await load();
  }

  async function revoke(d: DeviceHealth) {
    const warn = d.pendingCount > 0 ? `

${d.name} still holds ${d.pendingCount} unsynced bill(s). Take a recovery copy from it first if you can.` : "";
    if (!window.confirm(`Revoke ${d.name}? It will not be able to sign in or sync again.${warn}`)) return;
    await act({ action: "revokeTill", id: d.deviceId });
  }

  async function hold(lotId: string, status: "hold" | "eligible") {
    const reason = window.prompt(status === "hold" ? "Reason for the hold (required)" : "Reason for releasing (required)");
    if (!reason || reason.trim().length < 3) return;
    await queueOperation(tillDb(), "lot.hold", { lotId, status, reason: reason.trim() });
    setMsg(`Batch ${status === "hold" ? "hold" : "release"} queued — applies on sync, then reaches every till`);
    onChange();
  }

  return (
    <div className="stack">
      <h1>Manage</h1>
      {error && <p className="notice block" role="alert">{error}</p>}
      {msg && <Notice tone="ok">{msg}</Notice>}
      {data?.role === "owner" && (
        <section className="panel pad">
          <h2>MTK Meds support access</h2>
          <p className="muted">Support can only see your stock and sales records after you approve, for a limited time. They never see customer details.</p>
          <ul className="list">
            {data.supportAccess.map((e) => (
              <li key={e.id}>
                <span>{e.breakGlass && <span className="pill block">Emergency</span>} <span dir="auto">{e.reason}</span><br />
                  <span className="muted">{e.active && e.expiresAt ? `Access until ${new Date(e.expiresAt).toLocaleString("en-PK")}` : `Asks for ${e.minutes} minutes`}</span></span>
                <span className="row2">
                  {!e.approvedAt && <button type="button" className="btn small" onClick={() => void act({ action: "decideSupport", id: e.id, approve: false })}>Decline</button>}
                  {!e.approvedAt && <button type="button" className="btn small primary" onClick={() => void act({ action: "decideSupport", id: e.id, approve: true })}>Allow</button>}
                  {e.active && <button type="button" className="btn small" onClick={() => void act({ action: "revokeSupport", id: e.id })}>End access now</button>}
                </span>
              </li>
            ))}
            {data.supportAccess.length === 0 && <li className="muted">No requests.</li>}
          </ul>
        </section>
      )}
      {data?.role === "owner" && (
        <section className="panel pad">
          <h2>Subscription and bills</h2>
          <label className="actions"><input type="checkbox" checked={data.autoRenew === true}
            onChange={(e) => void act({ action: "autoRenew", approve: e.target.checked })} /> Renew automatically (we will invoice before the end date)</label>
          <ul className="list">
            {data.billing.map((d) => (
              <li key={d.id}><span><strong>{d.number}</strong> · {d.kind.replace("_", " ")} · {formatPKR(d.amountPaisa)}{d.status ? ` · ${d.status}` : ""}
                {d.periodStart ? ` · ${d.periodStart} → ${d.periodEnd}` : ""}{d.coveredUntil ? ` · paid until ${d.coveredUntil}` : ""}</span>
                <a className="btn small" href={`/doc?id=${d.id}`} target="_blank" rel="noopener">View / print</a></li>
            ))}
            {data.billing.length === 0 && <li className="muted">No invoices or receipts yet.</li>}
          </ul>
        </section>
      )}
      {data?.role === "owner" && (
        <section className="panel pad">
          <h2>Export all records</h2>
          <p className="muted">A complete copy of your pharmacy&apos;s records. Always available, whatever the subscription state.</p>
          <button type="button" className="btn" onClick={() => void act({ action: "requestExport" })}>Prepare export</button>
          <ul className="list">
            {data.exports.map((x) => (
              <li key={x.id}><span>{new Date(x.createdAt).toLocaleString("en-PK")} · {x.status}</span>
                {x.status === "ready" && <a className="btn small" href={`/api/export/${x.id}`}>Download</a>}</li>
            ))}
          </ul>
        </section>
      )}
      <section className="panel pad">
        <h2>Tills</h2>
        <ul className="list">
          {data?.devices.map((d) => {
            const alerts = deviceAlerts(d, new Date(), data.currentVersion);
            return (
              <li key={d.deviceId}>
                <span><strong>{d.name}</strong> <span className="muted">v{d.appVersion ?? "?"} · last seen {d.lastSeenAt ? new Date(d.lastSeenAt).toLocaleString("en-PK") : "never"} · {d.pendingCount} unsynced</span></span>
                <span>{alerts.length === 0 ? <span className="pill ok">✓ Healthy</span> : alerts.map((a) => <span key={a.kind} className={`pill ${a.level === "critical" ? "block" : "warn"}`}>{a.message}</span>)}
                  {data.role === "owner" && <button type="button" className="btn small" onClick={() => void revoke(d)}>Revoke</button>}</span>
              </li>
            );
          })}
        </ul>
        {data?.role === "owner" && (
          <form className="form-row" onSubmit={(e) => { e.preventDefault(); void enrol(); }}>
            <div className="field"><label htmlFor="till-name">New till name</label>
              <input id="till-name" value={tillName} maxLength={60} onChange={(e) => setTillName(e.target.value)} placeholder="Counter 2" /></div>
            <button type="submit" className="btn" disabled={!tillName.trim()}>Enrol a new till</button>
          </form>
        )}
        {newTill && (
          <Notice tone="ok">
            <strong>{newTill.name}</strong> enrolled. On that computer open MTK Meds, choose Sign in and enter this Till ID:{" "}
            <code style={{ userSelect: "all" }}>{newTill.id}</code>
          </Notice>
        )}
      </section>
      {data?.role === "owner" && (
        <section className="panel pad">
          <h2>Staff</h2>
          <p className="muted">Everyone signs in with their own e-mail. Turning someone off keeps every record they made.</p>
          <ul className="list">
            {data.staff.map((m) => (
              <li key={m.userId}>
                <span><strong dir="ltr">{m.email ?? m.userId}</strong>{m.userId === data.userId && <span className="muted"> (you)</span>}
                  {!m.active && <span className="pill warn"> Off</span>}</span>
                <span className="row2">
                  <label className="sr-only" htmlFor={`role-${m.userId}`}>Role for {m.email}</label>
                  <select id={`role-${m.userId}`} value={m.role} disabled={m.userId === data.userId}
                    onChange={(e) => void act({ action: "setStaff", id: m.userId, role: e.target.value, approve: m.active })}>
                    {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  {m.userId !== data.userId && (
                    <button type="button" className="btn small" onClick={() => void act({ action: "setStaff", id: m.userId, role: m.role, approve: !m.active })}>
                      {m.active ? "Turn off" : "Turn on"}</button>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <form className="form-row" onSubmit={(e) => { e.preventDefault(); void invite(); }}>
            <div className="field"><label htmlFor="staff-email">E-mail</label>
              <input id="staff-email" type="email" required value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} placeholder="name@example.pk" /></div>
            <div className="field"><label htmlFor="staff-role">Role</label>
              <select id="staff-role" value={staffRole} onChange={(e) => setStaffRole(e.target.value)}>
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select></div>
            <button type="submit" className="btn" disabled={!staffEmail.trim()}>Add staff</button>
          </form>
        </section>
      )}
      <section className="panel pad">
        <h2>Operations needing review</h2>
        <p className="muted">Refused or conflicting operations are kept for audit. Resolve each with what was done; nothing is deleted.</p>
        <ul className="list">
          {data?.conflicts.map((c) => (
            <li key={c.id}>
              <span><strong>{c.type ?? "operation"}</strong> · {c.reason}<br /><span className="muted">{new Date(c.receivedAt).toLocaleString("en-PK")} · {c.opId.slice(0, 8)}</span></span>
              <button type="button" className="btn small" onClick={() => {
                const note = window.prompt("What was done about this? (required)");
                if (note && note.trim().length >= 5) void act({ action: "resolveConflict", id: String(c.id), note: note.trim() });
              }}>Resolve</button>
            </li>
          ))}
          {data && data.conflicts.length === 0 && <li className="muted">Nothing to review.</li>}
        </ul>
      </section>
      <section className="panel pad">
        <h2>Count differences awaiting approval</h2>
        <ul className="list">
          {data?.counts.map((c) => (
            <li key={c.id}>
              <span>{c.brand} · batch {c.batch}: system {c.expected}, counted {c.counted} → <strong className={c.difference ? "warn-text" : ""}>{c.difference > 0 ? "+" : ""}{c.difference}</strong></span>
              {c.countedBy === data.userId ? <span className="muted">You counted this — another person must approve</span> : (
                <span className="row2"><button type="button" className="btn small" onClick={() => void act({ action: "decideCount", id: c.id, approve: false })}>Reject</button>
                  <button type="button" className="btn small primary" onClick={() => void act({ action: "decideCount", id: c.id, approve: true })}>Approve adjustment</button></span>
              )}
            </li>
          ))}
          {data && data.counts.length === 0 && <li className="muted">Nothing to approve.</li>}
        </ul>
      </section>
      <section className="panel pad">
        <h2>Complaints and safety cases</h2>
        <ul className="list">
          {data?.complaints.map((c) => (
            <li key={c.id}>
              <span><span className={`pill ${SEVERITY_TONE[c.severity]}`}>{c.severity}</span> <strong>{c.caseRef}</strong> · {c.state}<br /><span className="muted" dir="auto">{c.description}</span></span>
              <span className="row2">{(NEXT_STATE[c.state] ?? []).map((s) => (
                <button key={s} type="button" className="btn small" onClick={() => void act({ action: "complaintState", id: c.id, state: s, note: "" })}>→ {s.replace(/_/g, " ")}</button>))}</span>
            </li>
          ))}
          {data && data.complaints.length === 0 && <li className="muted">No open cases.</li>}
        </ul>
      </section>
      <section className="panel pad">
        <h2>Stock exceptions to reconcile</h2>
        <ul className="list">
          {data?.exceptions.map((e) => <li key={e.id}><span>{e.brand ?? "Unknown pack"} · {e.kind.replace(/_/g, " ")} · {e.quantity}</span><span className="muted">{new Date(e.createdAt).toLocaleString("en-PK")}</span></li>)}
          {data && data.exceptions.length === 0 && <li className="muted">No open exceptions.</li>}
        </ul>
      </section>
      <section className="panel pad">
        <h2>Batch hold / release</h2>
        <div className="field"><label htmlFor="hq">Product</label><input id="hq" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" /></div>
        <ul className="list">
          {q && search(catalog, q, 4).hits.flatMap((h) => h.item.lots.map((l) => (
            <li key={l.id}><span>{h.item.brand} {h.item.strength} · {l.batch} · exp {l.expiry} · <strong>{l.status}</strong></span>
              {l.status === "hold"
                ? <button type="button" className="btn small" onClick={() => void hold(l.id, "eligible")}>Release</button>
                : <button type="button" className="btn small" onClick={() => void hold(l.id, "hold")}>Put on hold</button>}</li>)))}
        </ul>
      </section>
    </div>
  );
}

export default function ManagePage() {
  return <TillShell>{(onChange) => <ManageView onChange={onChange} />}</TillShell>;
}
