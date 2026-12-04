import { addDays, daysBetween } from "./fefo";

/**
 * Subscription lifecycle (Master §6, D-20, D-21).
 * Expiry is automatic and evaluated on Pakistan dates. Auto-off ("restricted")
 * stops NEW sales only: in-progress sales, syncing bills already made, history,
 * export and safety alerts always keep working.
 */

export interface SubscriptionPolicy {
  expiringWindowDays: number;
  graceDays: number;
  restrictedToCancelDays: number;
  priceChangeNoticeDays: number;
}

/** D-21 defaults, confirmed by the owner on 4 December 2026. */
export const DEFAULT_POLICY: SubscriptionPolicy = Object.freeze({
  expiringWindowDays: 14,
  graceDays: 7,
  restrictedToCancelDays: 60,
  priceChangeNoticeDays: 30,
});

export type ManualState = "suspended" | "cancelled" | "archived";

export type SubscriptionState =
  | "trial"
  | "active"
  | "expiring"
  | "grace"
  | "restricted"
  | "suspended"
  | "cancelled"
  | "archived";

export interface Subscription {
  id: string;
  tenantId: string;
  planId: string;
  /** Last day covered (inclusive), ISO date in Pakistan time. */
  periodEnd: string;
  /** True while the tenant has never paid (trial period). */
  isTrial: boolean;
  /** Set only by an audited admin action; overrides automatic evaluation. */
  manualState?: ManualState | undefined;
  policy?: Partial<SubscriptionPolicy> | undefined;
}

export function policyOf(sub: Subscription): SubscriptionPolicy {
  return { ...DEFAULT_POLICY, ...sub.policy };
}

/** Today's date in Pakistan (UTC+5, no daylight saving). */
export function pakistanDate(now: Date): string {
  return new Date(now.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);
}

export function evaluateState(sub: Subscription, today: string): SubscriptionState {
  if (sub.manualState) return sub.manualState;
  const p = policyOf(sub);
  const daysLeft = daysBetween(today, sub.periodEnd);
  if (daysLeft >= 0) {
    if (sub.isTrial) return "trial";
    return daysLeft <= p.expiringWindowDays ? "expiring" : "active";
  }
  const daysPast = -daysLeft;
  if (daysPast <= p.graceDays) return "grace";
  if (daysPast <= p.graceDays + p.restrictedToCancelDays) return "restricted";
  return "cancelled";
}

export interface Entitlements {
  canStartNewSale: boolean;
  canFinishInProgressSale: boolean;
  /** Always true: bills already made must always reach the server. */
  canSyncExistingBills: boolean;
  canViewHistory: boolean;
  canExport: boolean;
  receivesSafetyAlerts: boolean;
  canPurchase: boolean;
  canAddUsersOrDevices: boolean;
  canChangePlanOrAddBranches: boolean;
  marketplaceVisible: boolean;
  canSignInOperational: boolean;
}

/**
 * What the tenant may do. `licenceValid` is the regulatory drug-sale licence:
 * paying never unblocks sales under an invalid licence (D-14).
 */
export function entitlements(state: SubscriptionState, licenceValid: boolean): Entitlements {
  const selling = state === "trial" || state === "active" || state === "expiring" || state === "grace";
  const operational = selling || state === "restricted" || state === "suspended";
  return {
    canStartNewSale: selling && licenceValid,
    canFinishInProgressSale: state !== "archived",
    canSyncExistingBills: true,
    canViewHistory: state !== "archived",
    canExport: state !== "archived",
    receivesSafetyAlerts: operational,
    canPurchase: selling,
    canAddUsersOrDevices: selling && state !== "grace",
    canChangePlanOrAddBranches: selling && state !== "grace",
    marketplaceVisible: selling && licenceValid,
    canSignInOperational: operational,
  };
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export type Channel = "in_app" | "email" | "sms" | "push";
export type Audience = "owner" | "billing_contact" | "staff";

export interface NotificationDue {
  /** Stage code, e.g. "T-7", "D0", "GRACE-3", "RESTRICTED", "R+30". */
  stage: string;
  /** Deduplication key: one notice per subscription period and stage. */
  key: string;
  date: string;
  audiences: Audience[];
  channels: Channel[];
  /** Template id; bilingual templates are edited by super admin. */
  template: string;
}

interface StageDef {
  stage: string;
  date: string;
  audiences: Audience[];
  channels: Channel[];
  template: string;
}

export function notificationSchedule(sub: Subscription): StageDef[] {
  const p = policyOf(sub);
  const end = sub.periodEnd;
  const all: Channel[] = ["in_app", "email", "sms", "push"];
  const payers: Audience[] = ["owner", "billing_contact"];
  const stages: StageDef[] = [14, 7, 3, 1].map((d) => ({
    stage: `T-${d}`,
    date: addDays(end, -d),
    audiences: payers,
    channels: all,
    template: "subscription.ending_soon",
  }));
  stages.push({ stage: "D0", date: addDays(end, 1), audiences: [...payers, "staff"], channels: all, template: "subscription.ended_grace_started" });
  for (let day = 2; day <= p.graceDays; day++) {
    const lastTwo = day > p.graceDays - 2;
    stages.push({
      stage: `GRACE-${day}`,
      date: addDays(end, day),
      audiences: ["owner", "staff"],
      channels: lastTwo ? ["in_app", "sms"] : ["in_app"],
      template: "subscription.grace_countdown",
    });
  }
  const restrictedOn = addDays(end, p.graceDays + 1);
  stages.push({ stage: "RESTRICTED", date: restrictedOn, audiences: [...payers, "staff"], channels: all, template: "subscription.restricted" });
  for (const d of [30, 55]) {
    if (d < p.restrictedToCancelDays) {
      stages.push({ stage: `R+${d}`, date: addDays(restrictedOn, d), audiences: ["owner"], channels: ["email", "sms"], template: "subscription.cancel_warning" });
    }
  }
  return stages.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * Notices to send today. Only the LATEST stage whose date has arrived is returned,
 * so a missed job run never sends a stale "7 days left" when 3 are left.
 * Already-sent keys are skipped; renewing (new periodEnd) starts a fresh series.
 */
export function notificationsDue(sub: Subscription, today: string, sentKeys: ReadonlySet<string>): NotificationDue[] {
  const state = evaluateState(sub, today);
  if (state === "suspended" || state === "archived" || state === "cancelled") return [];
  if (state === "active" && daysBetween(today, sub.periodEnd) > 14) return [];
  const arrived = notificationSchedule(sub).filter((s) => s.date <= today);
  const latest = arrived[arrived.length - 1];
  if (!latest) return [];
  const key = `${sub.id}:${sub.periodEnd}:${latest.stage}`;
  if (sentKeys.has(key)) return [];
  return [{ ...latest, key }];
}

export interface PaymentResult {
  subscription: Subscription;
  receipt: NotificationDue;
}

/**
 * Record a payment that extends coverage by `days`. Coverage continues from the
 * old end date if still running or in grace, otherwise from today, so a late
 * payer is not charged for the restricted period.
 */
export function applyPayment(sub: Subscription, today: string, days: number, paymentId: string): PaymentResult {
  if (!Number.isSafeInteger(days) || days <= 0) throw new Error("days must be a positive whole number");
  if (sub.manualState === "archived") throw new Error("archived subscriptions cannot be reactivated");
  if (sub.manualState === "suspended") throw new Error("suspended subscriptions need a super-admin reactivation first");
  const state = evaluateState(sub, today);
  const startAfter = state === "restricted" || state === "cancelled" ? addDays(today, -1) : sub.periodEnd;
  const next: Subscription = { ...sub, isTrial: false, manualState: undefined, periodEnd: addDays(startAfter, days) };
  return {
    subscription: next,
    receipt: {
      stage: "PAID",
      key: `${sub.id}:payment:${paymentId}`,
      date: today,
      audiences: ["owner", "billing_contact"],
      channels: ["in_app", "email", "sms"],
      template: "subscription.payment_received",
    },
  };
}
