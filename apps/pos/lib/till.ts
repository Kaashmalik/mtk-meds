import { offlineMayStartSale, pakistanDate, verifyEntitlement, type EntitlementPayload, type LasaEntry } from "@mtk/domain";
import {
  enrollDevice,
  getMeta,
  openLocalDb,
  queueStatus,
  setMeta,
  syncAll,
  type CatalogItem,
  type DeviceIdentity,
  type MtkLocalDb,
  type PushReport,
  type Transport,
} from "@mtk/sync";

let db: MtkLocalDb | null = null;

export function tillDb(): MtkLocalDb {
  db ??= openLocalDb("mtk-till");
  return db;
}

export interface CachedCustomer { id: string; name: string; phone: string | null; limit: number; balance: number }
export interface CachedSupplier { id: string; name: string }
/** MTK support can currently read this pharmacy's operational records (always bannered). */
export interface SupportAccess { until: string; breakGlass: boolean }
export type Role = "cashier" | "pharmacist" | "owner" | "buyer" | "accountant";

export const httpTransport: Transport = async (ops) => {
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ops }),
  });
  if (!res.ok) throw new Error(`server responded ${res.status}`);
  return res.json();
};

interface BootstrapPayload {
  items: CatalogItem[];
  lasa: LasaEntry[];
  customers: CachedCustomer[];
  suppliers: CachedSupplier[];
  safetyAt: string;
}

/**
 * Enrol this browser as the branch till and refresh offline data.
 * - No pending bills: replace the catalogue (server stock is authoritative).
 * - Pending bills: keep local quantities (they already include unsynced sales) but
 *   ALWAYS apply the latest lot statuses, so holds and recalls reach the till.
 */
export async function bootstrap(): Promise<{ ready: boolean; reason?: string; signIn?: boolean }> {
  const local = tillDb();
  let signIn = false;
  try {
    const session = await fetch("/api/session", { cache: "no-store" });
    if (session.ok) {
      const s = (await session.json()) as DeviceIdentity & { role: Role; demo: boolean; flags?: Record<string, boolean>; supportAccess?: SupportAccess | null };
      await enrollDevice(local, { tenantId: s.tenantId, branchId: s.branchId, deviceId: s.deviceId });
      await setMeta(local, "role", s.role);
      await setMeta(local, "demo", s.demo);
      await setMeta(local, "flags", s.flags ?? {});
      await setMeta(local, "supportAccess", s.supportAccess ?? null);
      await refreshEntitlement();
    } else if (session.status === 401 || session.status === 403) {
      signIn = true; // bills already on this till stay safe; syncing waits for sign-in
      // Never keep the previous user's privileges while signed out.
      await setMeta(local, "role", "cashier");
      await setMeta(local, "demo", false);
    }
    const res = await fetch("/api/catalog", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as BootstrapPayload;
      const pending = (await queueStatus(local)).pendingCount;
      await local.transaction("rw", local.catalog, local.meta, async () => {
        if (pending === 0) {
          await local.catalog.clear();
          await local.catalog.bulkPut(data.items);
        } else {
          for (const fresh of data.items) {
            const mine = await local.catalog.get(fresh.id);
            if (!mine) { await local.catalog.put(fresh); continue; }
            const status = new Map(fresh.lots.map((l) => [l.id, l.status]));
            await local.catalog.put({ ...mine, lots: mine.lots.map((l) => ({ ...l, status: status.get(l.id) ?? l.status })) });
          }
        }
        await setMeta(local, "lasa", data.lasa);
        await setMeta(local, "customers", data.customers);
        await setMeta(local, "suppliers", data.suppliers);
        await setMeta(local, "safetyAt", data.safetyAt);
      });
    }
  } catch {
    // Offline: fall through and use what is cached.
  }
  const identity = await getMeta<DeviceIdentity>(local, "identity");
  const count = await local.catalog.count();
  if (!identity) return { ready: false, signIn, reason: signIn ? "Sign in to set up this till." : "This till has not been enrolled yet. Connect once to set it up." };
  if (count === 0) return { ready: false, signIn, reason: "No catalogue on this device yet. Connect once to download it." };
  return { ready: true, signIn };
}

export async function syncNow(): Promise<PushReport> {
  const report = await syncAll(tillDb(), httpTransport);
  // A payment recorded since the last sync lifts restrictions without a reload.
  if (!report.networkError) await refreshEntitlement();
  return report;
}

// ---------------------------------------------------------------- subscription entitlement (D-20)

interface StoredEntitlement { token: string; publicKey: JsonWebKey }

/** A key baked into the build wins over one served at runtime (production hardening). */
const BUILT_IN_KEY = process.env.NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK;

/** Fetch a fresh signed entitlement. Failure keeps the stored one (offline keeps working). */
export async function refreshEntitlement(): Promise<void> {
  try {
    const res = await fetch("/api/entitlement", { cache: "no-store" });
    if (!res.ok) return;
    const j = (await res.json()) as StoredEntitlement;
    await setMeta(tillDb(), "entitlement", { token: j.token, publicKey: j.publicKey } satisfies StoredEntitlement);
  } catch { /* offline */ }
}

export interface SellCheck { allowed: boolean; payload: EntitlementPayload | null }

/**
 * May this till START a new sale today? Decided offline from the signed token:
 * missing, forged or other-till tokens fail closed. Never blocks finishing a sale
 * already on screen, or syncing bills already made.
 */
export async function sellCheck(today: string = pakistanDate(new Date())): Promise<SellCheck> {
  const local = tillDb();
  const stored = await getMeta<StoredEntitlement>(local, "entitlement");
  const identity = await getMeta<DeviceIdentity>(local, "identity");
  if (!stored || !identity) return { allowed: false, payload: null };
  try {
    const jwk = BUILT_IN_KEY ? (JSON.parse(BUILT_IN_KEY) as JsonWebKey) : stored.publicKey;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const payload = await verifyEntitlement(stored.token, key);
    return { allowed: offlineMayStartSale(payload, identity.deviceId, today), payload };
  } catch {
    return { allowed: false, payload: null };
  }
}

export async function currentRole(): Promise<Role> {
  return (await getMeta<Role>(tillDb(), "role")) ?? "cashier";
}

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";

/** Best-effort check-in so the owner can see every till's health (Phase 3). */
/**
 * Interaction latency on this till (the measurement behind INP): the longest event duration
 * per interaction, last 200 interactions. Reported as p75 with the heartbeat; the target is
 * p75 at or under 200 ms. Nothing about what was typed or clicked is kept, only durations.
 */
const inp = { started: false, byInteraction: new Map<number, number>(), recent: [] as number[] };
export function startInpTracking(): void {
  if (inp.started || typeof PerformanceObserver === "undefined" || !PerformanceObserver.supportedEntryTypes?.includes("event")) return;
  inp.started = true;
  const flush = (id: number) => {
    const d = inp.byInteraction.get(id);
    if (d === undefined) return;
    inp.byInteraction.delete(id);
    inp.recent.push(d);
    if (inp.recent.length > 200) inp.recent.shift();
  };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as (PerformanceEntry & { interactionId?: number })[]) {
      const id = e.interactionId ?? 0;
      if (!id) continue;
      inp.byInteraction.set(id, Math.max(inp.byInteraction.get(id) ?? 0, Math.round(e.duration)));
      // An interaction's entries arrive together; keep at most a few open so memory stays flat.
      if (inp.byInteraction.size > 5) flush(inp.byInteraction.keys().next().value as number);
    }
  }).observe({ type: "event", buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
}
export function inpP75(): number | null {
  for (const id of [...inp.byInteraction.keys()]) { const d = inp.byInteraction.get(id)!; inp.byInteraction.delete(id); inp.recent.push(d); }
  if (inp.recent.length > 200) inp.recent.splice(0, inp.recent.length - 200);
  if (inp.recent.length < 10) return null;
  const sorted = [...inp.recent].sort((x, y) => x - y);
  return sorted[Math.ceil(sorted.length * 0.75) - 1]!;
}

export async function sendHeartbeat(): Promise<void> {
  const status = await queueStatus(tillDb());
  const est = await navigator.storage?.estimate?.().catch(() => undefined);
  const storageFreeMb = est?.quota !== undefined && est.usage !== undefined ? Math.round((est.quota - est.usage) / 1_048_576) : null;
  await fetch("/api/heartbeat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ appVersion: APP_VERSION, pendingCount: status.pendingCount, oldestPendingAt: status.oldestPendingAt, rejectedCount: status.rejectedCount, storageFreeMb, inpP75Ms: inpP75() }),
  }).catch(() => undefined);
}

/** Number of lines in the sale being built; updates must not reload the page mid-sale. */
export const saleInProgress = { lines: 0 };
