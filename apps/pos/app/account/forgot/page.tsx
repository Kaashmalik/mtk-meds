"use client";

import { useState, type FormEvent } from "react";
import { Notice } from "@/components/ui";

/** Ask for a password-reset e-mail. Same answer whether or not the account exists. */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setMessage(null);
    try {
      const res = await fetch("/api/auth/recover", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const out = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) setError(out.error ?? "could not send the e-mail");
      else setMessage(out.message ?? "Check your e-mail.");
    } catch { setError("No connection. Try again when online."); } finally { setBusy(false); }
  }

  return (
    <main className="pad" style={{ maxWidth: "28rem", margin: "4rem auto" }}>
      <h1>Forgot your password?</h1>
      <p className="muted">Enter the e-mail you sign in with. We will send a link to choose a new password.</p>
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <div className="field"><label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        {error && <p className="notice block" role="alert">{error}</p>}
        {message && <Notice tone="ok">{message}</Notice>}
        <button type="submit" className="btn primary" disabled={busy}>{busy ? "Sending…" : "Send link"}</button>
      </form>
      <p className="muted"><a href="/login">Back to sign-in</a></p>
    </main>
  );
}
