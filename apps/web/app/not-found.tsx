import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ minHeight: "70vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "var(--f-archivo), system-ui", color: "#13233A", background: "#F7F8F6", textAlign: "center" }}>
      <div>
        <h1 style={{ fontSize: 40, fontVariationSettings: '"wdth" 125', marginBottom: 12 }}>This page isn&apos;t on the shelf</h1>
        <p style={{ marginBottom: 24 }}>The link may be old, or the page has moved.</p>
        <Link href="/" style={{ fontWeight: 700, color: "#0A7B50" }}>Go to the MTK Meds home page</Link>
      </div>
    </main>
  );
}
