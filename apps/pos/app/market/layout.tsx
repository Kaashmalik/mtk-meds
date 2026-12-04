import type { Metadata } from "next";
import { SpeculationRules } from "./speculation";

export const metadata: Metadata = { title: "MTK Meds · Find medicines near you", description: "Order from verified pharmacies near you and collect in store." };

export default function MarketLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="/market">MTK Meds</a>
        <nav aria-label="Marketplace"><a href="/market">Search</a><a href="/market/orders">My orders</a><a href="/market/account">Account</a></nav>
      </header>
      <main className="pad">{children}</main>
      <SpeculationRules />
    </div>
  );
}
