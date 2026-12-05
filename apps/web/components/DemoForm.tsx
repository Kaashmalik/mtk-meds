"use client";

import { useState } from "react";

type State = { kind: "idle" } | { kind: "sending" } | { kind: "sent" } | { kind: "error"; message: string };

export function DemoForm() {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setState({ kind: "sending" });
    try {
      const res = await fetch("/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "We could not send your request. Check the fields and try again.");
      setState({ kind: "sent" });
      form.reset();
    } catch (err) {
      setState({ kind: "error", message: err instanceof Error ? err.message : "We could not send your request. Try again." });
    }
  }

  if (state.kind === "sent") {
    return (
      <div className="form" role="status">
        <p className="status ok full">Request sent. We&apos;ll call you on the number you gave to set a time.</p>
      </div>
    );
  }

  return (
    <form className="form" onSubmit={submit} noValidate={false}>
      <label>Your name<input name="name" autoComplete="name" required maxLength={80} /></label>
      <label>Mobile or WhatsApp<input name="phone" type="tel" inputMode="tel" autoComplete="tel" required pattern="[0-9+\-\s]{10,16}" placeholder="03xx-xxxxxxx" /></label>
      <label className="full">Pharmacy name<input name="pharmacy" required maxLength={120} /></label>
      <label>City<input name="city" autoComplete="address-level2" required maxLength={60} /></label>
      <label>Counters
        <select name="tills" defaultValue="1">
          <option value="1">1 counter</option>
          <option value="2">2 counters</option>
          <option value="3+">3 or more, or branches</option>
        </select>
      </label>
      <label className="full">Anything we should know? <span className="muted small">(optional)</span><textarea name="note" rows={3} maxLength={600} /></label>
      <label className="hp" aria-hidden="true">Leave empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <div className="full btn-row">
        <button className="btn btn-primary" type="submit" disabled={state.kind === "sending"}>{state.kind === "sending" ? "Sending…" : "Request a demo"}</button>
      </div>
      {state.kind === "error" && <p className="status err" role="alert">{state.message}</p>}
      <p className="muted small full">We use these details only to arrange your demo. No medicine or patient data is collected here.</p>
    </form>
  );
}
