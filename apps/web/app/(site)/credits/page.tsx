import type { Metadata } from "next";
import Image from "next/image";
import { CREDITS, licenceName } from "@/lib/credits";
import { FOUNDER } from "@/lib/site";

export const metadata: Metadata = { title: "Photo credits", alternates: { canonical: "/credits" } };

export default function Credits() {
  const list = Object.entries(CREDITS);
  return (
    <section className="page">
      <div className="wrap">
        <h1>Photo credits</h1>
        <div className="prose">
          <p className="lede">The photographs on this site are real photos published under open licences that allow commercial use. We resized them, and cropped one; we did not alter what they show. They illustrate product types and pharmacies in general: they are not photos of a particular shop or pack.</p>
          <p>Screenshots of MTK Meds are of the real software running our demo pharmacy. The portrait of {FOUNDER.name} is owned by MTK Codex.</p>
        </div>
        <ul className="credits">
          {list.map(([name, c]) => (
            <li key={name}>
              <Image src={`/images/photos/${c.file}`} alt={c.alt} width={c.width} height={c.height} sizes="300px" />
              <b>{c.title ?? name}</b><br />
              {c.creator ? <>by {c.creator_url ? <a href={c.creator_url}>{c.creator}</a> : c.creator}, </> : null}
              {c.license_url ? <a href={c.license_url}>{licenceName(c)}</a> : licenceName(c)}
              {c.source && <> · <a href={c.source}>source</a></>}
              <br />Changes: {c.modified}.
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
