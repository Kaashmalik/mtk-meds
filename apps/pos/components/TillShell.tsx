"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { getMeta } from "@mtk/sync";
import { APP_VERSION, bootstrap, saleInProgress, startInpTracking, tillDb, type Role, type SupportAccess } from "@/lib/till";
import { SyncBar } from "./SyncBar";

const LINKS: { href: string; label: string; roles?: Role[] }[] = [
  { href: "/", label: "Sale" },
  { href: "/returns", label: "Returns", roles: ["pharmacist", "owner"] },
  { href: "/receive", label: "Receive", roles: ["pharmacist", "owner", "buyer"] },
  { href: "/count", label: "Count" },
  { href: "/khata", label: "Khata" },
  { href: "/complaint", label: "Complaint" },
  { href: "/expiry", label: "Expiry" },
  { href: "/close", label: "Close shift" },
  { href: "/suppliers", label: "Suppliers", roles: ["pharmacist", "owner", "buyer"] },
  { href: "/transfers", label: "Transfers", roles: ["pharmacist", "owner", "buyer"] },
  { href: "/online", label: "Online orders", roles: ["pharmacist", "owner", "cashier"] },
  { href: "/owner", label: "Dashboard", roles: ["owner"] },
  { href: "/reports", label: "Reports", roles: ["pharmacist", "owner", "accountant"] },
  { href: "/manage", label: "Manage", roles: ["pharmacist", "owner"] },
  { href: "/setup", label: "Setup" },
];

export function TillShell({ children }: { children: (onChange: () => void) => ReactNode }) {
  const [state, setState] = useState<{ ready: boolean; reason?: string; signIn?: boolean } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [role, setRole] = useState<Role>("cashier");
  const [demo, setDemo] = useState(false);
  const [support, setSupport] = useState<SupportAccess | null>(null);
  const [update, setUpdate] = useState<ServiceWorker | null>(null);
  const [updateNote, setUpdateNote] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  /** Apply an app update only BETWEEN sales: never reload with a sale in progress (Design §5). */
  function applyUpdate() {
    if (saleInProgress.lines > 0) { setUpdateNote("Finish or hold the current sale first — the update will wait."); return; }
    update?.postMessage("apply-update");
  }
  const path = usePathname();

  useEffect(() => {
    startInpTracking();
    void bootstrap().then(async (s) => {
      setRole((await getMeta<Role>(tillDb(), "role")) ?? "cashier");
      setDemo((await getMeta<boolean>(tillDb(), "demo")) ?? false);
      const sa = await getMeta<SupportAccess | null>(tillDb(), "supportAccess");
      setSupport(sa && Date.parse(sa.until) > Date.now() ? sa : null);
      setState(s);
    });
    // Development builds reuse chunk names, so a cache-first service worker would serve stale code.
    // Use it in production, or in development only when NEXT_PUBLIC_MTK_SW_DEV=1 (offline testing).
    const swEnabled = process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_MTK_SW_DEV === "1";
    if (!swEnabled && "serviceWorker" in navigator) {
      // Bills live in IndexedDB, not in these caches; removing a stale dev worker loses nothing.
      void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()));
      void caches?.keys().then((ks) => ks.forEach((k) => void caches.delete(k)));
    }
    if (swEnabled && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").then((reg) => {
        const check = () => { if (reg.waiting) setUpdate(reg.waiting); };
        check();
        reg.addEventListener("updatefound", () => reg.installing?.addEventListener("statechange", check));
      }).catch(() => undefined);
      // Reload once the new version takes over, so pages match the new service worker.
      let reloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded) { reloaded = true; window.location.reload(); } });
    }
    // Ask the browser not to evict till data under storage pressure (a safeguard, not a backup).
    void navigator.storage?.persist?.().catch(() => undefined);
  }, []);

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.assign("/login");
  }

  async function switchRole(next: Role) {
    await fetch("/api/demo-role", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: next }) });
    window.location.reload();
  }

  return (
    <div className="shell till">
      <aside className="sidebar" data-open={menuOpen || undefined}>
        <div className="sidebar-top">
          <strong className="brand"><span className="brand-mark" aria-hidden="true">M</span>MTK Meds<span className="brand-sub">Counter</span></strong>
          <button type="button" className="menu-toggle" aria-expanded={menuOpen} aria-controls="till-nav" onClick={() => setMenuOpen((o) => !o)}>
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
        <nav aria-label="Till" id="till-nav">
          {LINKS.filter((l) => !l.roles || l.roles.includes(role)).map((l) => (
            <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined} onClick={() => setMenuOpen(false)}>{l.label}</Link>
          ))}
        </nav>
        <span className="role">
          {demo ? (
            <>
              <label htmlFor="demo-role" className="muted">Demo role</label>
              <select id="demo-role" value={role} onChange={(e) => void switchRole(e.target.value as Role)}>
                <option value="cashier">Cashier</option>
                <option value="pharmacist">Pharmacist</option>
                <option value="owner">Owner</option>
              </select>
            </>
          ) : (
            <>
              <span className="pill neutral">{role}</span>
              {state?.signIn ? <a className="btn small" href="/login">Sign in</a>
                : <button type="button" className="btn small" onClick={() => void signOut()}>Sign out</button>}
            </>
          )}
          <span className="version">v{APP_VERSION}</span>
        </span>
      </aside>
      <div className="workspace">
      {update && (
        <div className="notice warn pad" role="status">
          A new version of MTK Meds is ready. Bills waiting to sync are kept. <button type="button" className="btn small" onClick={applyUpdate}>Apply update now</button>
          {updateNote && <span> {updateNote}</span>}
        </div>
      )}
      {support && (
        <div className="notice warn pad" role="status">
          {support.breakGlass ? "Emergency " : ""}MTK Meds support can view this pharmacy&apos;s stock and sales records until{" "}
          {new Date(support.until).toLocaleString("en-PK")}. The owner can end this in Manage.
        </div>
      )}
      <SyncBar refreshKey={refreshKey} />
      <main>
        {state === null && <p className="muted pad">Opening till…</p>}
        {state?.signIn && !demo && (
          <p className="notice warn pad" role="status">
            {state.ready ? "Signed out — bills are saved on this till and will sync after you sign in. " : ""}
            <a href="/login">Sign in</a>
          </p>
        )}
        {state && !state.ready && <p className="notice block pad" role="alert">{state.reason}</p>}
        {state?.ready && children(() => setRefreshKey((k) => k + 1))}
      </main>
      </div>
    </div>
  );
}
