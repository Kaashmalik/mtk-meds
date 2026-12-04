"use client";

import { useEffect, useState } from "react";
import { expiryBucket, pakistanDate, type ExpiryBucket, unitLabel } from "@mtk/domain";
import type { CatalogItem } from "@mtk/sync";
import { TillShell } from "@/components/TillShell";
import { tillDb } from "@/lib/till";

const LABELS: Record<ExpiryBucket, string> = { expired: "Expired — blocked", "30": "Within 30 days", "60": "31–60 days", "90": "61–90 days", later: "Later" };
const TONE: Record<ExpiryBucket, string> = { expired: "block", "30": "warn", "60": "warn", "90": "neutral", later: "ok" };

function ExpiryView() {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const today = pakistanDate(new Date());
  useEffect(() => { void tillDb().catalog.toArray().then(setItems); }, []);
  const rows = items.flatMap((i) => i.lots.filter((l) => l.available > 0).map((l) => ({ i, l, b: expiryBucket(l.expiry, today) })))
    .filter((r) => r.b !== "later").sort((a, b) => a.l.expiry.localeCompare(b.l.expiry));
  return (
    <section className="panel pad">
      <h1>Expiry check · next 90 days</h1>
      <p className="muted">From this till's copy of branch stock. Expired and held batches are never offered at the counter.</p>
      {rows.length === 0 ? <p>Nothing expires in the next 90 days.</p> : (
        <table className="cart">
          <thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th>Status</th><th className="num">On hand</th></tr></thead>
          <tbody>{rows.map(({ i, l, b }) => (
            <tr key={l.id}><td>{i.brand} <strong className="strength">{i.strength}</strong></td><td>{l.batch}</td><td>{l.expiry}</td>
              <td><span className={`pill ${l.status !== "eligible" ? "block" : TONE[b]}`}>{l.status !== "eligible" ? `On ${l.status}` : LABELS[b]}</span></td>
              <td className="num">{l.available} {unitLabel(i.conversion.levels.at(-1)!.unit, l.available)}</td></tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}

export default function ExpiryPage() {
  return <TillShell>{() => <ExpiryView />}</TillShell>;
}
