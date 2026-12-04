"use client";

import { useState, type FormEvent } from "react";

interface Enrolment { factorId: string; qrCode: string; secret: string }

/** Admin sign-in: password, then authenticator code (MFA is mandatory for every admin; set up on first sign-in). */
export default function AdminLoginPage() {
  const [step, setStep] = useState<"password" | "code">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [enrol, setEnrol] = useState<Enrolment | null>(null);

  async function post(url: string, body: object): Promise<{ enrol?: Enrolment | null } | null> {
    setBusy(true); setError(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const out = (await res.json().catch(() => ({}))) as { error?: string; enrol?: Enrolment | null };
      if (!res.ok) { setError(out.error ?? "sign-in failed"); return null; }
      return out;
    } catch { setError("No connection."); return null; } finally { setBusy(false); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (step === "password") {
      const out = await post("/api/admin/auth/login", { email, password });
      if (out) { setEnrol(out.enrol ?? null); setStep("code"); }
      setPassword("");
    } else if (await post("/api/admin/auth/mfa", { code, factorId: enrol?.factorId })) window.location.assign("/admin");
  }

  return (
    <main className="pad" style={{ maxWidth: "28rem", margin: "4rem auto" }}>
      <h1>MTK Meds · Admin sign-in</h1>
      <form className="stack" onSubmit={(e) => void submit(e)}>
        {step === "password" ? (
          <>
            <div className="field"><label htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="field"><label htmlFor="password">Password</label>
              <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          </>
        ) : (
          <>
          {enrol && (
            <section className="stack" aria-labelledby="enrol-h">
              <h2 id="enrol-h">Set up your authenticator</h2>
              <p>Every admin needs an authenticator app (for example Google Authenticator, Microsoft Authenticator or 1Password). Scan this code with it, then enter the 6-digit code it shows.</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- inline data: image from the auth server */}
              <img src={enrol.qrCode} alt="QR code for your authenticator app" width={180} height={180} style={{ background: "#fff", padding: 8 }} />
              <p className="muted">Cannot scan? Enter this key by hand: <code dir="ltr" style={{ userSelect: "all", wordBreak: "break-all" }}>{enrol.secret}</code></p>
            </section>
          )}
          <div className="field"><label htmlFor="code">Authenticator code</label>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} aria-describedby="code-help" />
            <p id="code-help" className="muted">The 6-digit code from your authenticator app.</p></div>
          </>
        )}
        {error && <p className="notice block" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>{busy ? "Checking…" : step === "password" ? "Continue" : enrol ? "Confirm and sign in" : "Sign in"}</button>
      </form>
      {step === "password" && <p className="muted"><a href="/account/forgot">Forgot your password?</a></p>}
    </main>
  );
}
