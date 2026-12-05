"use client";

import { useEffect, useState } from "react";
import { safetyDataStale } from "@mtk/domain";
import { exportRecovery, getMeta, importRecovery, queueStatus, type DeviceIdentity, type OutboxEntry } from "@mtk/sync";
import type { RecoveryFile } from "@mtk/domain";
import { ImportDryRun } from "@/components/ImportDryRun";
import { TillShell } from "@/components/TillShell";
import { syncNow, tillDb } from "@/lib/till";
import { Notice, type Tone } from "@/components/ui";

interface Check { label: string; ok: boolean; detail: string; required: boolean }

/** Activation wizard (Master §3): only show "Ready for offline billing" when the checks pass. */
function SetupView() {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [rejected, setRejected] = useState<OutboxEntry[]>([]);
  const [pass, setPass] = useState("");
  const [recMsg, setRecMsg] = useState<{ tone: Tone; text: string } | null>(null);

  async function doExport() {
    try {
      const file = await exportRecovery(tillDb(), pass);
      const blob = new Blob([JSON.stringify(file)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `mtk-recovery-${file.createdAt.slice(0, 19).replace(/[:T]/g, "-")}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setRecMsg({ tone: "ok", text: `Encrypted export with ${file.operationCount} unsynced operation(s) downloaded. Store it on a USB stick away from this PC, and keep the passphrase separately.` });
    } catch (err) { setRecMsg({ tone: "block", text: err instanceof Error ? err.message : "export failed" }); }
  }

  async function doImport(f: File | undefined) {
    if (!f) return;
    try {
      const file = JSON.parse(await f.text()) as RecoveryFile;
      const r = await importRecovery(tillDb(), file, pass);
      const s = await syncNow();
      setRecMsg({ tone: "ok", text: `Replayed: ${r.added} added, ${r.skipped} already here. Sync: ${s.acked} acknowledged (duplicates are safe).` });
      await run();
    } catch (err) { setRecMsg({ tone: "block", text: err instanceof Error ? err.message : "import failed" }); }
  }

  async function run() {
    const db = tillDb();
    const identity = await getMeta<DeviceIdentity>(db, "identity");
    const items = await db.catalog.count();
    const safetyAt = await getMeta<string>(db, "safetyAt");
    const persisted = (await navigator.storage?.persisted?.()) ?? false;
    const estimate = await navigator.storage?.estimate?.();
    const freeMb = estimate?.quota && estimate.usage !== undefined ? Math.round((estimate.quota - estimate.usage) / 1_048_576) : null;
    const sw = !!(await navigator.serviceWorker?.getRegistration?.())?.active;
    const status = await queueStatus(db);
    setRejected(await db.outbox.where("state").equals("rejected").toArray());
    let server = false;
    try { server = (await fetch("/api/session", { cache: "no-store" })).ok; } catch { server = false; }
    setChecks([
      { label: "Till enrolled to a branch", ok: !!identity, detail: identity ? `device ${identity.deviceId.slice(0, 8)}…` : "connect once to enrol", required: true },
      { label: "Catalogue downloaded", ok: items > 0, detail: `${items} packs on this device`, required: true },
      { label: "Safety data fresh", ok: !safetyDataStale(safetyAt ?? null, new Date()), detail: safetyAt ? `checked ${new Date(safetyAt).toLocaleString("en-PK")}` : "never", required: true },
      { label: "App available offline (service worker)", ok: sw, detail: sw ? "active" : "reload once while online", required: true },
      { label: "Storage space", ok: freeMb === null || freeMb > 200, detail: freeMb === null ? "unknown" : `${freeMb} MB free`, required: true },
      { label: "Storage protected from eviction", ok: persisted, detail: persisted ? "persistent" : "browser did not grant it — install the app to improve", required: false },
      { label: "Server reachable", ok: server, detail: server ? "yes" : "offline right now", required: false },
      { label: "No rejected bills", ok: status.rejectedCount === 0, detail: `${status.rejectedCount} need review`, required: false },
    ]);
  }
  useEffect(() => { void run(); }, []);

  const ready = checks?.filter((c) => c.required).every((c) => c.ok);
  return (
    <section className="panel pad stack">
      <h1>Till setup and readiness</h1>
      <ul className="checks">
        {checks?.map((c) => (
          <li key={c.label}><span className={`pill ${c.ok ? "ok" : c.required ? "block" : "warn"}`}>{c.ok ? "✓" : c.required ? "✕" : "!"}</span> <strong>{c.label}</strong> <span className="muted">— {c.detail}</span></li>
        ))}
      </ul>
      {checks && (ready
        ? <Notice tone="ok"><strong>Ready for offline billing</strong> (cash and QR). Still test: scan, test receipt, disconnect, reopen, test sale, reconnect.</Notice>
        : <p className="notice block" role="alert">Not ready for offline billing yet. Fix the items marked ✕.</p>)}
      <button type="button" className="btn" onClick={() => void run()}>Check again</button>
      <p className="muted">Installing in another browser creates a separate till with its own local data.</p>

      <h2>Needs review on this till</h2>
      {rejected.length === 0 ? <p className="muted">No refused operations.</p> : (
        <ul className="list">{rejected.map((r) => (
          <li key={r.opId}><span><strong>{r.type}</strong> · {new Date(r.createdAt).toLocaleString("en-PK")}<br /><span className="muted">{r.lastError}</span></span>
            <span className="pill warn">Kept for the pharmacist — never deleted</span></li>))}</ul>
      )}

      <h2>Recovery copy</h2>
      <p className="muted">Cloud backups only cover bills that reached the server. Export an encrypted copy of unsynced bills when the till has been offline for long, or before repairs. Replaying a copy never duplicates bills.</p>
      <div className="field"><label htmlFor="pp">Passphrase (at least 10 characters)</label><input id="pp" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} /></div>
      <div className="row2">
        <button type="button" className="btn" disabled={pass.length < 10} onClick={() => void doExport()}>Download encrypted copy</button>
        <label className="btn" aria-disabled={pass.length < 10} style={{ textAlign: "center" }}>
          Replay a copy… <input type="file" accept="application/json" className="sr-only" disabled={pass.length < 10} onChange={(e) => void doImport(e.target.files?.[0])} />
        </label>
      </div>
      {recMsg && <Notice tone={recMsg.tone}>{recMsg.text}</Notice>}

      <ImportDryRun />
    </section>
  );
}

export default function SetupPage() {
  return <TillShell>{() => <SetupView />}</TillShell>;
}
