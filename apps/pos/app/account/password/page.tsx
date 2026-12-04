"use client";

import { useEffect, useState, type FormEvent } from "react";

/**
 * Landing page for invitation and password-reset links. The auth server puts a one-time
 * access token in the URL #fragment (browsers never send it to servers or logs). It is
 * read once, removed from the address bar, and posted only with the new password.
 */
export default function SetPasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [kind, setKind] = useState<"invite" | "recovery" | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.hash.slice(1));
    const err = p.get("error_description");
    const t = p.get("access_token");
    const type = p.get("type");
    // Remove the token from the address bar and history.
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
    if (err) setLinkError(err.replace(/\+/g, " "));
    else if (!t) setLinkError("This page needs the link from your e-mail. Open the link again, or ask for a new one.");
    else { setToken(t); setKind(type === "invite" ? "invite" : "recovery"); }
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) { setError("The two passwords are not the same."); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accessToken: token, password }) });
      const out = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { setError(out.error ?? "could not save the password"); return; }
      setDone(true); setToken(null);
    } catch { setError("No connection. Try again when online."); } finally { setBusy(false); setPassword(""); setConfirm(""); }
  }

  return (
    <main className="pad" style={{ maxWidth: "28rem", margin: "4rem auto" }}>
      <h1>{kind === "invite" ? "Welcome to MTK Meds" : "Choose a new password"}</h1>
      {linkError && <><p className="notice block" role="alert">{linkError}</p><p><a href="/account/forgot">Send me a new link</a></p></>}
      {done && (
        <div className="stack" role="status">
          <p>Your password is saved.</p>
          <p><a className="btn primary" href="/login">Sign in on your till</a></p>
          <p className="muted">MTK Meds staff sign in at <a href="/admin/login">/admin/login</a>.</p>
        </div>
      )}
      {token && !done && (
        <form className="stack" onSubmit={(e) => void submit(e)}>
          {kind === "invite" && <p>Choose a password for your account. You will use it with your e-mail to sign in.</p>}
          <div className="field"><label htmlFor="pw">New password</label>
            <input id="pw" type="password" autoComplete="new-password" required minLength={10} maxLength={200} value={password}
              onChange={(e) => setPassword(e.target.value)} aria-describedby="pw-help" /></div>
          <p id="pw-help" className="muted">At least 10 characters, mixing letters with numbers or symbols.</p>
          <div className="field"><label htmlFor="pw2">Type it again</label>
            <input id="pw2" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
          {error && <p className="notice block" role="alert">{error}</p>}
          <button type="submit" className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save password"}</button>
        </form>
      )}
    </main>
  );
}
