"use client";

import { useEffect, useState } from "react";
import { formatPKR } from "@mtk/domain";
import type { BillingDocument } from "@mtk/server";

const TITLE = {
  invoice: { en: "Invoice", ur: "انوائس" },
  credit_note: { en: "Credit note", ur: "کریڈٹ نوٹ" },
  receipt: { en: "Receipt", ur: "رسید" },
} as const;

/** Printable bilingual (English/Urdu) billing document. Identifiers stay left-to-right inside Urdu text. */
export default function DocPage() {
  const [doc, setDoc] = useState<BillingDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    void fetch(`/api/doc?id=${encodeURIComponent(id)}`, { cache: "no-store" }).then(async (r) => {
      if (r.ok) setDoc(await r.json()); else setError((await r.json().catch(() => ({}))).error ?? "not found");
    });
  }, []);
  if (error) return <main className="pad"><p className="notice block" role="alert">{error}</p></main>;
  if (!doc) return <main className="pad"><p className="muted">Loading…</p></main>;
  const t = TITLE[doc.kind];
  const rows: [string, string, string][] = [
    ["Number", "نمبر", doc.number],
    ["Pharmacy", "فارمیسی", doc.tenantName],
    ["Date", "تاریخ", new Date(doc.createdAt).toLocaleDateString("en-PK")],
    ...(doc.periodStart ? [["Period", "مدت", `${doc.periodStart} → ${doc.periodEnd}`] as [string, string, string]] : []),
    ...(doc.planId ? [["Plan", "پلان", doc.planId] as [string, string, string]] : []),
    ...(doc.invoiceNumber ? [["Against invoice", "انوائس", doc.invoiceNumber] as [string, string, string]] : []),
    ...(doc.coveredUntil ? [["Subscription paid until", "سبسکرپشن ادا شدہ تا", doc.coveredUntil] as [string, string, string]] : []),
    ...(doc.status ? [["Status", "حالت", doc.status] as [string, string, string]] : []),
    ...(doc.reason ? [["Reason", "وجہ", doc.reason] as [string, string, string]] : []),
    ["Amount", "رقم", formatPKR(doc.amountPaisa)],
  ];
  return (
    <main className="pad" style={{ maxWidth: "40rem", margin: "2rem auto" }}>
      <h1>MTK Meds · {t.en}</h1>
      <p lang="ur" dir="rtl" style={{ fontSize: "1.4rem", margin: 0 }}>{t.ur}</p>
      <table className="admin-table">
        <tbody>
          {rows.map(([en, ur, v]) => (
            <tr key={en}><th scope="row">{en}<br /><span lang="ur" dir="rtl" className="muted">{ur}</span></th><td><bdi>{v}</bdi></td></tr>
          ))}
        </tbody>
      </table>
      <p className="muted">Subscription fees for MTK Meds software. Keep this document for your records.</p>
      <p className="muted" lang="ur" dir="rtl">ایم ٹی کے میڈز سافٹ ویئر کی سبسکرپشن فیس۔ یہ دستاویز اپنے ریکارڈ کے لیے محفوظ رکھیں۔</p>
      <button type="button" className="btn no-print" onClick={() => window.print()}>Print</button>
    </main>
  );
}
