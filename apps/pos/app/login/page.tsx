"use client";

import { useEffect, useState, type FormEvent } from "react";
import { enrollDevice, getMeta, setMeta, type DeviceIdentity } from "@mtk/sync";
import { tillDb } from "@/lib/till";

/**
 * Staff sign-in on an enrolled till. Bills already saved on this till stay here
 * whoever signs in; they sync under the till's pharmacy.
 */
export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [known, setKnown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getMeta<DeviceIdentity>(tillDb(), "identity").then((id) => { if (id) { setDeviceId(id.deviceId); setKnown(true); } });
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, deviceId }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; tenantId?: string; branchId?: string; role?: string };
      if (!res.ok) { setError(body.error ?? "sign-in failed"); return; }
      await enrollDevice(tillDb(), { tenantId: body.tenantId!, branchId: body.branchId!, deviceId });
      await setMeta(tillDb(), "role", body.role);
      await setMeta(tillDb(), "demo", false);
      window.location.assign("/");
    } catch {
      setError("No connection. Bills can still be made on this till if it was set up before; sign in when online.");
    } finally {
      setBusy(false);
      setPassword("");
    }
  }

  return (
    <main className="pad" style={{ maxWidth: "28rem", margin: "4rem auto" }}>
      <h1>MTK Meds · Sign in</h1>
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="till">Till ID</label>
          <input id="till" required readOnly={known} value={deviceId} onChange={(e) => setDeviceId(e.target.value.trim())}
            aria-describedby="till-help" spellCheck={false} autoCapitalize="off" />
          <p id="till-help" className="muted">{known ? "This till is already enrolled." : "From the owner: Manage → Tills → Enrol a new till. A new pharmacy's first Till ID comes with its welcome from MTK Meds."}</p>
        </div>
        {error && <p className="notice block" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="muted"><a href="/account/forgot">Forgot your password?</a></p>
    </main>
  );
}
