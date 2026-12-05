"use client";

import { useEffect, useId, useRef, useState } from "react";
import { formatPKR } from "@mtk/domain";

/** Axis labels: 150k, 1.2M. Tooltips and tables use formatPKR. */
export function compactPKR(paisa: number): string {
  const r = paisa / 100;
  if (r >= 1_000_000) return `${+(r / 1_000_000).toFixed(1)}M`;
  if (r >= 1_000) return `${+(r / 1_000).toFixed(r >= 10_000 ? 0 : 1)}k`;
  return String(Math.round(r));
}

/** "2026-11-15" → "Nov 15" (the string is already a Karachi calendar day). */
export function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-PK", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** "2026-11" → "Nov". */
export function shortMonth(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-PK", { month: "short", timeZone: "UTC" });
}

/** A round axis top a little above the largest value, with 4 even steps. */
function niceMax(max: number): number {
  if (max <= 0) return 100;
  const step = 10 ** Math.floor(Math.log10(max / 4));
  const unit = [1, 2, 2.5, 5, 10].map((m) => m * step).find((u) => u * 4 >= max) ?? step * 10;
  return unit * 4;
}

const L = 44, R = 12, T = 16, B = 28;

/** Draw at the container's real pixel width so axis text stays 11px on a phone and in narrow cards. */
function useChartSize(): [React.RefObject<HTMLElement | null>, number, number] {
  const ref = useRef<HTMLElement | null>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { if (e) setW(Math.max(280, Math.round(e.contentRect.width))); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w, Math.round(Math.min(260, Math.max(180, w * 0.42)))];
}

/** Area + line chart of money over days. Hover or focus a point for its value; a hidden table carries the data for screen readers. */
export function TrendChart({ points, label }: { points: { x: string; y: number; note?: string }[]; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const gid = useId();
  const [ref, W, H] = useChartSize();
  if (points.length === 0) return <p className="muted">No sales yet.</p>;
  const top = niceMax(Math.max(...points.map((p) => p.y)));
  const px = (i: number) => L + (points.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (points.length - 1));
  const py = (v: number) => T + (H - T - B) * (1 - v / top);
  const line = points.map((p, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(p.y).toFixed(1)}`).join(" ");
  const area = `${line} L${px(points.length - 1).toFixed(1)},${py(0)} L${px(0).toFixed(1)},${py(0)} Z`;
  const ticks = [0, 1, 2, 3, 4].map((k) => (top * k) / 4);
  const every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor((W - L - R) / 64))));
  const a = active === null ? null : points[active]!;
  return (
    <figure className="chart" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onMouseLeave={() => setActive(null)}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--mtk-cta-fill)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--mtk-cta-fill)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={py(v)} y2={py(v)} className="grid" />
            <text x={L - 8} y={py(v) + 4} textAnchor="end" className="axis">{compactPKR(v)}</text>
          </g>
        ))}
        {points.map((p, i) => (i % every === 0 || i === points.length - 1) && (
          <text key={p.x} x={px(i)} y={H - 8} textAnchor="middle" className="axis">{p.x}</text>
        ))}
        <path d={area} fill={`url(#${gid})`} />
        <path d={line} className="line" />
        {points.map((p, i) => (
          <g key={p.x}>
            {/* Wide invisible hit area per point so hover works on a phone too. */}
            <rect x={px(i) - (W - L - R) / points.length / 2} y={T} width={(W - L - R) / points.length} height={H - T - B}
              fill="transparent" onMouseEnter={() => setActive(i)} onClick={() => setActive(i)} />
            <circle cx={px(i)} cy={py(p.y)} r={active === i ? 6 : points.length > 14 ? 2.5 : 4} className="dot"
              tabIndex={0} aria-label={`${p.x}: ${formatPKR(p.y)}`} onFocus={() => setActive(i)} onBlur={() => setActive(null)} />
          </g>
        ))}
        {a && active !== null && (
          <g transform={`translate(${Math.min(Math.max(px(active), L + 70), W - R - 70)}, ${Math.max(py(a.y) - 58, 4)})`} className="tip" aria-hidden="true">
            <rect x={-70} y={0} width={140} height={a.note ? 50 : 36} rx={8} />
            <text x={0} y={15} textAnchor="middle" className="tip-label">{a.x}</text>
            <text x={0} y={31} textAnchor="middle" className="tip-value">{formatPKR(a.y)}</text>
            {a.note && <text x={0} y={45} textAnchor="middle" className="tip-label">{a.note}</text>}
          </g>
        )}
      </svg>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>{points.map((p) => <tr key={p.x}><th scope="row">{p.x}</th><td>{formatPKR(p.y)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/** Vertical bars per month; the current (last) month is the darker bar. */
export function BarChart({ bars, label }: { bars: { x: string; y: number }[]; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const [ref, W, H] = useChartSize();
  if (bars.length === 0) return null;
  const top = niceMax(Math.max(...bars.map((b) => b.y)));
  const slot = (W - L - R) / bars.length;
  const py = (v: number) => T + (H - T - B) * (1 - v / top);
  const a = active === null ? null : bars[active]!;
  const labelEvery = slot < 30 ? 2 : 1;
  return (
    <figure className="chart" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onMouseLeave={() => setActive(null)}>
        {[0, 1, 2, 3, 4].map((k) => (top * k) / 4).map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={py(v)} y2={py(v)} className="grid" />
            <text x={L - 8} y={py(v) + 4} textAnchor="end" className="axis">{compactPKR(v)}</text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = L + i * slot + slot * 0.2;
          return (
            <g key={b.x}>
              <rect x={x} y={py(b.y)} width={slot * 0.6} height={Math.max(py(0) - py(b.y), b.y > 0 ? 1 : 0)} rx={3}
                className={i === bars.length - 1 ? "bar current" : "bar"} tabIndex={0} aria-label={`${b.x}: ${formatPKR(b.y)}`}
                onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(i)} />
              {(i % labelEvery === 0 || i === bars.length - 1) && <text x={L + i * slot + slot / 2} y={H - 8} textAnchor="middle" className="axis">{b.x}</text>}
            </g>
          );
        })}
        {a && active !== null && (
          <g transform={`translate(${Math.min(Math.max(L + active * slot + slot / 2, L + 70), W - R - 70)}, ${Math.max(py(a.y) - 44, 4)})`} className="tip" aria-hidden="true">
            <rect x={-70} y={0} width={140} height={36} rx={8} />
            <text x={0} y={15} textAnchor="middle" className="tip-label">{a.x}</text>
            <text x={0} y={31} textAnchor="middle" className="tip-value">{formatPKR(a.y)}</text>
          </g>
        )}
      </svg>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>{bars.map((b) => <tr key={b.x}><th scope="row">{b.x}</th><td>{formatPKR(b.y)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/** Tiny trend line, decorative (the row's text carries the numbers). */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const d = values.map((v, i) => `${i ? "L" : "M"}${((i * 100) / (values.length - 1)).toFixed(1)},${(28 - (v / max) * 24).toFixed(1)}`).join(" ");
  return (
    <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <path d={`${d} L100,30 L0,30 Z`} className="spark-area" />
      <path d={d} className="spark-line" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Ring showing the in-stock share; the legend beside it carries every number. */
export function Donut({ parts }: { parts: { value: number; tone: "ok" | "warn" | "block" }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const r = 42, c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg className="donut" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r={r} className="donut-track" />
      {total > 0 && parts.map((p, i) => {
        const len = (p.value / total) * c;
        const el = <circle key={i} cx="50" cy="50" r={r} className={`donut-seg ${p.tone}`} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} />;
        offset += len;
        return el;
      })}
    </svg>
  );
}
