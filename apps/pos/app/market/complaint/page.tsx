"use client";

import { useEffect, useState } from "react";
import { COMPLAINT_TAGS, COMPLAINT_TAG_LABELS, type ComplaintTag } from "@mtk/domain";

/** Bilingual guest complaint form (no account needed). The pharmacy comes from the link (?branch=…&name=…). */
export default function GuestComplaintPage() {
  const [branch, setBranch] = useState<{ id: string; name: string } | null>(null);
  const [lang, setLang] = useState<"en" | "ur">("en");
  const [tags, setTags] = useState<ComplaintTag[]>([]);
  const [harm, setHarm] = useState(false);
  const [description, setDescription] = useState("");
  const [batch, setBatch] = useState("");
  const [contact, setContact] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const id = p.get("branch");
    if (id) setBranch({ id, name: p.get("name") ?? "this pharmacy" });
  }, []);
  const ur = lang === "ur";
  const t = (en: string, u: string) => (ur ? u : en);

  async function submit() {
    const r = await fetch("/api/market/complaint", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ branchId: branch?.id, tags, possibleHarm: harm, description, batch, contact, language: lang }) });
    const out = await r.json();
    setResult(r.ok ? { ok: true, text: t(`Received. Your case reference is ${out.caseRef}. Keep it to follow up with the pharmacy.`, `موصول ہو گئی۔ آپ کا کیس نمبر ${out.caseRef} ہے۔`) } : { ok: false, text: out.error });
  }

  if (!branch) return <p className="notice warn">{t("Open this form from a pharmacy in search results or from your order.", "یہ فارم تلاش کے نتائج یا اپنے آرڈر سے کھولیں۔")} <a href="/market">Search</a></p>;
  return (
    <div className="stack" style={{ maxWidth: "36rem" }} lang={lang} dir={ur ? "rtl" : "ltr"}>
      <h1>{t("Report a problem", "شکایت درج کریں")} — <bdi>{branch.name}</bdi></h1>
      <button type="button" className="btn small ghost" onClick={() => setLang(ur ? "en" : "ur")}>{ur ? "English" : "اردو"}</button>
      {result && <p className={`notice ${result.ok ? "ok" : "block"}`} role={result.ok ? "status" : "alert"}>{result.text}</p>}
      {!result?.ok && <>
        <fieldset className="tags"><legend>{t("What is it about? (choose any)", "شکایت کس بارے میں ہے؟")}</legend>
          {COMPLAINT_TAGS.map((tag) => (
            <label key={tag}><input type="checkbox" checked={tags.includes(tag)} onChange={(e) => setTags(e.target.checked ? [...tags, tag] : tags.filter((x) => x !== tag))} /> {COMPLAINT_TAG_LABELS[tag][ur ? 1 : 0]}</label>
          ))}
        </fieldset>
        <label className="actions"><input type="checkbox" checked={harm} onChange={(e) => setHarm(e.target.checked)} /> {t("Someone may have been harmed", "کسی کو نقصان پہنچا ہو سکتا ہے")}</label>
        {harm && <p className="notice block" role="alert">{t("If someone is unwell now, get medical help first.", "اگر کوئی ابھی بیمار ہے تو پہلے طبی مدد حاصل کریں۔")}</p>}
        <div className="field"><label htmlFor="gd">{t("What happened?", "کیا ہوا؟")}</label><textarea id="gd" rows={4} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        <div className="field"><label htmlFor="gb">{t("Batch number on the pack (if you have it)", "پیک پر بیچ نمبر (اگر ہو)")}</label><input id="gb" dir="ltr" maxLength={40} value={batch} onChange={(e) => setBatch(e.target.value)} /></div>
        <div className="field"><label htmlFor="gc">{t("Phone or e-mail for a reply (optional)", "جواب کے لیے فون یا ای میل (اختیاری)")}</label><input id="gc" dir="ltr" maxLength={100} value={contact} onChange={(e) => setContact(e.target.value)} /></div>
        <button type="button" className="btn primary" disabled={tags.length === 0 || description.trim().length < 10} onClick={() => void submit()}>{t("Submit", "جمع کریں")}</button>
      </>}
    </div>
  );
}
