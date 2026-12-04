"use client";

import { useCallback, useEffect, useState } from "react";
import { formatPKR } from "@mtk/domain";
import { queueStatus, type QueueStatus } from "@mtk/sync";
import { sendHeartbeat, syncNow, tillDb } from "@/lib/till";

function age(iso: string | null): string {
  if (!iso) return "—";
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)} h ${mins % 60} min ago`;
}

/** Persistent connectivity and queue status (Master §1, Design §1). */
export function SyncBar({ refreshKey }: { refreshKey: number }) {
  const [online, setOnline] = useState(true);
  const [status, setStatus] = useState<QueueStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reachable, setReachable] = useState(true);

  const refresh = useCallback(async () => setStatus(await queueStatus(tillDb())), []);

  const runSync = useCallback(async () => {
    if (!navigator.onLine) return;
    setBusy(true);
    try {
      const r = await syncNow();
      setReachable(!r.networkError);
      if (!r.networkError) void sendHeartbeat();
      setMessage(r.networkError ? `Sync failed — bills are safe on this device (${r.networkError})` : r.rejected ? `${r.rejected} bill(s) need review` : null);
    } finally {
      setBusy(false);
      await refresh();
    }
  }, [refresh]);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => { setOnline(true); void runSync(); };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    const timer = window.setInterval(() => void runSync(), 30_000);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.clearInterval(timer);
    };
  }, [runSync]);

  useEffect(() => { void refresh(); }, [refresh, refreshKey]);

  return (
    <div className="syncbar" role="status" aria-live="polite">
      <span className={`pill ${online && reachable ? "ok" : "warn"}`}>
        <span aria-hidden="true">{online && reachable ? "●" : "▲"}</span>{" "}
        {!online ? "Offline · Cash and QR only" : reachable ? "Online" : "Server unreachable · Cash and QR only"}
      </span>
      <span>Pending: <strong>{status?.pendingCount ?? 0}</strong>{status && status.pendingCount > 0 ? ` (${formatPKR(status.unsyncedValue)}, oldest ${age(status.oldestPendingAt)})` : ""}</span>
      {status && status.rejectedCount > 0 && <span className="pill block">⛔ {status.rejectedCount} need review</span>}
      <span>Last sync: {age(status?.lastSyncAt ?? null)}</span>
      <button type="button" className="btn small" onClick={() => void runSync()} disabled={busy || !online}>
        {busy ? "Syncing…" : "Sync now"}
      </button>
      {message && <span className="note">{message}</span>}
    </div>
  );
}
