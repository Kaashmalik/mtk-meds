import type { DeviceHealth, SupplierEntry } from "@mtk/domain";
import { asUser, type Database } from "./db";

/** Phase 3 services. All run as the user, under RLS, with explicit tenant ids. */

export interface HeartbeatInput {
  deviceId: string;
  appVersion: string;
  pendingCount: number;
  oldestPendingAt: string | null;
  rejectedCount: number;
  storageFreeMb: number | null;
  /** p75 interaction latency (INP-style) measured on the till since it opened; null when too few interactions. */
  inpP75Ms?: number | null;
}

export async function recordHeartbeat(db: Database, userId: string, h: HeartbeatInput): Promise<void> {
  await asUser(db, userId, (tx) => tx.query("select public.device_heartbeat($1, $2, $3, $4, $5, $6, $7)",
    [h.deviceId, h.appVersion, h.pendingCount, h.oldestPendingAt, h.rejectedCount, h.storageFreeMb, h.inpP75Ms ?? null]));
}

export async function listDevices(db: Database, userId: string, tenantId: string): Promise<DeviceHealth[]> {
  return asUser(db, userId, async (tx) => (await tx.query<{ id: string; name: string; last_seen_at: string | null; pending_count: number;
    oldest_pending_at: string | null; rejected_count: number; storage_free_mb: number | null; app_version: string | null }>(
    `select id, name, last_seen_at::text, pending_count, oldest_pending_at::text, rejected_count, storage_free_mb, app_version
       from public.devices where tenant_id = $1 and revoked_at is null order by name`, [tenantId],
  )).rows.map((r) => ({ deviceId: r.id, name: r.name, lastSeenAt: r.last_seen_at, pendingCount: r.pending_count, oldestPendingAt: r.oldest_pending_at,
    rejectedCount: r.rejected_count, storageFreeMb: r.storage_free_mb, appVersion: r.app_version })));
}

export interface ConflictRow { id: number; opId: string; reason: string; type: string | null; receivedAt: string }

export async function listOpenConflicts(db: Database, userId: string, tenantId: string): Promise<ConflictRow[]> {
  return asUser(db, userId, async (tx) => (await tx.query<{ id: number; op_id: string; reason: string; type: string | null; received_at: string }>(
    `select id, op_id, reason, payload ->> 'type' as type, received_at::text from public.operation_conflicts
      where tenant_id = $1 and status = 'open' order by received_at`, [tenantId],
  )).rows.map((r) => ({ id: Number(r.id), opId: r.op_id, reason: r.reason, type: r.type, receivedAt: r.received_at })));
}

export async function resolveConflict(db: Database, userId: string, id: number, resolution: string): Promise<void> {
  await asUser(db, userId, (tx) => tx.query("select public.resolve_conflict($1, $2)", [id, resolution]));
}

export interface SupplierLedger { supplierId: string; name: string; entries: SupplierEntry[] }

export async function listSupplierLedgers(db: Database, userId: string, tenantId: string): Promise<SupplierLedger[]> {
  return asUser(db, userId, async (tx) => {
    const { rows } = await tx.query<{ id: string; name: string; entries: SupplierEntry[] | null }>(
      `select s.id, s.name,
              (select json_agg(json_build_object('kind', l.kind, 'amount', l.amount_paisa, 'at', l.created_at::text) order by l.created_at)
                 from public.supplier_ledger l where l.supplier_id = s.id) as entries
         from public.suppliers s where s.tenant_id = $1 and s.active order by s.name`, [tenantId]);
    return rows.map((r) => ({ supplierId: r.id, name: r.name, entries: (r.entries ?? []).map((e) => ({ ...e, amount: Number(e.amount) })) }));
  });
}

export interface PoLine { packId: string; qty: number; price: number }
export interface PurchaseOrderRow { id: string; supplierId: string; status: string; lines: PoLine[]; received: { packId: string; paidQty: number; unitPrice: number }[]; createdAt: string }

export async function listPurchaseOrders(db: Database, userId: string, tenantId: string): Promise<PurchaseOrderRow[]> {
  return asUser(db, userId, async (tx) => (await tx.query<{ id: string; supplier_id: string; status: string; lines: PoLine[]; received: PurchaseOrderRow["received"] | null; created_at: string }>(
    `select po.id, po.supplier_id, po.status, po.lines, po.created_at::text,
            (select json_agg(l) from public.goods_receipts g, jsonb_array_elements(g.lines) l where g.po_id = po.id) as received
       from public.purchase_orders po where po.tenant_id = $1 order by po.created_at desc limit 50`, [tenantId],
  )).rows.map((r) => ({ id: r.id, supplierId: r.supplier_id, status: r.status, lines: r.lines, received: r.received ?? [], createdAt: r.created_at })));
}

export interface GrossProfit { revenue: number; refunds: number; cogs: number; grossProfit: number; uncostedUnits: number; bills: number }

export async function grossProfit(db: Database, userId: string, tenantId: string, from: string, to: string): Promise<GrossProfit> {
  return asUser(db, userId, async (tx) => {
    const r = (await tx.query<Record<string, string>>("select * from public.gross_profit($1, $2::date, $3::date)", [tenantId, from, to])).rows[0]!;
    return { revenue: Number(r.revenue), refunds: Number(r.refunds), cogs: Number(r.cogs), grossProfit: Number(r.gross_profit), uncostedUnits: Number(r.uncosted_units), bills: Number(r.bills) };
  });
}
