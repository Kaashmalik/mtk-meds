"use client";

import { useEffect, useState } from "react";
import { formatPKR } from "@mtk/domain";
import type { OnboardingStatus, OwnerDigest } from "@mtk/server";
import { TillShell } from "@/components/TillShell";

const STEPS: [keyof OnboardingStatus, string][] = [
  ["licenceVerified", "Drug-sale licence verified by MTK Meds"], ["branch", "Branch set up"], ["till", "Till enrolled"],
  ["pharmacist", "Pharmacist account"], ["cashier", "Cashier account"], ["prices", "Prices loaded"], ["openingStock", "Opening stock entered"],
  ["tillOnline", "Till checked in today"], ["firstSale", "First test sale"], ["firstSync", "First sync"], ["shiftClosed", "First shift closed"],
];

/** Owner companion: works on a phone; today's numbers, what needs attention, go-live checklist. */
function OwnerView() {
  const [data, setData] = useState<{ enabled: boolean; digest?: OwnerDigest; onboarding: OnboardingStatus } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void fetch("/api/owner", { cache: "no-store" }).then(async (r) => { const out = await r.json(); if (r.ok) setData(out); else setError(out.error); });
  }, []);
  const d = data?.digest;
  const attention = d ? ([
    ["Stock exceptions", d.attention.stockExceptions, "/manage"], ["Review queue", d.attention.reviewQueue, "/manage"],
    ["Serious complaints", d.attention.seriousComplaints, "/manage"], ["Counts to approve", d.attention.countsToApprove, "/manage"],
    ["Batches expiring in 30 days", d.attention.expiringIn30Days, "/expiry"], ["Bills not yet synced", d.attention.unsyncedBills, "/setup"],
  ] as const) : [];
  const left = data ? STEPS.filter(([k]) => !data.onboarding[k]) : [];
  return (
    <div className="stack" style={{ maxWidth: "36rem" }}>
      <h1>Owner</h1>
      {error && <p className="notice block" role="alert">{error}</p>}
      {data && !data.enabled && <p className="notice warn">The owner companion is part of the Professional and Chain plans.</p>}
      {d && (
        <>
          <section className="panel pad">
            <h2>Today</h2>
            <div className="tiles">
              <div className="tile"><span className="muted">Sales today</span><strong>{formatPKR(d.today.totalPaisa)}</strong>{d.today.sales} bills</div>
              <div className="tile"><span className="muted">Yesterday</span><strong>{formatPKR(d.yesterday.totalPaisa)}</strong>{d.yesterday.sales} bills</div>
              <div className="tile"><span className="muted">Khata outstanding</span><strong>{formatPKR(d.khataOutstandingPaisa)}</strong></div>
            </div>
          </section>
          <section className="panel pad">
            <h2>Needs attention</h2>
            <ul className="list">
              {attention.map(([label, n, href]) => (
                <li key={label}><span>{label}</span>{n > 0 ? <a className="pill warn" href={href}>{n}</a> : <span className="pill ok">0</span>}</li>
              ))}
            </ul>
          </section>
        </>
      )}
      {data && left.length > 0 && (
        <section className="panel pad">
          <h2>Go live in one day</h2>
          <ol className="list">
            {STEPS.map(([k, label]) => <li key={k}><span>{label}</span>{data.onboarding[k] ? <span className="pill ok">✓ Done</span> : <span className="pill neutral">To do</span>}</li>)}
          </ol>
        </section>
      )}
    </div>
  );
}

export default function OwnerPage() {
  return <TillShell>{() => <OwnerView />}</TillShell>;
}
