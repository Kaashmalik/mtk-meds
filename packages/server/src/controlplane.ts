import { evaluateFlags, type FeatureFlag, type FlagContext, type FlagOverride, type TenantLifecycle } from "@mtk/domain";
import { AuthError } from "./auth";
import { asUser, type Database, type Queryable } from "./db";

/**
 * Control plane services (Master §6). Every call runs AS the admin or owner, so
 * the database functions decide who may do what and write the audit log.
 */

/** Turn "not allowed" database errors into 403s; anything else is a real failure. */
async function guarded<T>(db: Database, userId: string, fn: (tx: Queryable) => Promise<T>): Promise<T> {
  try {
    return await asUser(db, userId, fn);
  } catch (err) {
    const e = err as { code?: string; message?: string };
    if (e?.code === "42501") throw new AuthError(e.message ?? "not allowed", 403);
    throw err;
  }
}
const call = async <T = unknown>(db: Database, userId: string, sql: string, params: unknown[]): Promise<T> =>
  guarded(db, userId, async (tx) => (await tx.query<{ r: T }>(`select ${sql} as r`, params)).rows[0]!.r);

// ---------------------------------------------------------------- tenants

export const setTenantLifecycle = (db: Database, adminId: string, tenantId: string, to: TenantLifecycle, reason: string) =>
  call(db, adminId, "public.admin_set_tenant_lifecycle($1, $2, $3)", [tenantId, to, reason]);

export const verifyLicence = (db: Database, adminId: string, tenantId: string, licenceNumber: string, validUntil: string, reason: string) =>
  call(db, adminId, "public.admin_verify_licence($1, $2, $3::date, $4)", [tenantId, licenceNumber, validUntil, reason]);

export interface TenantHealth {
  tenantId: string; tenantName: string; lifecycle: string; subscriptionState: string | null; devices: number;
  silentDevices: number; pendingBills: number; oldestPendingAt: string | null; openConflicts: number; lastSeenAt: string | null;
}

/** Sync lag, silent tills and review queue by tenant (support, super admin, auditor). */
export async function platformHealth(db: Database, adminId: string): Promise<TenantHealth[]> {
  return guarded(db, adminId, async (tx) => (await tx.query<Record<string, unknown>>("select * from public.admin_platform_health()")).rows.map((r) => ({
    tenantId: r.tenant_id as string, tenantName: r.tenant_name as string, lifecycle: r.lifecycle as string,
    subscriptionState: (r.subscription_state as string | null) ?? null, devices: Number(r.devices), silentDevices: Number(r.silent_devices),
    pendingBills: Number(r.pending_bills), oldestPendingAt: r.oldest_pending_at ? new Date(r.oldest_pending_at as string).toISOString() : null,
    openConflicts: Number(r.open_conflicts), lastSeenAt: r.last_seen_at ? new Date(r.last_seen_at as string).toISOString() : null,
  })));
}

// ---------------------------------------------------------------- two-person rule

export type ApprovalAction =
  | "tenant.delete" | "tenant.bulk_export" | "plan.price_change" | "subscription.custom_price" | "subscription.comp_period"
  | "subscription.suspend" | "subscription.reactivate" | "config.global_change" | "support.break_glass" | "safety.recall_broadcast" | "safety.lasa_remove";

export async function requestApproval(
  db: Database, adminId: string, action: ApprovalAction, tenantId: string | null, payload: Record<string, unknown>, reason: string,
): Promise<string> {
  return guarded(db, adminId, async (tx) => (await tx.query<{ id: string }>(
    "insert into public.approval_requests (action, tenant_id, payload, reason) values ($1, $2, $3::jsonb, $4) returning id",
    [action, tenantId, JSON.stringify(payload), reason])).rows[0]!.id);
}
export const approveRequest = (db: Database, adminId: string, requestId: string) => call(db, adminId, "public.approve_request($1)", [requestId]);
export const rejectRequest = (db: Database, adminId: string, requestId: string, reason: string) =>
  call(db, adminId, "public.reject_request($1, $2)", [requestId, reason]);
export const executeRequest = (db: Database, adminId: string, requestId: string) =>
  call<Record<string, unknown>>(db, adminId, "public.execute_request($1)", [requestId]);

// ---------------------------------------------------------------- feature flags

export const killFeature = (db: Database, adminId: string, key: string, killed: boolean, reason: string) =>
  call(db, adminId, "public.admin_kill_feature($1, $2, $3)", [key, killed, reason]);

/**
 * Flags for one till (trusted server read: overrides name other tenants, so tills
 * never read that table themselves).
 */
export async function flagsFor(db: Database, ctx: FlagContext): Promise<Record<string, boolean>> {
  const flags = (await db.query<{ key: string; enabled: boolean; killed: boolean; rollout_percent: number }>(
    "select key, enabled, killed, rollout_percent from public.feature_flags")).rows
    .map((f): FeatureFlag => ({ key: f.key, enabled: f.enabled, killed: f.killed, rolloutPercent: f.rollout_percent }));
  const overrides = (await db.query<{ flag_key: string; scope: FlagOverride["scope"]; scope_id: string; enabled: boolean }>(
    `select flag_key, scope, scope_id, enabled from public.feature_flag_overrides
      where (scope = 'tenant' and scope_id = $1) or (scope = 'branch' and scope_id = $2) or (scope = 'plan' and scope_id = $3)`,
    [ctx.tenantId, ctx.branchId ?? "", ctx.planId ?? ""])).rows
    .map((o): FlagOverride => ({ flagKey: o.flag_key, scope: o.scope, scopeId: o.scope_id, enabled: o.enabled }));
  return evaluateFlags(flags, overrides, ctx);
}

// ---------------------------------------------------------------- support elevation

export const requestSupportAccess = (db: Database, adminId: string, tenantId: string, reason: string, minutes: number) =>
  call<string>(db, adminId, "public.request_support_access($1, $2, $3)", [tenantId, reason, minutes]);
export const decideSupportAccess = (db: Database, ownerId: string, elevationId: string, approve: boolean) =>
  call(db, ownerId, "public.owner_decide_support_access($1, $2)", [elevationId, approve]);
export const revokeSupportAccess = (db: Database, userId: string, elevationId: string) =>
  call(db, userId, "public.revoke_support_access($1)", [elevationId]);

export interface SupportElevationView {
  id: string; reason: string; minutes: number; breakGlass: boolean; requestedAt: string;
  approvedAt: string | null; expiresAt: string | null; revokedAt: string | null; active: boolean;
}

/** What the owner sees: pending requests to decide, and any access in force (bannered on every till). */
export async function listSupportAccess(db: Database, userId: string, tenantId: string): Promise<SupportElevationView[]> {
  return guarded(db, userId, async (tx) => (await tx.query<Record<string, unknown>>(
    `select id, reason, minutes, break_glass, requested_at, approved_at, expires_at, revoked_at,
            (approved_at is not null and revoked_at is null and expires_at > now()) as active
       from public.support_elevations where tenant_id = $1
        and (revoked_at is null and (approved_at is null or expires_at > now()))
      order by requested_at desc limit 20`, [tenantId])).rows.map((r) => ({
    id: r.id as string, reason: r.reason as string, minutes: Number(r.minutes), breakGlass: r.break_glass as boolean,
    requestedAt: new Date(r.requested_at as string).toISOString(),
    approvedAt: r.approved_at ? new Date(r.approved_at as string).toISOString() : null,
    expiresAt: r.expires_at ? new Date(r.expires_at as string).toISOString() : null,
    revokedAt: r.revoked_at ? new Date(r.revoked_at as string).toISOString() : null, active: r.active as boolean,
  })));
}

// ---------------------------------------------------------------- tenant export / offboarding

export const requestOwnerExport = (db: Database, ownerId: string, tenantId: string) =>
  call<string>(db, ownerId, "public.owner_request_export($1)", [tenantId]);

/** Tables holding a tenant's records, exported in full. */
const EXPORT_TABLES = [
  "tenants", "branches", "memberships", "devices", "suppliers", "customers", "offers", "lots", "stock_movements", "operations",
  "operation_conflicts", "sales", "sale_returns", "goods_receipts", "purchase_orders", "supplier_ledger", "customer_ledger",
  "stock_counts", "complaints", "complaint_events", "lot_status_log", "qr_verifications", "shift_closes", "stock_exceptions",
  "subscriptions", "notification_log",
] as const;

export interface TenantExport { exportId: string; tenantId: string; rowCounts: Record<string, number>; data: Record<string, unknown[]> }

/**
 * Export job (trusted server context): gathers every record of the tenant as
 * JSON and marks the request ready. The caller stores `data` (encrypted at rest)
 * and records where; a failure is recorded on the request and re-thrown.
 */
export async function buildTenantExport(db: Database, exportId: string, store: (e: TenantExport) => Promise<string>): Promise<TenantExport> {
  const req = (await db.query<{ tenant_id: string; status: string }>("select tenant_id, status from public.tenant_exports where id = $1", [exportId])).rows[0];
  if (!req) throw new Error("export request not found");
  if (req.status === "ready") throw new Error("export already built");
  try {
    const data: Record<string, unknown[]> = {};
    for (const t of EXPORT_TABLES) {
      const col = t === "tenants" ? "id" : "tenant_id";
      data[t] = (await db.query(`select to_jsonb(x) as row from public.${t} x where x.${col} = $1`, [req.tenant_id])).rows.map((r) => (r as { row: unknown }).row);
    }
    const rowCounts = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length]));
    const result: TenantExport = { exportId, tenantId: req.tenant_id, rowCounts, data };
    const path = await store(result);
    await db.query("update public.tenant_exports set status = 'ready', file_path = $2, row_counts = $3::jsonb, completed_at = now() where id = $1",
      [exportId, path, JSON.stringify(rowCounts)]);
    return result;
  } catch (err) {
    await db.query("update public.tenant_exports set status = 'failed', detail = left($2, 500), completed_at = now() where id = $1",
      [exportId, err instanceof Error ? err.message : String(err)]);
    throw err;
  }
}
