import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms", alternates: { canonical: "/terms" } };

export default function Terms() {
  return (
    <section className="page">
      <div className="wrap prose">
        <h1>Terms of service</h1>
        <p className="draft"><b>Draft for legal review.</b> These are the intended terms in outline. The signed pilot agreement with each pharmacy takes precedence until counsel approves a final version.</p>
        <h2>Who may use MTK Meds</h2>
        <p>Pharmacies that hold a valid drug sale licence for their premises. We check the licence before a pharmacy goes live and stop online listings if it lapses.</p>
        <h2>The pharmacy's responsibilities</h2>
        <p>The pharmacy remains responsible for what it sells, for prescription checks by a qualified person, and for its legal and tax records. MTK Meds is software; it does not give clinical advice and does not sell medicine.</p>
        <h2>Payments</h2>
        <p>Plans are billed monthly in advance in PKR. If a payment is late, a grace period applies; after it, new sales stop until renewal, while existing bills, history, recalls and exports keep working.</p>
        <h2>Your data</h2>
        <p>The pharmacy owns its records and can export them at any time. When a pharmacy leaves, we keep its records available for export for a notice period before archiving them.</p>
        <h2>Service</h2>
        <p>The counter keeps billing offline. Cloud features depend on our hosting providers; we publish support hours and announce planned maintenance in advance.</p>
      </div>
    </section>
  );
}
