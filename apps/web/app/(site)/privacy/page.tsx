import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <section className="page">
      <div className="wrap prose">
        <h1>Privacy</h1>
        <p className="draft"><b>Draft for legal review.</b> This page describes how the software is built. It must be reviewed by Pakistan counsel before launch and is not yet a binding notice.</p>
        <h2>This website</h2>
        <p>This site sets no tracking or advertising cookies. If you request a demo, we receive your name, phone number, pharmacy name, city and any note you add, and use them only to contact you about MTK Meds.</p>
        <h2>Pharmacies using MTK Meds</h2>
        <p>Each pharmacy controls the records it keeps in MTK Meds: stock, sales, suppliers, khata customers and complaints. We process them on the pharmacy's behalf to run the service. MTK Meds staff can see a pharmacy's records only with the owner's time-limited approval.</p>
        <h2>Customers of a pharmacy</h2>
        <p>Khata reminders show only the pharmacy name and the amount owed, never a medicine. Prescriptions sent through a storefront are shared with one pharmacy for one order, and the customer can withdraw them until the order is collected.</p>
        <h2>Keeping and deleting records</h2>
        <p>Sales and stock records are kept for as long as the pharmacy's legal record-keeping duties require. A pharmacy can export all of its records at any time.</p>
        <h2>Contact</h2>
        <p>Questions about privacy: <a href="mailto:privacy@mtkmeds.com">privacy@mtkmeds.com</a>.</p>
      </div>
    </section>
  );
}
