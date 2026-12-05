import { NextResponse } from "next/server";

/**
 * Demo requests from the marketing site.
 * Forwards to MTK_LEADS_WEBHOOK_URL (e.g. a Slack/Teams/n8n inbound hook) as JSON. Without it, the request is
 * refused with 503 so a lead is never silently dropped. Collects contact details only, never health data.
 */
export const dynamic = "force-dynamic";

const WINDOW_MS = 10 * 60_000;
const LIMIT = 5;
const hits = new Map<string, number[]>(); // per-instance; good enough to stop a form flood

function limited(ip: string, now: number): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > LIMIT;
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");

export async function POST(request: Request) {
  // Same rule as the POS (security review §4): trust only the address MTK_TRUSTED_PROXY_HOPS from the right,
  // so a client cannot dodge the limit by sending its own X-Forwarded-For.
  const hops = Math.max(0, Number(process.env.MTK_TRUSTED_PROXY_HOPS ?? 1) || 0);
  const chain = (request.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const ip = (hops > 0 ? chain[chain.length - hops] : undefined) ?? "unknown";
  if (limited(ip, Date.now())) return NextResponse.json({ error: "Too many requests. Try again in a few minutes, or email us." }, { status: 429 });

  let body: Record<string, unknown>;
  try { body = (await request.json()) as Record<string, unknown>; } catch { return NextResponse.json({ error: "Send the form as JSON." }, { status: 400 }); }

  // Honeypot: bots fill every field. Pretend success so they don't retry.
  if (clean(body.website, 200)) return NextResponse.json({ ok: true });

  const lead = {
    name: clean(body.name, 80),
    phone: clean(body.phone, 20),
    pharmacy: clean(body.pharmacy, 120),
    city: clean(body.city, 60),
    tills: clean(body.tills, 4),
    note: clean(body.note, 600),
  };
  if (!lead.name || !lead.pharmacy || !lead.city) return NextResponse.json({ error: "Fill in your name, pharmacy and city." }, { status: 400 });
  if (!/^[0-9+\-\s]{10,16}$/.test(lead.phone)) return NextResponse.json({ error: "Enter a mobile number like 0300-1234567." }, { status: 400 });

  const hook = process.env.MTK_LEADS_WEBHOOK_URL;
  if (!hook) return NextResponse.json({ error: "Demo requests are not switched on yet. Email us instead." }, { status: 503 });

  try {
    const res = await fetch(hook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // `text` is rendered by Slack/Teams as markup: escape & < > so a lead cannot post <!channel> or a disguised <link|text>.
      body: JSON.stringify({ kind: "mtk.lead.demo", at: new Date().toISOString(), lead, text: `Demo request: ${esc(lead.pharmacy)}, ${esc(lead.city)} (${lead.tills} till) — ${esc(lead.name)} ${esc(lead.phone)}` }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`webhook ${res.status}`);
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "lead webhook failed", err: String(err) }));
    return NextResponse.json({ error: "We could not send your request. Try again, or email us." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
