"use client";

import { useEffect, useState } from "react";
import { search, unitLabel } from "@mtk/domain";
import { queueOperation, type CatalogItem } from "@mtk/sync";
import { TillShell } from "@/components/TillShell";
import { tillDb } from "@/lib/till";
import { Notice } from "@/components/ui";

/** Blind count: the expected quantity is deliberately NOT shown (Master §1 workflow 3). */
function CountView({ onChange }: { onChange: () => void }) {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [query, setQuery] = useState("");
  const [pack, setPack] = useState<CatalogItem | null>(null);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { void tillDb().catalog.toArray().then(setCatalog); }, []);

  async function submit() {
    if (!pack) return;
    let n = 0;
    for (const lot of pack.lots) {
      const v = counts[lot.id];
      if (v === undefined || v.trim() === "") continue;
      await queueOperation(tillDb(), "stock.counted", { lotId: lot.id, counted: Number(v) });
      n++;
    }
    setMsg(`${n} batch count(s) saved · differences go to a manager for approval`);
    setCounts({}); setPack(null); setQuery("");
    onChange();
  }

  return (
    <section className="panel pad stack">
      <h1>Blind stock count</h1>
      <p className="muted">Count what is physically on the shelf for each batch. The system quantity is hidden on purpose.</p>
      <div className="field"><label htmlFor="cq">Product</label><input id="cq" value={query} onChange={(e) => { setQuery(e.target.value); setPack(null); }} autoComplete="off" /></div>
      {!pack && query && (
        <ul className="list">{search(catalog, query, 6).hits.map((h) => (
          <li key={h.item.id}><span>{h.item.brand} <strong className="strength">{h.item.strength}</strong></span>
            <button type="button" className="btn small" onClick={() => setPack(h.item)}>Count this</button></li>))}</ul>
      )}
      {pack && (
        <>
          <h2>{pack.brand} {pack.strength}</h2>
          {pack.lots.map((lot) => (
            <div className="field" key={lot.id}>
              <label htmlFor={`c-${lot.id}`}>Batch {lot.batch} · exp {lot.expiry} — counted {unitLabel(pack.conversion.levels.at(-1)!.unit, 2)}</label>
              <input id={`c-${lot.id}`} inputMode="numeric" value={counts[lot.id] ?? ""} onChange={(e) => setCounts({ ...counts, [lot.id]: e.target.value.replace(/\D/g, "") })} />
            </div>
          ))}
          <button type="button" className="btn primary" disabled={Object.values(counts).every((v) => !v)} onClick={() => void submit()}>Save count</button>
        </>
      )}
      {msg && <Notice tone="ok">{msg}</Notice>}
    </section>
  );
}

export default function CountPage() {
  return <TillShell>{(onChange) => <CountView onChange={onChange} />}</TillShell>;
}
