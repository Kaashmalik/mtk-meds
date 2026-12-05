import type { Metadata } from "next";
import Link from "next/link";
import { formatPKR } from "@mtk/domain";
import { PLANS } from "@/lib/site";

export const metadata: Metadata = {
  title: "Pricing",
  description: "MTK Meds plans for Pakistani pharmacies: Core, Professional and Chain, priced per month in PKR.",
  alternates: { canonical: "/pricing" },
};

const ROWS: { label: string; values: [string, string, string] }[] = [
  { label: "Branches", values: ["1", "1", "3"] },
  { label: "Counter tills", values: ["1", "2", "6"] },
  { label: "Staff accounts", values: ["5", "15", "50"] },
  { label: "Offline billing, FEFO, box/strip/tablet", values: ["Yes", "Yes", "Yes"] },
  { label: "Receiving, supplier returns, khata, shift close", values: ["Yes", "Yes", "Yes"] },
  { label: "Recalls, batch holds, bilingual complaints", values: ["Yes", "Yes", "Yes"] },
  { label: "Owner app on your phone", values: ["No", "Yes", "Yes"] },
  { label: "Purchase orders, landed cost, gross profit", values: ["Yes", "Yes", "Yes"] },
  { label: "Online storefront listing (once your licence is verified)", values: ["Yes", "Yes", "Yes"] },
  { label: "Branch transfers and head-office approvals", values: ["No", "No", "Yes"] },
  { label: "More branches or tills", values: ["Upgrade", "Upgrade", "Ask us"] },
  { label: "Full export of your records", values: ["Always", "Always", "Always"] },
];

export default function Pricing() {
  return (
    <section className="page">
      <div className="wrap">
        <h1>Pricing</h1>
        <p className="lede">One price per pharmacy, per month. Every plan starts with a free trial, and your records are never locked if you stop paying.</p>
        <div className="table-scroll" style={{ marginTop: 40 }}>
          <table className="prices">
            <caption>Prices in PKR, excluding taxes. They are pilot prices and may change for new customers; your price is fixed for the period you pay for.</caption>
            <thead>
              <tr><th scope="col"><span className="sr-only">Feature</span></th>{PLANS.map((p) => <th scope="col" key={p.id}>{p.name}<small>{p.for}</small></th>)}</tr>
            </thead>
            <tbody>
              <tr><th scope="row">Monthly price</th>{PLANS.map((p) => <td key={p.id}><span className="amt">{formatPKR(p.pricePaisa).replace(".00", "")}</span></td>)}</tr>
              {ROWS.map((r) => (
                <tr key={r.label}><th scope="row">{r.label}</th>{r.values.map((v, i) => <td key={i} className={v === "No" ? "no" : v === "Yes" || v === "Always" ? "yes" : ""}>{v === "No" ? "Not included" : v}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <h2>What else costs money</h2>
        <div className="prose">
          <ul>
            <li><b>Assisted setup:</b> moving your stock list in, cleaning it up and training staff. Quoted once, after we see your data.</li>
            <li><b>Hardware:</b> your PC, barcode scanner and 80 mm printer. We tell you exactly which models we have tested.</li>
            <li><b>SMS reminders</b> go through your own SMS provider account, at their rates.</li>
          </ul>
          <h2>If a payment is late</h2>
          <p>You get reminders before your plan ends. After that there is a grace period in which everything keeps working. If it is still unpaid, new sales stop until you renew, but bills already made still sync, and history, recalls and full export keep working.</p>
        </div>
        <div className="btn-row" style={{ marginTop: 32 }}><Link className="btn btn-primary" href="/#demo">Book a demo</Link></div>
      </div>
    </section>
  );
}
