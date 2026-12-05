"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { LIFECYCLE_TRANSITIONS, PLAN_CYCLES, PLAN_ENTITLEMENT_KEYS, PLAN_LIMIT_KEYS, formatPKR, planChangeProblems, type AdminRole, type PlanChanges, type TenantLifecycle } from "@mtk/domain";
import type { BillingDocument, BillingSummary, OpsPanels } from "@mtk/server";
import { Field, Notice, Row, StatusBadge, useToast } from "@/components/ui";

interface Tenant {
  id: string; name: string; lifecycle: TenantLifecycle; lifecycleReason: string | null; licenceNumber: string | null;
  licenceValidUntil: string | null; licenceVerifiedAt: string | null; subscriptionState: string | null; planId: string | null; periodEnd: string | null;
}
interface Approval { id: string; action: string; tenantId: string | null; payload: Record<string, unknown>; reason: string; requestedBy: string; approvedBy: string | null; status: string; createdAt: string; result: unknown }
interface Flag { key: string; description: string; enabled: boolean; killed: boolean; rolloutPercent: number }
interface Override { flagKey: string; scope: string; scopeId: string; enabled: boolean }
interface Health { tenantId: string; tenantName: string; lifecycle: string; subscriptionState: string | null; devices: number; silentDevices: number; pendingBills: number; oldestPendingAt: string | null; openConflicts: number; lastSeenAt: string | null }
interface Plan {
  id: string; version: number; name: string; pricePaisa: number; cycle: string; limits: Record<string, number>; entitlements: Record<string, boolean>;
  trialDays: number; graceDays: number; expiringWindowDays: number; restrictedToCancelDays: number; onThisVersion: number; onOlderVersions: number;
}
interface AdminData {
  me: { userId: string; role: AdminRole; demo: boolean };
  tenants: Tenant[]; approvals: Approval[]; flags: Flag[]; overrides: Override[]; health: Health[];
  myAccess: { id: string; tenantId: string; reason: string; approvedAt: string | null; expiresAt: string | null; revokedAt: string | null }[];
  audit: { id: number; actor: string | null; action: string; tenantId: string | null; reason: string; createdAt: string }[];
  billing: { summary: BillingSummary; documents: BillingDocument[] } | null;
  aliases: { id: number; alias: string; brand: string; strength: string; created_at: string }[];
  lasa: { name: string; display: string; group: string }[];
  ops: OpsPanels | null;
  exports: { id: string; status: string; createdAt: string; tenantName: string }[];
  templates: { template: string; lang: "en" | "ur"; subject: string; body: string; version: number }[];
  plans: Plan[];
}

/** Record a payment against an unpaid invoice, with optional proof upload. */
/** Onboard a pharmacy: owner invited by e-mail, trial started, first till created (its ID goes to the owner). */
function NewPharmacyForm({ plans, onDone }: { plans: { id: string; name: string }[]; onDone: () => Promise<void> }) {
  const [f, setF] = useState({ name: "", ownerEmail: "", branch: "Main branch", city: "", planId: plans[0]?.id ?? "core", tillName: "Counter till 1", reason: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ name: string; deviceId: string; ownerEmail: string; ownerInvited: boolean } | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "createTenant", ...f }) });
      const out = (await res.json()) as { error?: string; result?: { deviceId: string; ownerInvited: boolean } };
      if (!res.ok || !out.result) { setError(out.error ?? "could not create the pharmacy"); return; }
      setCreated({ name: f.name, deviceId: out.result.deviceId, ownerEmail: f.ownerEmail, ownerInvited: out.result.ownerInvited });
      setF({ ...f, name: "", ownerEmail: "", city: "", reason: "" });
      await onDone();
    } catch { setError("No connection."); } finally { setBusy(false); }
  }

  return (
    <details className="panel pad">
      <summary><strong>New pharmacy</strong></summary>
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <div className="form-row">
          <div className="field"><label htmlFor="np-name">Pharmacy name</label><input id="np-name" required minLength={2} maxLength={120} value={f.name} onChange={set("name")} /></div>
          <div className="field"><label htmlFor="np-owner">Owner&apos;s e-mail</label><input id="np-owner" type="email" required value={f.ownerEmail} onChange={set("ownerEmail")} /></div>
        </div>
        <div className="form-row">
          <div className="field"><label htmlFor="np-branch">First branch</label><input id="np-branch" maxLength={80} value={f.branch} onChange={set("branch")} /></div>
          <div className="field"><label htmlFor="np-city">City</label><input id="np-city" maxLength={80} value={f.city} onChange={set("city")} /></div>
          <div className="field"><label htmlFor="np-plan">Plan (trial first)</label>
            <select id="np-plan" value={f.planId} onChange={set("planId")}>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div className="field"><label htmlFor="np-till">First till</label><input id="np-till" maxLength={60} value={f.tillName} onChange={set("tillName")} /></div>
        </div>
        <div className="field"><label htmlFor="np-reason">Reason (audit log)</label>
          <input id="np-reason" required minLength={3} maxLength={500} value={f.reason} onChange={set("reason")} placeholder="Pilot agreement signed 2026-12-04" /></div>
        <p className="muted">The pharmacy starts in onboarding. Record and verify its licence before moving it to pilot or live.</p>
        {error && <p className="notice block" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>{busy ? "Creating…" : "Create pharmacy"}</button>
      </form>
      {created && (
        <Notice tone="ok">
          <p><strong>{created.name}</strong> created. {created.ownerInvited
            ? <>An invitation went to <span dir="ltr">{created.ownerEmail}</span> to choose a password.</>
            : <><span dir="ltr">{created.ownerEmail}</span> already had an account and signs in with it.</>}</p>
          <p>Give the owner this Till ID for their first counter computer: <code style={{ userSelect: "all" }}>{created.deviceId}</code></p>
        </Notice>
      )}
    </details>
  );
}

function PayForm({ invoiceId, onDone }: { invoiceId: string; onDone: (body: Record<string, unknown>) => Promise<void> }) {
  const [method, setMethod] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function submit() {
    setErr(null);
    let proofPath: string | null = null;
    if (file) {
      const fd = new FormData(); fd.append("file", file);
      const r = await fetch("/api/admin/proof", { method: "POST", body: fd });
      const out = await r.json();
      if (!r.ok) { setErr(out.error); return; }
      proofPath = out.path;
    }
    await onDone({ action: "payInvoice", id: invoiceId, method, reference, proofPath });
  }
  return (
    <form className="form-row" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <div className="field"><label htmlFor={`m-${invoiceId}`}>Method</label>
        <select id={`m-${invoiceId}`} value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="bank_transfer">Bank transfer</option><option value="raast">Raast</option><option value="cash">Cash</option>
        </select></div>
      <div className="field"><label htmlFor={`r-${invoiceId}`}>Reference</label>
        <input id={`r-${invoiceId}`} value={reference} onChange={(e) => setReference(e.target.value)} required minLength={3} /></div>
      <div className="field"><label htmlFor={`p-${invoiceId}`}>Proof (JPG, PNG, PDF)</label>
        <input id={`p-${invoiceId}`} type="file" accept="image/jpeg,image/png,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
      <button type="submit" className="btn small primary" disabled={reference.trim().length < 3}>Record payment</button>
      {err && <span className="notice block" role="alert">{err}</span>}
    </form>
  );
}

function TemplateEditor({ t, onSave }: { t: AdminData["templates"][number]; onSave: (body: Record<string, unknown>) => Promise<void> }) {
  const [subject, setSubject] = useState(t.subject);
  const [body, setBody] = useState(t.body);
  const dir = t.lang === "ur" ? "rtl" : "ltr";
  return (
    <li className="stack">
      <span><strong>{t.template}</strong> · {t.lang === "ur" ? "Urdu" : "English"} · v{t.version}</span>
      <input aria-label={`${t.template} ${t.lang} subject`} lang={t.lang} dir={dir} value={subject} onChange={(e) => setSubject(e.target.value)} />
      <textarea aria-label={`${t.template} ${t.lang} text`} lang={t.lang} dir={dir} rows={3} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />
      <span className="actions"><button type="button" className="btn small" disabled={subject === t.subject && body === t.body}
        onClick={() => void onSave({ action: "saveTemplate", template: t.template, lang: t.lang, subject, body })}>Save</button>
        <span className="muted">Placeholders: {"{{pharmacy}} {{periodEnd}} {{sellUntil}} {{amount}} {{receipt}}"}</span></span>
    </li>
  );
}

/**
 * Look-alike (LASA) list: names shown in Tall Man letters on every till, with a "check name and strength"
 * badge when two from one group appear together. Adding or fixing spelling is direct (audited);
 * removing a name weakens the check, so it is a two-person request.
 */
function LasaEditor({ rows, onSave, onRemove }: {
  rows: AdminData["lasa"];
  onSave: (body: Record<string, unknown>, done: string) => Promise<void>;
  onRemove: (name: string) => Promise<void>;
}) {
  const [f, setF] = useState({ name: "", display: "", group: "", reason: "" });
  const [filter, setFilter] = useState("");
  const name = f.name.trim().toLowerCase();
  const spellingOk = !f.display || f.display.trim().toLowerCase() === name;
  const existing = rows.find((r) => r.name === name);
  const groupClash = !!existing && !!f.group.trim() && existing.group !== f.group.trim().toLowerCase();
  const groups = new Map<string, AdminData["lasa"]>();
  for (const r of rows) {
    if (filter && !`${r.name} ${r.group}`.includes(filter.trim().toLowerCase())) continue;
    groups.set(r.group, [...(groups.get(r.group) ?? []), r]);
  }
  const ok = name.length > 0 && f.display.trim().length > 0 && spellingOk && f.group.trim().length > 0 && f.reason.trim().length >= 3 && !groupClash;
  return (
    <section className="panel pad">
      <h2>Look-alike names</h2>
      <p className="muted">Shown in Tall Man letters on every till; two names from one group shown together get a &ldquo;check name and strength&rdquo; badge.
        Tills receive changes on their next sync. Removing a name needs a second admin.</p>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (ok) void onSave({ action: "saveLasa", ...f }, existing ? "Tall Man form updated" : "Name added").then(() => setF({ name: "", display: "", group: f.group, reason: f.reason })); }}>
        <div className="form-row">
          <div className="field"><label htmlFor="lasa-name">Name</label>
            <input id="lasa-name" maxLength={80} value={f.name} placeholder="hydroxyzine" autoComplete="off"
              onChange={(e) => { const v = e.target.value; const hit = rows.find((r) => r.name === v.trim().toLowerCase()); setF({ ...f, name: v, display: hit?.display ?? f.display, group: hit?.group ?? f.group }); }} /></div>
          <div className="field"><label htmlFor="lasa-display">Tall Man form</label>
            <input id="lasa-display" maxLength={80} value={f.display} placeholder="hydrOXYzine" autoComplete="off" aria-invalid={!spellingOk}
              aria-describedby="lasa-help" onChange={(e) => setF({ ...f, display: e.target.value })} /></div>
          <div className="field"><label htmlFor="lasa-group">Group</label>
            <input id="lasa-group" maxLength={60} value={f.group} list="lasa-groups" placeholder="hydroxyzine-hydralazine" autoComplete="off"
              aria-invalid={groupClash} onChange={(e) => setF({ ...f, group: e.target.value })} />
            <datalist id="lasa-groups">{[...new Set(rows.map((r) => r.group))].map((g) => <option key={g} value={g} />)}</datalist></div>
        </div>
        <div className="field"><label htmlFor="lasa-reason">Reason (audit log)</label>
          <input id="lasa-reason" maxLength={500} value={f.reason} placeholder="ISMP list 2026; reported near miss" onChange={(e) => setF({ ...f, reason: e.target.value })} /></div>
        <p id="lasa-help" className="muted small">Tall Man form: the same letters, with the parts that differ in capitals.</p>
        {!spellingOk && <p className="notice block" role="alert">The Tall Man form must spell &ldquo;{name}&rdquo;; only capital letters may differ.</p>}
        {groupClash && <Notice tone="warn">{name} is already in group &ldquo;{existing!.group}&rdquo;. Moving it can weaken the check: request its removal first, then add it again.</Notice>}
        <span className="actions"><button type="submit" className="btn primary" disabled={!ok}>{existing ? "Update Tall Man form" : "Add name"}</button></span>
      </form>
      <div className="field"><label htmlFor="lasa-filter">Filter</label>
        <input id="lasa-filter" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Name or group" /></div>
      {rows.length === 0 ? <p className="muted">The list is empty.</p> : (
        <ul className="list">
          {[...groups.entries()].map(([g, members]) => (
            <li key={g}>
              <span><span className="muted small">{g}</span>{" "}{members.length < 2 && <span className="pill warn">only one name: no pair to flag</span>}<br />
                {members.map((m, i) => (
                  <span key={m.name}>{i > 0 && " · "}<strong>{m.display}</strong>{" "}
                    <button type="button" className="btn small ghost" aria-label={`Request removal of ${m.name}`} onClick={() => void onRemove(m.name)}>Remove…</button></span>
                ))}</span>
            </li>
          ))}
          {groups.size === 0 && <li className="muted">No names match.</li>}
        </ul>
      )}
    </section>
  );
}

const LIMIT_LABELS: Record<string, string> = { branches: "Branches", registers: "Tills", users: "Staff accounts" };
const ENTITLEMENT_LABELS: Record<string, string> = { owner_mobile: "Owner dashboard", transfers: "Branch transfers" };

/** Only the fields that differ from the current version (what the second admin approves). */
function planDiff(p: Plan, f: PlanForm): PlanChanges {
  const c: PlanChanges = {};
  if (f.name.trim() !== p.name) c.name = f.name.trim();
  const price = Math.round(Number(f.rupees) * 100);
  if (price !== p.pricePaisa) c.pricePaisa = price;
  if (f.cycle !== p.cycle) c.cycle = f.cycle as NonNullable<PlanChanges["cycle"]>;
  for (const [k, v] of [["trialDays", f.trialDays], ["graceDays", f.graceDays], ["expiringWindowDays", f.expiringWindowDays], ["restrictedToCancelDays", f.restrictedToCancelDays]] as const) {
    if (Number(v) !== p[k]) c[k] = Number(v);
  }
  for (const k of PLAN_LIMIT_KEYS) if (Number(f.limits[k]) !== p.limits[k]) (c.limits ??= {})[k] = Number(f.limits[k]);
  for (const k of PLAN_ENTITLEMENT_KEYS) if (f.entitlements[k] !== (p.entitlements[k] === true)) (c.entitlements ??= {})[k] = f.entitlements[k] === true;
  return c;
}
interface PlanForm {
  name: string; rupees: string; cycle: string; trialDays: string; graceDays: string; expiringWindowDays: string; restrictedToCancelDays: string;
  limits: Record<string, string>; entitlements: Record<string, boolean>;
}
const formOf = (p: Plan): PlanForm => ({
  name: p.name, rupees: String(p.pricePaisa / 100), cycle: p.cycle, trialDays: String(p.trialDays), graceDays: String(p.graceDays),
  expiringWindowDays: String(p.expiringWindowDays), restrictedToCancelDays: String(p.restrictedToCancelDays),
  limits: Object.fromEntries(PLAN_LIMIT_KEYS.map((k) => [k, String(p.limits[k] ?? "")])),
  entitlements: Object.fromEntries(PLAN_ENTITLEMENT_KEYS.map((k) => [k, p.entitlements[k] === true])),
});

/** Plan catalogue: every change is a two-person request that creates the next version. */
function PlansPanel({ plans, canEdit, onPropose }: { plans: Plan[]; canEdit: boolean; onPropose: (planId: string, changes: PlanChanges) => Promise<void> }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [f, setF] = useState<PlanForm | null>(null);
  const plan = plans.find((p) => p.id === editing);
  const diff = plan && f ? planDiff(plan, f) : {};
  const problems = plan && f ? (Object.keys(diff).length ? planChangeProblems(diff) : []) : [];
  // The domain check's messages start with these words; show each one under its own field.
  const PROBLEM_PREFIX = { trialDays: "trial days", graceDays: "grace days", expiringWindowDays: "expiring window", restrictedToCancelDays: "restricted-to-cancel" } as const;
  const num = (k: keyof typeof PROBLEM_PREFIX, label: string) => f && (
    <Field id={`pl-${k}`} label={label} error={problems.find((x) => x.startsWith(PROBLEM_PREFIX[k])) ?? null}>
      {(p) => <input {...p} type="number" min={0} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}
    </Field>
  );
  return (
    <section className="panel pad stack">
      <h2>Plans</h2>
      <p className="muted">A change creates the next version after a second super admin approves it. Pharmacies already subscribed keep their version until they change plan.</p>
      <ul className="list">
        {plans.map((p) => (
          <Row key={p.id}
            title={<><strong>{p.name}</strong> <span className="muted">({p.id} v{p.version})</span> · {formatPKR(p.pricePaisa)} / {p.cycle}
              {" "}<StatusBadge tone="neutral">{p.onThisVersion} on this version</StatusBadge>{p.onOlderVersions > 0 && <> <StatusBadge tone="neutral">{p.onOlderVersions} on older versions</StatusBadge></>}</>}
            meta={<>Trial {p.trialDays} days · grace {p.graceDays} days · &ldquo;expiring&rdquo; from {p.expiringWindowDays} days before · cancelled {p.restrictedToCancelDays} days after restriction ·{" "}
              {PLAN_LIMIT_KEYS.map((k) => `${LIMIT_LABELS[k]} ${p.limits[k] ?? "—"}`).join(" · ")} ·{" "}
              {PLAN_ENTITLEMENT_KEYS.filter((k) => p.entitlements[k]).map((k) => ENTITLEMENT_LABELS[k]).join(", ") || "no extras"}</>}
            actions={canEdit && editing !== p.id ? <button type="button" className="btn small" onClick={() => { setEditing(p.id); setF(formOf(p)); }}>Propose changes…</button> : undefined}>
            {editing === p.id && f && (
              <form className="stack" onSubmit={(e) => { e.preventDefault(); if (Object.keys(diff).length && !problems.length) void onPropose(p.id, diff).then(() => setEditing(null)); }}>
                <div className="form-row">
                  <div className="field"><label htmlFor="pl-name">Name</label><input id="pl-name" value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
                  <div className="field"><label htmlFor="pl-price">Price (rupees)</label><input id="pl-price" type="number" min={0} step="0.01" value={f.rupees} onChange={(e) => setF({ ...f, rupees: e.target.value })} /></div>
                  <div className="field"><label htmlFor="pl-cycle">Cycle</label>
                    <select id="pl-cycle" value={f.cycle} onChange={(e) => setF({ ...f, cycle: e.target.value })}>{PLAN_CYCLES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
                </div>
                <div className="form-row">
                  {num("trialDays", "Trial days")}{num("graceDays", "Grace days")}{num("expiringWindowDays", "\u201cExpiring\u201d window (days)")}{num("restrictedToCancelDays", "Restricted → cancelled (days)")}
                </div>
                <div className="form-row">
                  {PLAN_LIMIT_KEYS.map((k) => (
                    <div className="field" key={k}><label htmlFor={`pl-l-${k}`}>{LIMIT_LABELS[k]}</label>
                      <input id={`pl-l-${k}`} type="number" min={1} value={f.limits[k]} onChange={(e) => setF({ ...f, limits: { ...f.limits, [k]: e.target.value } })} /></div>
                  ))}
                  {PLAN_ENTITLEMENT_KEYS.map((k) => (
                    <label className="check" key={k}><input type="checkbox" checked={f.entitlements[k]} onChange={(e) => setF({ ...f, entitlements: { ...f.entitlements, [k]: e.target.checked } })} /> {ENTITLEMENT_LABELS[k]}</label>
                  ))}
                </div>
                {Object.keys(diff).length > 0 && <p className="muted small">Changes: <code>{JSON.stringify(diff)}</code></p>}
                {problems.length > 0 && <p className="notice block" role="alert">{problems.join("; ")}</p>}
                <span className="actions">
                  <button type="submit" className="btn primary" disabled={!Object.keys(diff).length || problems.length > 0}>Request approval</button>
                  <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
                </span>
              </form>
            )}
          </Row>
        ))}
      </ul>
    </section>
  );
}

const JOB_LABELS: Record<string, string> = { backup: "Database backup", subscription_expiry: "Subscription job", restore_drill: "Restore drill" };

/** Operations: scheduled jobs (backups, restore drills), payment webhooks, error sources, till responsiveness, open alerts. */
function OpsPanel({ ops }: { ops: OpsPanels }) {
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-PK") : "never");
  return (
    <section className="panel pad stack">
      <h2>Operations</h2>
      {ops.openAlerts.length > 0 && (
        <ul className="list" aria-label="Open alerts">
          {ops.openAlerts.map((a) => (
            <li key={a.key}><span><span className={`pill ${a.level === "critical" ? "block" : "warn"}`}>{a.level}</span> {a.message}</span>
              <span className="muted small">since {when(a.firstSeenAt)}</span></li>
          ))}
        </ul>
      )}
      <div className="tiles">
        {ops.jobs.map((j) => (
          <div className="tile" key={j.job}>
            <span className="muted">{JOB_LABELS[j.job] ?? j.job}</span>
            <strong>{j.overdue ? <span className="pill block">Overdue</span> : <span className="pill ok">On time</span>}</strong>
            <span className="small">Last good run: {when(j.lastOkAt)}</span>
            {j.lastFailedAt && (!j.lastOkAt || j.lastFailedAt > j.lastOkAt) && <span className="small warn-text"> Last run failed {when(j.lastFailedAt)}{j.lastDetail ? `: ${j.lastDetail}` : ""}</span>}
            {j.overdue && <span className="small muted"> Runbook: {j.runbook}</span>}
          </div>
        ))}
        <div className="tile">
          <span className="muted">Till responsiveness (INP p75)</span>
          <strong>{ops.inp.p75Ms === null ? "—" : `${ops.inp.p75Ms} ms`}{" "}
            {ops.inp.p75Ms !== null && (ops.inp.p75Ms <= 200 ? <span className="pill ok">≤ 200 ms</span> : <span className="pill warn">over 200 ms</span>)}</strong>
          <span className="small">{ops.inp.tillsReporting} till{ops.inp.tillsReporting === 1 ? "" : "s"} reporting in the last 24 h</span>
        </div>
        <div className="tile">
          <span className="muted">Payment webhooks</span>
          <strong>{ops.webhooks.failures24h > 0 ? <span className="pill block">{ops.webhooks.failures24h} failed (24 h)</span> : <span className="pill ok">No failures (24 h)</span>}</strong>
          <span className="small">{ops.webhooks.byProvider.length === 0 ? "No provider connected yet"
            : ops.webhooks.byProvider.map((p) => `${p.provider}: ${p.events7d} in 7 days, last ${when(p.lastAt)}`).join(" · ")}</span>
        </div>
      </div>
      {ops.inp.overTarget.length > 0 && (
        <details><summary>Slow tills ({ops.inp.overTarget.length})</summary>
          <ul className="list">{ops.inp.overTarget.map((t) => <li key={`${t.tenantName}|${t.till}`}><span>{t.tenantName} · {t.till}</span><span className="pill warn">{t.inpP75Ms} ms</span></li>)}</ul>
        </details>
      )}
      {ops.webhooks.recentFailures.length > 0 && (
        <details><summary>Recent webhook failures</summary>
          <ul className="list">{ops.webhooks.recentFailures.map((f, i) => <li key={i}><span>{f.detail ?? "—"}</span><span className="muted small">{when(f.at)}</span></li>)}</ul>
        </details>
      )}
      {ops.errors24h.length > 0 && (
        <details><summary>Errors in the last 24 h by source</summary>
          <ul className="list">{ops.errors24h.map((e) => <li key={e.source}><span>{e.source}</span><strong>{e.count}</strong></li>)}</ul>
        </details>
      )}
    </section>
  );
}

const DEMO_ADMINS = ["super_admin", "super_admin_2", "billing", "support", "verification", "safety_officer", "auditor"];
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-PK") : "—");
const short = (id: string | null) => (id ? id.slice(0, 8) : "—");

/** Two-person actions an admin can start from a pharmacy row, with the payload they need. */
const TENANT_REQUESTS: { kind: string; label: string; ask?: { key: string; prompt: string } }[] = [
  { kind: "subscription.suspend", label: "Suspend subscription" },
  { kind: "subscription.reactivate", label: "Reactivate subscription" },
  { kind: "subscription.comp_period", label: "Give free days", ask: { key: "days", prompt: "How many free days?" } },
  { kind: "subscription.custom_price", label: "Custom price", ask: { key: "pricePaisa", prompt: "Monthly price in rupees?" } },
  { kind: "tenant.bulk_export", label: "Full export" },
  { kind: "support.break_glass", label: "Break-glass access", ask: { key: "minutes", prompt: "Minutes (max 240)?" } },
  { kind: "tenant.delete", label: "Archive pharmacy" },
];

export default function AdminPage() {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [flagForm, setFlagForm] = useState({ key: "", description: "", enabled: false, rolloutPercent: 0 });
  const toast = useToast();

  const load = useCallback(async () => {
    const res = await fetch("/api/admin", { cache: "no-store" });
    if (res.status === 401) { window.location.assign("/admin/login"); return; }
    const out = await res.json();
    if (!res.ok) { setError(out.error ?? `server responded ${res.status}`); return; }
    setData(out); setError(null);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function act(body: Record<string, unknown>, done = "Done") {
    const res = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await res.json();
    setMsg(res.ok ? { ok: true, text: out.result && typeof out.result === "object" ? `${done}: ${JSON.stringify(out.result)}` : done } : { ok: false, text: out.error });
    // The detailed result stays at the top of the page; the toast shows (and speaks) it where the admin is.
    toast(res.ok ? done : (out.error ?? "Could not complete that"), res.ok ? "ok" : "block");
    await load();
  }
  const reason = (what: string) => {
    const r = window.prompt(`Reason for ${what} (required, written to the audit log)`);
    return r && r.trim().length >= 3 ? r.trim() : null;
  };

  async function startRequest(kind: string, tenantId: string | null, ask?: { key: string; prompt: string }, extra: Record<string, unknown> = {}) {
    const payload: Record<string, unknown> = { ...extra };
    if (ask) {
      const v = window.prompt(ask.prompt);
      if (!v || !Number.isFinite(Number(v)) || Number(v) <= 0) return;
      payload[ask.key] = ask.key === "pricePaisa" ? Math.round(Number(v) * 100) : Math.round(Number(v));
    }
    const r = reason(kind); if (!r) return;
    await act({ action: "requestApproval", kind, tenantId, payload, reason: r }, "Request created — a second admin must approve");
  }

  async function switchAdmin(admin: string) {
    await fetch("/api/admin/demo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ admin }) });
    setMsg(null); await load();
  }
  async function signOut() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    window.location.assign("/admin/login");
  }

  const role = data?.me.role;
  const is = (...r: AdminRole[]) => !!role && r.includes(role);
  const tenantName = (id: string | null) => data?.tenants.find((t) => t.id === id)?.name ?? short(id);

  return (
    <div className="shell">
      <header className="topbar">
        <strong className="brand">MTK Meds · Admin</strong>
        <span className="role">
          {data?.me.demo ? (
            <>
              <label htmlFor="demo-admin" className="muted">Demo admin</label>
              <select id="demo-admin" onChange={(e) => void switchAdmin(e.target.value)} defaultValue="">
                <option value="" disabled>{role}</option>
                {DEMO_ADMINS.map((a) => <option key={a} value={a}>{a.replace(/_/g, " ")}</option>)}
              </select>
            </>
          ) : <span className="pill neutral">{role?.replace(/_/g, " ")}</span>}
          <button type="button" className="btn small" onClick={() => void signOut()}>Sign out</button>
        </span>
      </header>
      <main className="stack pad">
        <h1>Control plane</h1>
        {error && <p className="notice block" role="alert">{error}</p>}
        {msg && <p className={`notice ${msg.ok ? "ok" : "block"}`}>{msg.text}</p>}

        {data && data.health.length > 0 && (
          <section className="panel pad">
            <h2>Platform health</h2>
            <table className="admin-table">
              <thead><tr><th scope="col">Pharmacy</th><th scope="col">State</th><th scope="col">Tills</th><th scope="col">Silent tills</th><th scope="col">Unsynced bills</th><th scope="col">Oldest unsynced</th><th scope="col">Review queue</th><th scope="col">Last seen</th></tr></thead>
              <tbody>
                {data.health.map((h) => (
                  <tr key={h.tenantId}>
                    <td>{h.tenantName}</td><td>{h.lifecycle} · {h.subscriptionState ?? "no plan"}</td><td>{h.devices}</td>
                    <td>{h.silentDevices > 0 ? <span className="pill warn">{h.silentDevices}</span> : 0}</td>
                    <td>{h.pendingBills}</td><td>{fmt(h.oldestPendingAt)}</td>
                    <td>{h.openConflicts > 0 ? <span className="pill block">{h.openConflicts}</span> : 0}</td><td>{fmt(h.lastSeenAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {data?.ops && <OpsPanel ops={data.ops} />}

        {data && is("super_admin", "billing", "auditor") && (
          <PlansPanel plans={data.plans} canEdit={is("super_admin")}
            onPropose={(planId, changes) => startRequest("plan.update", null, undefined, { planId, changes })} />
        )}

        {data?.billing && (
          <section className="panel pad">
            <h2>Billing</h2>
            <div className="tiles">
              <div className="tile"><span className="muted">MRR</span><strong>{formatPKR(data.billing.summary.mrrPaisa)}</strong></div>
              <div className="tile"><span className="muted">Revenue at risk</span><strong>{formatPKR(data.billing.summary.revenueAtRiskPaisa)}</strong></div>
              <div className="tile"><span className="muted">Unpaid invoices</span><strong>{data.billing.summary.unpaidInvoices}</strong></div>
              <div className="tile"><span className="muted">Churned (30 days)</span><strong>{data.billing.summary.churnedLast30Days}</strong></div>
              <div className="tile"><span className="muted">Failed notices (7 days)</span><strong>{data.billing.summary.failedNoticesLast7Days}</strong></div>
              {Object.entries(data.billing.summary.counts).map(([k, n]) => <div key={k} className="tile"><span className="muted">{k}</span><strong>{n}</strong></div>)}
            </div>
            {([["Expiring this week", data.billing.summary.expiringThisWeek], ["In grace", data.billing.summary.inGrace], ["Restricted", data.billing.summary.restricted]] as const).map(([label, list]) => (
              <p key={label}><strong>{label}:</strong> {list.length ? list.map((x) => `${x.name} (${x.periodEnd})`).join(", ") : "none"}</p>
            ))}
            <h3>Documents</h3>
            <ul className="list">
              {data.billing.documents.map((d) => (
                <li key={d.id} className="stack">
                  <span><strong>{d.number}</strong> · {d.kind.replace("_", " ")} · {d.tenantName} · {formatPKR(d.amountPaisa)}
                    {d.status && ` · ${d.status}`}{d.periodStart && ` · ${d.periodStart} → ${d.periodEnd}`}{d.coveredUntil && ` · paid until ${d.coveredUntil}`}{" "}
                    <a href={`/doc?id=${d.id}`} target="_blank" rel="noopener">Print</a></span>
                  {d.kind === "invoice" && is("billing") && d.status === "issued" && <>
                    <PayForm invoiceId={d.id} onDone={(body) => act(body, "Payment recorded")} />
                    <span className="actions"><button type="button" className="btn small" onClick={() => { const r = reason("voiding"); if (r) void act({ action: "voidInvoice", id: d.id, reason: r }, "Voided"); }}>Void</button></span>
                  </>}
                  {d.kind === "invoice" && is("billing") && d.status === "paid" && (
                    <span className="actions"><button type="button" className="btn small" onClick={() => {
                      const rupees = Number(window.prompt("Credit amount in rupees")); if (!(rupees > 0)) return;
                      const r = reason("the credit note"); if (r) void act({ action: "creditNote", id: d.id, amountPaisa: Math.round(rupees * 100), reason: r }, "Credit note issued");
                    }}>Credit note</button></span>
                  )}
                </li>
              ))}
              {data.billing.documents.length === 0 && <li className="muted">No documents yet.</li>}
            </ul>
          </section>
        )}

        {data && is("verification", "super_admin") && <NewPharmacyForm plans={data.plans} onDone={load} />}

        <section className="panel pad">
          <h2>Pharmacies</h2>
          <ul className="list">
            {data?.tenants.map((t) => {
              const moves = Object.keys(LIFECYCLE_TRANSITIONS[t.lifecycle] ?? {}) as TenantLifecycle[];
              return (
                <li key={t.id} className="stack">
                  <span>
                    <strong>{t.name}</strong> <span className="pill neutral">{t.lifecycle}</span>{" "}
                    {t.subscriptionState && <span className="pill neutral">{t.planId} · {t.subscriptionState} · paid to {t.periodEnd}</span>}<br />
                    <span className="muted">
                      Licence {t.licenceNumber ?? "not recorded"} · valid to {t.licenceValidUntil ?? "—"} · {t.licenceVerifiedAt ? `verified ${fmt(t.licenceVerifiedAt)}` : "not verified"}
                      {t.lifecycleReason && ` · last change: ${t.lifecycleReason}`} · <code>{t.id}</code>
                    </span>
                  </span>
                  <span className="actions">
                    {is("verification", "super_admin") && (
                      <button type="button" className="btn small" onClick={() => {
                        const n = window.prompt("Licence number", t.licenceNumber ?? ""); if (!n) return;
                        const d = window.prompt("Valid until (YYYY-MM-DD)", t.licenceValidUntil ?? ""); if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
                        const r = reason("licence verification"); if (r) void act({ action: "verifyLicence", tenantId: t.id, licenceNumber: n, validUntil: d, reason: r }, "Licence recorded");
                      }}>Record licence</button>
                    )}
                    {moves.map((to) => (
                      <button key={to} type="button" className="btn small" onClick={() => {
                        const r = reason(`moving ${t.name} to ${to}`); if (r) void act({ action: "lifecycle", tenantId: t.id, to, reason: r }, `Moved to ${to}`);
                      }}>→ {to}</button>
                    ))}
                    {is("billing", "super_admin") && (
                      <button type="button" className="btn small" onClick={() => {
                        const p = window.prompt(`New plan (${data.plans.map((x) => `${x.id} ${formatPKR(x.pricePaisa)}/${x.cycle}`).join(", ")})`); if (!p) return;
                        const r = reason("the plan change"); if (r) void act({ action: "changePlan", tenantId: t.id, planId: p.trim(), reason: r }, "Plan changed");
                      }}>Change plan</button>
                    )}
                    {is("billing") && (
                      <button type="button" className="btn small" onClick={() => {
                        const c = Number(window.prompt("How many billing cycles?", "1")); if (!(c >= 1 && c <= 12)) return;
                        void act({ action: "issueInvoice", tenantId: t.id, cycles: c }, "Invoice issued");
                      }}>Issue invoice</button>
                    )}
                    {is("support", "super_admin") && (
                      <button type="button" className="btn small" onClick={() => {
                        const m = Number(window.prompt("Minutes of access to ask the owner for (5–240)", "30")); if (!(m >= 5 && m <= 240)) return;
                        const r = reason("support access"); if (r) void act({ action: "requestSupport", tenantId: t.id, minutes: m, reason: r }, "Asked the owner — access starts when they allow it");
                      }}>Ask for support access</button>
                    )}
                    {TENANT_REQUESTS.map((x) => (
                      <button key={x.kind} type="button" className="btn small" onClick={() => void startRequest(x.kind, t.id, x.ask)}>{x.label}</button>
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="panel pad">
          <h2>Two-person approvals</h2>
          <p className="muted">Nobody can approve their own request. After approval, the requester or approver runs it; approvals lapse after 7 days.</p>
          <div className="actions">
            <button type="button" className="btn small" onClick={() => {
              const key = window.prompt("Setting (e.g. safety_staleness_hours)"); if (!key) return;
              const raw = window.prompt("New value (JSON)"); if (raw === null) return;
              try { void startRequest("config.global_change", null, undefined, { key, value: JSON.parse(raw) }); } catch { setMsg({ ok: false, text: "Value must be valid JSON" }); }
            }}>Change a global setting</button>
            <button type="button" className="btn small" onClick={() => {
              const packId = window.prompt("Trade pack id to recall"); if (!packId) return;
              const batch = window.prompt("Batch (leave empty for every batch)") ?? "";
              void startRequest("safety.recall_broadcast", null, undefined, batch.trim() ? { packId, batch: batch.trim() } : { packId });
            }}>Broadcast a recall</button>
          </div>
          <ul className="list">
            {data?.approvals.map((a) => (
              <li key={a.id}>
                <span><span className={`pill ${a.status === "pending" ? "warn" : a.status === "rejected" ? "block" : "ok"}`}>{a.status}</span>{" "}
                  <strong>{a.action}</strong> · {a.tenantId ? tenantName(a.tenantId) : "platform"} · <span dir="auto">{a.reason}</span><br />
                  <span className="muted">{fmt(a.createdAt)} · by {a.requestedBy === data.me.userId ? "you" : short(a.requestedBy)} · {JSON.stringify(a.payload)}{a.result ? ` → ${JSON.stringify(a.result)}` : ""}</span></span>
                <span className="actions">
                  {a.status === "pending" && is("super_admin") && a.requestedBy !== data.me.userId && <>
                    <button type="button" className="btn small" onClick={() => { const r = reason("rejecting"); if (r) void act({ action: "reject", id: a.id, reason: r }, "Rejected"); }}>Reject</button>
                    <button type="button" className="btn small primary" onClick={() => void act({ action: "approve", id: a.id }, "Approved")}>Approve</button>
                  </>}
                  {a.status === "pending" && a.requestedBy === data.me.userId && <span className="muted">Waiting for a second admin</span>}
                  {a.status === "approved" && (a.requestedBy === data.me.userId || a.approvedBy === data.me.userId) && (
                    <button type="button" className="btn small primary" onClick={() => { if (window.confirm(`Run ${a.action} now?`)) void act({ action: "execute", id: a.id }, "Executed"); }}>Run now</button>
                  )}
                </span>
              </li>
            ))}
            {data && data.approvals.length === 0 && <li className="muted">No requests.</li>}
          </ul>
        </section>

        <section className="panel pad">
          <h2>Feature flags</h2>
          <ul className="list">
            {data?.flags.map((f) => (
              <li key={f.key}>
                <span><strong>{f.key}</strong> {f.killed ? <span className="pill block">Killed</span> : f.enabled ? <span className="pill ok">On</span> : <span className="pill neutral">Off</span>}{" "}
                  {f.rolloutPercent > 0 && <span className="pill neutral">rollout {f.rolloutPercent}%</span>}<br />
                  <span className="muted">{f.description} · overrides: {data.overrides.filter((o) => o.flagKey === f.key).map((o) => `${o.scope}:${o.scope === "tenant" ? tenantName(o.scopeId) : o.scopeId}=${o.enabled ? "on" : "off"}`).join(", ") || "none"}</span></span>
                <span className="actions">
                  {is("super_admin", "safety_officer") && (
                    <button type="button" className={`btn small ${f.killed ? "" : "danger"}`} onClick={() => { const r = reason(f.killed ? "lifting the kill switch" : "killing this feature"); if (r) void act({ action: "kill", key: f.key, killed: !f.killed, reason: r }, f.killed ? "Kill switch lifted" : "Feature killed everywhere"); }}>
                      {f.killed ? "Lift kill switch" : "Kill switch"}</button>
                  )}
                  {is("super_admin") && (
                    <button type="button" className="btn small" onClick={() => {
                      const scope = window.prompt("Override scope: plan, tenant or branch"); if (!scope || !["plan", "tenant", "branch"].includes(scope)) return;
                      const scopeId = window.prompt(`${scope} id`); if (!scopeId) return;
                      const v = window.prompt("on, off, or clear"); if (!v || !["on", "off", "clear"].includes(v)) return;
                      void act({ action: "setOverride", key: f.key, scope, scopeId: scopeId.trim(), enabled: v === "clear" ? null : v === "on" }, "Override saved");
                    }}>Override</button>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {is("super_admin") && (
            <form className="form-row" onSubmit={(e) => { e.preventDefault(); void act({ action: "saveFlag", ...flagForm }, "Flag saved"); }}>
              <div className="field"><label htmlFor="fk">Key</label><input id="fk" value={flagForm.key} pattern="[a-z][a-z0-9_.]{2,60}" onChange={(e) => setFlagForm({ ...flagForm, key: e.target.value })} /></div>
              <div className="field grow"><label htmlFor="fd">Description</label><input id="fd" value={flagForm.description} onChange={(e) => setFlagForm({ ...flagForm, description: e.target.value })} /></div>
              <div className="field"><label htmlFor="fr">Rollout %</label><input id="fr" type="number" min={0} max={100} value={flagForm.rolloutPercent} onChange={(e) => setFlagForm({ ...flagForm, rolloutPercent: Number(e.target.value) })} /></div>
              <label className="actions"><input type="checkbox" checked={flagForm.enabled} onChange={(e) => setFlagForm({ ...flagForm, enabled: e.target.checked })} /> On for everyone</label>
              <button type="submit" className="btn" disabled={!flagForm.key}>Save flag</button>
            </form>
          )}
        </section>

        {data && data.exports.length > 0 && (
          <section className="panel pad">
            <h2>Full exports</h2>
            <ul className="list">
              {data.exports.map((x) => (
                <li key={x.id}><span>{x.tenantName} · {fmt(x.createdAt)} · {x.status}</span>
                  {x.status === "ready" && <a className="btn small" href={`/api/export/${x.id}`}>Download</a>}</li>
              ))}
            </ul>
          </section>
        )}

        {data && data.aliases.length > 0 && (
          <section className="panel pad">
            <h2>Search aliases to review</h2>
            <p className="muted">Spellings staff typed before choosing a pack. Approving adds the alias to every pharmacy&apos;s search.</p>
            <ul className="list">
              {data.aliases.map((a) => (
                <li key={a.id}><span>&ldquo;{a.alias}&rdquo; → <strong>{a.brand} {a.strength}</strong></span>
                  <span className="actions"><button type="button" className="btn small" onClick={() => void act({ action: "reviewAlias", id: a.id, approve: false }, "Rejected")}>Reject</button>
                    <button type="button" className="btn small primary" onClick={() => void act({ action: "reviewAlias", id: a.id, approve: true }, "Alias approved")}>Approve</button></span></li>
              ))}
            </ul>
          </section>
        )}

        {data && is("catalogue_steward", "super_admin") && (
          <LasaEditor rows={data.lasa} onSave={(b, done) => act(b, done)}
            onRemove={(name) => startRequest("safety.lasa_remove", null, undefined, { name })} />
        )}

        {data && data.templates.length > 0 && (
          <section className="panel pad">
            <h2>Notice templates</h2>
            <p className="muted">Sent by SMS, e-mail and in-app. Never include medicine or patient details.</p>
            <ul className="list">{data.templates.map((t) => <TemplateEditor key={`${t.template}-${t.lang}-${t.version}`} t={t} onSave={(b) => act(b, "Template saved")} />)}</ul>
          </section>
        )}

        {data && data.myAccess.length > 0 && (
          <section className="panel pad">
            <h2>My support access</h2>
            <ul className="list">
              {data.myAccess.map((e) => (
                <li key={e.id}><span>{tenantName(e.tenantId)} · <span dir="auto">{e.reason}</span></span>
                  <span className="muted">{e.revokedAt ? "ended" : e.approvedAt ? `until ${fmt(e.expiresAt)}` : "waiting for the owner"}</span></li>
              ))}
            </ul>
          </section>
        )}

        {data && data.audit.length > 0 && (
          <section className="panel pad">
            <h2>Audit log</h2>
            <table className="admin-table">
              <thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Pharmacy</th><th scope="col">Reason</th></tr></thead>
              <tbody>{data.audit.map((a) => <tr key={a.id}><td>{fmt(a.createdAt)}</td><td>{a.actor ? short(a.actor) : "system"}</td><td>{a.action}</td><td>{a.tenantId ? tenantName(a.tenantId) : "—"}</td><td dir="auto">{a.reason}</td></tr>)}</tbody>
            </table>
          </section>
        )}
      </main>
    </div>
  );
}
