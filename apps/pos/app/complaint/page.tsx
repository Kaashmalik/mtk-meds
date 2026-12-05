"use client";

import { useState } from "react";
import { COMPLAINT_TAGS, COMPLAINT_TAG_LABELS as LABELS, type ComplaintTag } from "@mtk/domain";
import { queueOperation } from "@mtk/sync";
import { TillShell } from "@/components/TillShell";
import { tillDb } from "@/lib/till";
import { Notice } from "@/components/ui";


/** Bilingual complaint intake (Catalog §3). Draft Urdu — needs native-speaker and pharmacist sign-off. */
function ComplaintView({ onChange }: { onChange: () => void }) {
  const [lang, setLang] = useState<"en" | "ur">("en");
  const [tags, setTags] = useState<ComplaintTag[]>([]);
  const [harm, setHarm] = useState(false);
  const [description, setDescription] = useState("");
  const [batch, setBatch] = useState("");
  const [contact, setContact] = useState("");
  const [done, setDone] = useState(false);
  const ur = lang === "ur";
  const t = (en: string, urdu: string) => (ur ? urdu : en);

  async function submit() {
    await queueOperation(tillDb(), "complaint.registered", {
      tags, possibleHarm: harm, description: description.trim(), batch: batch.trim() || undefined, contact: contact.trim() || undefined, language: lang,
    });
    setDone(true);
    onChange();
  }

  return (
    <section className="panel pad stack" lang={ur ? "ur-PK" : "en-PK"} dir={ur ? "rtl" : "ltr"}>
      <div className="row2" style={{ maxWidth: 320 }}>
        <button type="button" className={`btn ${!ur ? "primary" : ""}`} onClick={() => setLang("en")} lang="en">English</button>
        <button type="button" className={`btn ${ur ? "primary" : ""}`} onClick={() => setLang("ur")} lang="ur">اردو</button>
      </div>
      <h1>{t("Register complaint", "شکایت درج کریں")}</h1>
      <p className="notice block" role="note">
        {t("If someone may be seriously unwell or in immediate danger, seek emergency medical care now. Do not wait for MTK.",
           "اگر کوئی شدید بیمار ہو یا فوری خطرے میں ہو تو ابھی ہنگامی طبی مدد حاصل کریں۔ MTK کا انتظار نہ کریں۔")}
      </p>
      {done ? (
        <Notice tone="ok">
          {t("Saved on this device. MTK has not received it yet — a case number is issued when it syncs.",
             "اس ڈیوائس پر محفوظ ہو گیا۔ MTK کو ابھی موصول نہیں ہوا — سنک ہونے پر کیس نمبر جاری ہوگا۔")}
        </Notice>
      ) : (
        <>
          <fieldset className="tags"><legend>{t("What is it about? (choose any)", "شکایت کس بارے میں ہے؟")}</legend>
            {COMPLAINT_TAGS.map((tag) => (
              <label key={tag}><input type="checkbox" checked={tags.includes(tag)}
                onChange={(e) => setTags(e.target.checked ? [...tags, tag] : tags.filter((x) => x !== tag))} /> {LABELS[tag][ur ? 1 : 0]}</label>
            ))}
          </fieldset>
          <label className="check"><input type="checkbox" checked={harm} onChange={(e) => setHarm(e.target.checked)} /> {t("Someone may have been harmed", "کسی کو نقصان پہنچا ہو سکتا ہے")}</label>
          <div className="field"><label htmlFor="d">{t("What happened?", "کیا ہوا؟")}</label><textarea id="d" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="grid2">
            <div className="field"><label htmlFor="b">{t("Batch number (if known)", "بیچ نمبر (اگر معلوم ہو)")}</label><input id="b" dir="ltr" value={batch} onChange={(e) => setBatch(e.target.value)} /></div>
            <div className="field"><label htmlFor="c">{t("Contact (optional)", "رابطہ (اختیاری)")}</label><input id="c" dir="ltr" value={contact} onChange={(e) => setContact(e.target.value)} /></div>
          </div>
          <p className="muted">{t("Do not enter CNIC, passwords, OTPs or card numbers.", "شناختی کارڈ، پاس ورڈ، OTP یا کارڈ نمبر درج نہ کریں۔")}</p>
          <button type="button" className="btn primary" disabled={tags.length === 0 || description.trim().length < 5} onClick={() => void submit()}>{t("Submit complaint", "شکایت جمع کریں")}</button>
        </>
      )}
    </section>
  );
}

export default function ComplaintPage() {
  return <TillShell>{(onChange) => <ComplaintView onChange={onChange} />}</TillShell>;
}
