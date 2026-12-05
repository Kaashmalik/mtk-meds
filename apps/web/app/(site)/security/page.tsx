import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Security",
  description: "How MTK Meds keeps each pharmacy's records separate, safe and recoverable.",
  alternates: { canonical: "/security" },
};

const ITEMS = [
  ["Each pharmacy's data is walled off", "The database itself refuses to return another pharmacy's rows (row-level security). Automated tests try to read across pharmacies on every change and must fail."],
  ["Bills cannot be lost or doubled", "Every bill carries a unique ID from the till. The server records each ID exactly once, however many times the till retries. Records are added, never edited: corrections are new entries."],
  ["Staff see only their job", "Cashier, pharmacist, buyer and owner have different rights. Forbidden actions are refused by the server, not just hidden on screen."],
  ["Our staff need your permission", "MTK Meds support can only look at your shop after the owner approves it, for a limited time. A banner shows on every till while it lasts, and it never includes customer records."],
  ["Admins sign in with two factors", "Every MTK Meds administrator uses a password and an authenticator app. Risky actions, such as a full export or suspending a pharmacy, need a second administrator to approve."],
  ["Prescriptions stay private", "A customer shares a prescription with one pharmacy, for one order, and can withdraw it. Files are stored privately and never appear in logs."],
  ["Backups we have restored", "We rehearse restoring the database in automated tests, and an alert fires if a restore drill is overdue."],
  ["Your data leaves with you", "Owners can export every record at any time, whatever the subscription state."],
] as const;

export default function Security() {
  return (
    <section className="page">
      <div className="wrap">
        <h1>Security</h1>
        <p className="lede">A pharmacy's records are its stock, its money and its customers' health. Here is how we protect them, in plain words.</p>
        <ul className="index" style={{ marginTop: 40 }}>
          {ITEMS.map(([h, p]) => <li key={h}><h3>{h}</h3><p>{p}</p></li>)}
        </ul>
        <h2>What we have not done yet</h2>
        <div className="prose">
          <p>An independent penetration test has not been run yet; it is scheduled before general availability. Production restore drills start with the first live pharmacies.</p>
          <p>Found a security problem? Email <a href="mailto:security@mtkmeds.com">security@mtkmeds.com</a>. Please give us time to fix it before telling others.</p>
        </div>
      </div>
    </section>
  );
}
