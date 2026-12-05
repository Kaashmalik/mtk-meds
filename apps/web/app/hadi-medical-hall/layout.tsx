import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { SHOP } from "@/lib/shop";
import "./store.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--f-figtree", display: "swap" });

export const metadata: Metadata = {
  title: `${SHOP.name}, ${SHOP.town}: medicines for collection`,
  description: `Order medicines from ${SHOP.name} in ${SHOP.town} and collect them from the counter. Prescription medicines are quoted by the pharmacy. A showcase storefront running on MTK Meds.`,
  alternates: { canonical: "/hadi-medical-hall" },
  // Showcase with placeholder shop details: keep it out of search results until the shop's details are verified.
  robots: { index: false, follow: true },
};

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return <div className={`store ${figtree.variable}`}>{children}</div>;
}
