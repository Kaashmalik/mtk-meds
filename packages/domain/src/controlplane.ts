/**
 * Control plane rules (Master §6, D-19). Pure functions; the database mirrors
 * the lifecycle transitions in app.tenant_transition_allowed().
 */

// ---------------------------------------------------------------------------
// Tenant lifecycle (separate from subscription state, which is about payment)
// ---------------------------------------------------------------------------

export type TenantLifecycle = "onboarding" | "pilot" | "live" | "suspended" | "offboarding" | "archived";
export type AdminRole =
  | "super_admin" | "verification" | "support" | "billing" | "catalogue_steward" | "safety_officer" | "auditor";

/** Allowed moves and who may make them. Archiving is only ever done by an approved two-person request. */
export const LIFECYCLE_TRANSITIONS: Readonly<Record<TenantLifecycle, Partial<Record<TenantLifecycle, readonly AdminRole[]>>>> = {
  onboarding: { pilot: ["verification", "super_admin"], live: ["verification", "super_admin"], offboarding: ["super_admin"] },
  pilot: { live: ["verification", "super_admin"], suspended: ["super_admin"], offboarding: ["super_admin"] },
  live: { suspended: ["super_admin"], offboarding: ["super_admin"] },
  suspended: { live: ["super_admin"], offboarding: ["super_admin"] },
  offboarding: { live: ["super_admin"] },
  archived: {},
};

export function canMoveTenant(from: TenantLifecycle, to: TenantLifecycle, roles: readonly AdminRole[]): boolean {
  const allowed = LIFECYCLE_TRANSITIONS[from][to];
  return !!allowed && allowed.some((r) => roles.includes(r));
}

/** Combined view shown to admins: the lifecycle wins when it stops the tenant. */
export function tenantDisplayState(lifecycle: TenantLifecycle, subscriptionState: string): string {
  if (lifecycle === "suspended" || lifecycle === "offboarding" || lifecycle === "archived") return lifecycle;
  return subscriptionState;
}

// ---------------------------------------------------------------------------
// Feature flags: global, plan, tenant and branch, with staged rollout and kill switch
// ---------------------------------------------------------------------------

export interface FeatureFlag {
  key: string;
  /** Default for everyone not covered by an override or the rollout. */
  enabled: boolean;
  /** Kill switch: when on, the feature is off everywhere, overrides included. */
  killed: boolean;
  /** 0–100: share of tenants (stable per tenant) that get the feature. */
  rolloutPercent: number;
}

export interface FlagOverride { flagKey: string; scope: "plan" | "tenant" | "branch"; scopeId: string; enabled: boolean }
export interface FlagContext { tenantId: string; branchId?: string | undefined; planId?: string | undefined }

/** FNV-1a 32-bit: stable bucket 0–99 so a tenant stays in or out as the rollout grows. */
export function rolloutBucket(flagKey: string, tenantId: string): number {
  let h = 0x811c9dc5;
  for (const ch of `${flagKey}:${tenantId}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 100;
}

/** Precedence: kill switch → branch → tenant → plan override → staged rollout → default. */
export function evaluateFlag(flag: FeatureFlag, overrides: readonly FlagOverride[], ctx: FlagContext): boolean {
  if (flag.killed) return false;
  const mine = overrides.filter((o) => o.flagKey === flag.key);
  const find = (scope: FlagOverride["scope"], id: string | undefined) => (id ? mine.find((o) => o.scope === scope && o.scopeId === id) : undefined);
  const o = find("branch", ctx.branchId) ?? find("tenant", ctx.tenantId) ?? find("plan", ctx.planId);
  if (o) return o.enabled;
  if (flag.rolloutPercent > 0 && rolloutBucket(flag.key, ctx.tenantId) < flag.rolloutPercent) return true;
  return flag.enabled;
}

export function evaluateFlags(flags: readonly FeatureFlag[], overrides: readonly FlagOverride[], ctx: FlagContext): Record<string, boolean> {
  return Object.fromEntries(flags.map((f) => [f.key, evaluateFlag(f, overrides, ctx)]));
}

// ---------------------------------------------------------------------------
// Support elevation: tenant-approved, time-limited, bannered, logged
// ---------------------------------------------------------------------------

export const MAX_ELEVATION_MINUTES = 240;

export interface Elevation {
  approvedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  breakGlass: boolean;
}

export function elevationActive(e: Elevation, nowIso: string): boolean {
  return e.approvedAt !== null && e.revokedAt === null && e.expiresAt !== null && nowIso < e.expiresAt;
}
