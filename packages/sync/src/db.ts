import Dexie, { type EntityTable } from "dexie";
import type { Lot, Operation, OperationType, PackConversion, Paisa, SearchItem } from "@mtk/domain";

/** One cached catalogue entry for offline selling (pack + this branch's offer + lots). */
export interface CatalogItem extends SearchItem {
  conversion: PackConversion;
  packPrice: Paisa;
  scheduleClass?: string | undefined;
  lots: Lot[];
}

export interface LocalSale {
  opId: string;
  deviceSeq: number;
  createdAt: string;
  total: Paisa;
  payload: SalePayload;
}

export interface SalePayload {
  total: Paisa;
  unverifiedQr: Paisa;
  soldAt: string;
  lines: unknown[];
  tenders: unknown[];
  allocations: { packId: string; lotId: string; quantity: number }[];
  /** Quantity sold with no known lot (stock deficit to reconcile, D-06). */
  unallocated: { packId: string; quantity: number }[];
}

export type OutboxState = "pending" | "acked" | "rejected";

export interface OutboxEntry {
  opId: string;
  deviceSeq: number;
  type: OperationType;
  op: Operation;
  state: OutboxState;
  attempts: number;
  lastError?: string | undefined;
  createdAt: string;
  ackedAt?: string | undefined;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

export type MtkLocalDb = Dexie & {
  catalog: EntityTable<CatalogItem, "id">;
  sales: EntityTable<LocalSale, "opId">;
  outbox: EntityTable<OutboxEntry, "opId">;
  meta: EntityTable<MetaEntry, "key">;
};

/**
 * Open the till's local database. Schema changes MUST add a new version and keep
 * old ones, so pending bills survive app updates (Master §3).
 */
export function openLocalDb(name = "mtk-till"): MtkLocalDb {
  const db = new Dexie(name) as MtkLocalDb;
  db.version(1).stores({
    catalog: "id, brand, *codes",
    sales: "opId, deviceSeq, createdAt",
    outbox: "opId, deviceSeq, state, [state+deviceSeq]",
    meta: "key",
  });
  return db;
}

export interface DeviceIdentity {
  tenantId: string;
  branchId: string;
  deviceId: string;
}

export async function getMeta<T>(db: MtkLocalDb, key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}

export async function setMeta(db: MtkLocalDb, key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

export async function enrollDevice(db: MtkLocalDb, identity: DeviceIdentity): Promise<void> {
  const existing = await getMeta<DeviceIdentity>(db, "identity");
  if (existing && existing.deviceId !== identity.deviceId) {
    const pending = await db.outbox.where("state").equals("pending").count();
    if (pending > 0) throw new Error(`cannot re-enrol: ${pending} bill(s) not yet synced`);
  }
  await db.transaction("rw", db.meta, async () => {
    await setMeta(db, "identity", identity);
    if ((await getMeta<number>(db, "nextSeq")) === undefined) await setMeta(db, "nextSeq", 1);
  });
}
