"use client";

import { useState, type FormEvent } from "react";

/** Customer account: sign in / create account, then name and phone (needed by the pharmacy for collection). */
export default function AccountPage() {
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function auth(e: FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/market/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: mode, email, password }) });
    const out = await r.json(); setPassword("");
    setMsg(r.ok ? { ok: true, text: out.confirm ? "Check your e-mail to confirm, then sign in." : "Signed in." } : { ok: false, text: out.error });
  }
  async function profile(e: FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/market/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "profile", name, phone }) });
    const out = await r.json();
    setMsg(r.ok ? { ok: true, text: "Saved. You can order now." } : { ok: false, text: out.error });
  }
  return (
    <div className="stack" style={{ maxWidth: "28rem" }}>
      <h1>Your account</h1>
      {msg && <p className={`notice ${msg.ok ? "ok" : "block"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      <form className="stack" onSubmit={(e) => void auth(e)}>
        <h2>{mode === "signIn" ? "Sign in" : "Create an account"}</h2>
        <div className="field"><label htmlFor="em">Email</label><input id="em" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="pw">Password</label><input id="pw" type="password" autoComplete={mode === "signIn" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <button type="submit" className="btn primary">{mode === "signIn" ? "Sign in" : "Create account"}</button>
        <button type="button" className="btn ghost" onClick={() => setMode(mode === "signIn" ? "signUp" : "signIn")}>{mode === "signIn" ? "New here? Create an account" : "Have an account? Sign in"}</button>
      </form>
      <form className="stack" onSubmit={(e) => void profile(e)}>
        <h2>Name and phone for collection</h2>
        <div className="field"><label htmlFor="nm">Name</label><input id="nm" autoComplete="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label htmlFor="ph">Phone</label><input id="ph" type="tel" autoComplete="tel" required pattern="[0-9+ \-]{7,20}" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        <button type="submit" className="btn">Save</button>
      </form>
      <button type="button" className="btn ghost" onClick={() => void fetch("/api/market/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "signOut" }) }).then(() => setMsg({ ok: true, text: "Signed out." }))}>Sign out</button>
    </div>
  );
}
