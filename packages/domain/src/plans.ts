/**
 * Plan catalogue changes (super admin + second approver). A change never edits a plan in place:
 * it creates the next version; existing subscribers keep theirs until they change plan.
 * The database runs the same checks when the approved request executes.
 */

export const PLAN_LIMIT_KEYS = ["branches", "registers", "users"] as const;
export const PLAN_ENTITLEMENT_KEYS = ["owner_mobile", "transfers"] as const;
export const PLAN_CYCLES = ["monthly", "quarterly", "yearly"] as const;

export interface PlanChanges {
  name?: string;
  pricePaisa?: number;
  cycle?: (typeof PLAN_CYCLES)[number];
  trialDays?: number;
  graceDays?: number;
  expiringWindowDays?: number;
  restrictedToCancelDays?: number;
  limits?: Partial<Record<(typeof PLAN_LIMIT_KEYS)[number], number>>;
  entitlements?: Partial<Record<(typeof PLAN_ENTITLEMENT_KEYS)[number], boolean>>;
}

const int = (v: unknown, min: number, max: number) => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;

/** Returns the problems with a requested change (empty when it is valid). */
export function planChangeProblems(c: unknown): string[] {
  if (!c || typeof c !== "object" || Array.isArray(c)) return ["changes must be an object"];
  const p: string[] = [];
  const o = c as Record<string, unknown>;
  const known = ["name", "pricePaisa", "cycle", "trialDays", "graceDays", "expiringWindowDays", "restrictedToCancelDays", "limits", "entitlements"];
  for (const k of Object.keys(o)) if (!known.includes(k)) p.push(`unknown field: ${k}`);
  if (Object.keys(o).length === 0) p.push("nothing to change");
  if ("name" in o && (typeof o.name !== "string" || o.name.trim().length < 2 || o.name.trim().length > 60)) p.push("name: 2 to 60 characters");
  if ("pricePaisa" in o && !int(o.pricePaisa, 0, 100_000_000_00)) p.push("price: a whole number of paisa, 0 or more");
  if ("cycle" in o && !PLAN_CYCLES.includes(o.cycle as never)) p.push(`cycle: one of ${PLAN_CYCLES.join(", ")}`);
  if ("trialDays" in o && !int(o.trialDays, 0, 90)) p.push("trial days: 0 to 90");
  if ("graceDays" in o && !int(o.graceDays, 0, 60)) p.push("grace days: 0 to 60");
  if ("expiringWindowDays" in o && !int(o.expiringWindowDays, 0, 60)) p.push("expiring window: 0 to 60 days");
  if ("restrictedToCancelDays" in o && !int(o.restrictedToCancelDays, 1, 365)) p.push("restricted-to-cancel: 1 to 365 days");
  for (const [field, keys, ok, what] of [
    ["limits", PLAN_LIMIT_KEYS, (v: unknown) => int(v, 1, 1000), "a whole number from 1 to 1000"],
    ["entitlements", PLAN_ENTITLEMENT_KEYS, (v: unknown) => typeof v === "boolean", "true or false"],
  ] as const) {
    if (!(field in o)) continue;
    const m = o[field];
    if (!m || typeof m !== "object" || Array.isArray(m) || Object.keys(m).length === 0) { p.push(`${field}: give at least one key`); continue; }
    for (const [k, v] of Object.entries(m)) {
      if (!(keys as readonly string[]).includes(k)) p.push(`${field}: unknown key ${k}`);
      else if (!ok(v)) p.push(`${field}.${k}: ${what}`);
    }
  }
  return p;
}
