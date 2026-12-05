"use client";

import { useEffect, useState, type ReactNode } from "react";
import { formatPKR } from "@mtk/domain";
import type { OnboardingStatus, OwnerDigest, OwnerNotice } from "@mtk/server";
import type { StatTone } from "@mtk/ui";
import { TillShell } from "@/components/TillShell";
import { BarChart, Donut, Sparkline, TrendChart, shortDay, shortMonth } from "@/components/charts";

const STEPS: [keyof OnboardingStatus, string][] = [
  ["licenceVerified", "Drug-sale licence verified by MTK Meds"], ["branch", "Branch set up"], ["till", "Till enrolled"],
  ["pharmacist", "Pharmacist account"], ["cashier", "Cashier account"], ["prices", "Prices loaded"], ["openingStock", "Opening stock entered"],
  ["tillOnline", "Till checked in today"], ["firstSale", "First test sale"], ["firstSync", "First sync"], ["shiftClosed", "First shift closed"],
];

type Range = "7D" | "30D" | "12M";

/** Percent change, or null when there is nothing to compare against. */
function change(now: number, before: number): number | null {
  return before > 0 ? ((now - before) / before) * 100 : null;
}

function Delta({ pct, suffix }: { pct: number | null; suffix: string }) {
  if (pct === null) return <span className="delta">No earlier figures {suffix}</span>;
  const up = pct >= 0;
  return <span className="delta"><span aria-hidden="true">{up ? "▲" : "▼"}</span> {up ? "up" : "down"} {Math.abs(pct).toFixed(1)}% {suffix}</span>;
}

function StatCard({ tone, icon, value, label, children }: { tone: StatTone; icon: string; value: string; label: string; children?: ReactNode }) {
  return (
    <div className={`stat ${tone}`}>
      <span className="stat-icon" aria-hidden="true">{icon}</span>
      <div>
        <strong className="stat-value">{value}</strong>
        <span className="stat-label">{label}</span>
        {children}
      </div>
    </div>
  );
}

function Card({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className ?? ""}`}>
      <header className="card-head"><h2>{title}</h2>{action}</header>
      {children}
    </section>
  );
}

function ago(iso: string): string {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString("en-PK", { day: "numeric", month: "short", timeZone: "Asia/Karachi" });
}

function Dashboard({ d }: { d: OwnerDigest }) {
  const [range, setRange] = useState<Range>("30D");
  const last30 = d.trend.reduce((s, t) => s + t.totalPaisa, 0);
  const bills30 = d.trend.reduce((s, t) => s + t.sales, 0);
  const attentionTotal = Object.values(d.attention).reduce((s, n) => s + n, 0);
  const stockTotal = d.stock.inStock + d.stock.low + d.stock.out;
  const inStockPct = stockTotal ? Math.round((d.stock.inStock / stockTotal) * 100) : 0;

  const week = d.trend.slice(-7), weekBefore = d.trend.slice(-14, -7);
  const sum = (xs: { totalPaisa: number }[]) => xs.reduce((s, t) => s + t.totalPaisa, 0);
  const view = range === "7D"
    ? { total: sum(week), pct: change(sum(week), sum(weekBefore)), vs: "vs the 7 days before",
        points: week.map((t) => ({ x: shortDay(t.day), y: t.totalPaisa, note: `${t.sales} bills` })) }
    : range === "30D"
      ? { total: last30, pct: change(last30, d.previous30Paisa), vs: "vs the 30 days before",
          points: d.trend.map((t) => ({ x: shortDay(t.day), y: t.totalPaisa, note: `${t.sales} bills` })) }
      : { total: sum(d.monthly), pct: null, vs: "",
          points: d.monthly.map((m) => ({ x: shortMonth(m.month), y: m.totalPaisa })) };

  const thisMonth = d.monthly.at(-1)?.totalPaisa ?? 0, lastMonth = d.monthly.at(-2)?.totalPaisa ?? 0;

  return (
    <>
      <div className="stats">
        <StatCard tone="teal" icon="₨" value={formatPKR(d.today.totalPaisa)} label={`Sales today · ${d.today.sales} bills`}>
          <span className="delta">Yesterday {formatPKR(d.yesterday.totalPaisa)} · {d.yesterday.sales} bills</span>
        </StatCard>
        <StatCard tone="green" icon="▦" value={formatPKR(last30)} label={`Last 30 days · ${bills30} bills`}>
          <Delta pct={change(last30, d.previous30Paisa)} suffix="vs the 30 days before" />
        </StatCard>
        <StatCard tone="violet" icon="✎" value={formatPKR(d.khataOutstandingPaisa)} label="Khata outstanding" />
        <StatCard tone="amber" icon="!" value={String(attentionTotal)} label="Items need attention">
          <a className="delta" href="#attention">See the list</a>
        </StatCard>
      </div>

      <div className="dash-grid">
        <Card title="Sales" className="span-2" action={
          <div className="seg" role="group" aria-label="Period">
            {(["7D", "30D", "12M"] as const).map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{r}</button>
            ))}
          </div>
        }>
          <p className="big">{formatPKR(view.total)}</p>
          {range !== "12M" && <Delta pct={view.pct} suffix={view.vs} />}
          <TrendChart points={view.points} label={`Sales per ${range === "12M" ? "month, last 12 months" : `day, last ${range === "7D" ? 7 : 30} days`}`} />
        </Card>

        <Card title="Top medicines" action={<span className="muted small">Last 30 days</span>}>
          {d.topMedicines.length === 0 ? <p className="muted">No sales in the last 30 days.</p> : (
            <ol className="ranked">
              {d.topMedicines.map((m, i) => (
                <li key={`${m.name}|${m.strength}`}>
                  <span className="rank" aria-hidden="true">{i + 1}</span>
                  <span className="grow"><strong>{m.name}</strong> {m.strength && <span className="strength">{m.strength}</span>}
                    <span className="muted small sub">{formatPKR(m.totalPaisa)} · {m.bills} bills</span></span>
                  <Sparkline values={m.daily} />
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card title="Recent activity">
          {d.recent.length === 0 ? <p className="muted">Nothing yet.</p> : (
            <ul className="timeline">
              {d.recent.map((r, i) => (
                <li key={i} className={`act-${r.kind}`}>
                  <span className="dotmark" aria-hidden="true" />
                  <span className="grow"><strong>{r.kind === "sale" ? "Sale" : "Goods received"}</strong>
                    <span className="muted small sub">{r.label} · {ago(r.at)}</span></span>
                  <span className="num">{formatPKR(r.amountPaisa)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Stock" action={<a className="small" href="/expiry">Expiry</a>}>
          <div className="stock">
            <div className="donut-wrap">
              <Donut parts={[{ value: d.stock.inStock, tone: "ok" }, { value: d.stock.low, tone: "warn" }, { value: d.stock.out, tone: "block" }]} />
              <span className="donut-label"><strong>{inStockPct}%</strong><span className="small">in stock</span></span>
            </div>
            <dl className="legend">
              <div><dt><span className="key ok" aria-hidden="true" />In stock</dt><dd>{d.stock.inStock}</dd></div>
              <div><dt><span className="key warn" aria-hidden="true" />Low (under 20 units)</dt><dd>{d.stock.low}</dd></div>
              <div><dt><span className="key block" aria-hidden="true" />Out</dt><dd>{d.stock.out}</dd></div>
            </dl>
          </div>
          <p className="muted small">Items on sale at this pharmacy. Expired and held batches are not counted.</p>
        </Card>

        <Card title="Monthly sales" action={<span className="muted small">This month {formatPKR(thisMonth)}</span>}>
          <BarChart bars={d.monthly.map((m) => ({ x: shortMonth(m.month), y: m.totalPaisa }))} label="Sales per month, last 12 months" />
          <p className="delta">Last month {formatPKR(lastMonth)}. This month is so far, not a full month.</p>
        </Card>

        <Card title="Needs attention" className="attention">
          <ul className="list" id="attention">
            {([
              ["Stock exceptions", d.attention.stockExceptions, "/manage"], ["Review queue", d.attention.reviewQueue, "/manage"],
              ["Serious complaints", d.attention.seriousComplaints, "/manage"], ["Counts to approve", d.attention.countsToApprove, "/manage"],
              ["Batches expiring in 30 days", d.attention.expiringIn30Days, "/expiry"], ["Bills not yet synced", d.attention.unsyncedBills, "/setup"],
            ] as const).map(([label, n, href]) => (
              <li key={label}><span>{label}</span>{n > 0 ? <a className="pill warn" href={href}>{n}</a> : <span className="pill ok">0</span>}</li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

/** Subscription notices (renewal dates, grace, payments): the in-app copy of what also goes by SMS and e-mail. */
function Notices({ notices, onRead }: { notices: OwnerNotice[]; onRead: () => Promise<void> }) {
  const [lang, setLang] = useState<"en" | "ur">("en");
  const [busy, setBusy] = useState(false);
  const unread = notices.filter((n) => !n.read).length;
  return (
    <Card title="Notices" className="notices" action={
      <span className="actions">
        {unread > 0 && <span className="pill warn">{unread} new</span>}
        <span className="seg" role="group" aria-label="Language">
          <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
          <button type="button" aria-pressed={lang === "ur"} onClick={() => setLang("ur")} lang="ur">اردو</button>
        </span>
        {unread > 0 && <button type="button" className="btn small" disabled={busy}
          onClick={() => { setBusy(true); void onRead().finally(() => setBusy(false)); }}>Mark all read</button>}
      </span>
    }>
      <ul className="notice-list">
        {notices.map((n) => {
          const t = n.text[lang] ?? n.text.en ?? n.text.ur;
          const shownLang = n.text[lang] ? lang : n.text.en ? "en" : "ur";
          return (
            <li key={n.key} className={n.read ? "" : "unread"}>
              {t ? (
                <div lang={shownLang} dir={shownLang === "ur" ? "rtl" : "ltr"}>
                  <strong>{t.subject}</strong>
                  <p>{t.body}</p>
                </div>
              ) : <p className="muted">This notice could not be shown. MTK Meds support can tell you what it said.</p>}
              <span className="muted small">{!n.read && <span className="sr-only">New. </span>}
                {new Date(n.sentAt).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" })}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Owner dashboard: today, 30-day and 12-month sales, best sellers, stock, what needs attention, go-live checklist. */
function OwnerView() {
  const [data, setData] = useState<{ enabled: boolean; digest?: OwnerDigest; onboarding: OnboardingStatus; notices: OwnerNotice[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => fetch("/api/owner", { cache: "no-store" })
    .then(async (r) => { const out = await r.json(); if (r.ok) setData(out); else setError(out.error ?? "Could not load the dashboard"); })
    .catch(() => setError("Could not reach the server. Check the connection and reload."));
  useEffect(() => { void load(); }, []);
  async function markRead() {
    const r = await fetch("/api/owner", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "markNoticesRead" }) });
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error ?? "Could not mark notices read"); return; }
    await load();
  }
  const unreadFirst = data?.notices.some((n) => !n.read);
  const left = data ? STEPS.filter(([k]) => !data.onboarding[k]) : [];
  return (
    <div className="dash">
      <h1>Dashboard</h1>
      {error && <p className="notice block" role="alert">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}
      {data && unreadFirst && <Notices notices={data.notices} onRead={markRead} />}
      {data && !data.enabled && <p className="notice warn">The owner dashboard is part of the Professional and Chain plans.</p>}
      {data?.digest && <Dashboard d={data.digest} />}
      {data && !unreadFirst && data.notices.length > 0 && <Notices notices={data.notices} onRead={markRead} />}
      {data && left.length > 0 && (
        <Card title="Go live in one day">
          <ol className="list">
            {STEPS.map(([k, label]) => <li key={k}><span>{label}</span>{data.onboarding[k] ? <span className="pill ok">✓ Done</span> : <span className="pill neutral">To do</span>}</li>)}
          </ol>
        </Card>
      )}
    </div>
  );
}

export default function OwnerPage() {
  return <TillShell>{() => <OwnerView />}</TillShell>;
}
