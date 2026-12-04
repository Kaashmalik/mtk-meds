import {
  addDays, buildEntitlement, generateSigningKeys, notificationsDue, pakistanDate, signEntitlement,
  type EntitlementPayload, type ManualState, type NotificationDue, type Subscription,
} from "@mtk/domain";
import { recordError, trackedJob } from "./alerting";
import { AuthError } from "./auth";
import { asUser, type Database } from "./db";

// ---------------------------------------------------------------------------
// Signing keys for till entitlement tokens (ECDSA P-256). The private key stays
// on the server; tills hold only the public key.
// ---------------------------------------------------------------------------

export interface EntitlementKeys { privateKey: CryptoKey; publicJwk: JsonWebKey }

const EC = { name: "ECDSA", namedCurve: "P-256" } as const;

export async function importEntitlementKeys(privateJwk: JsonWebKey): Promise<EntitlementKeys> {
  if (privateJwk.kty !== "EC" || privateJwk.crv !== "P-256" || !privateJwk.d || !privateJwk.x || !privateJwk.y) {
    throw new Error("entitlement signing key must be a P-256 private key in JWK form");
  }
  const privateKey = await globalThis.crypto.subtle.importKey("jwk", privateJwk, EC, false, ["sign"]);
  return { privateKey, publicJwk: { kty: "EC", crv: "P-256", x: privateJwk.x, y: privateJwk.y } };
}

/** New key pair; returns the private JWK so the caller can store it. */
export async function generateEntitlementKeys(): Promise<{ keys: EntitlementKeys; privateJwk: JsonWebKey }> {
  const pair = await generateSigningKeys();
  const privateJwk = await globalThis.crypto.subtle.exportKey("jwk", pair.privateKey);
  return { keys: await importEntitlementKeys(privateJwk), privateJwk };
}

// ---------------------------------------------------------------------------
// Issuing a till's entitlement
// ---------------------------------------------------------------------------

interface PolicyColumns { expiringWindowDays: number | null; graceDays: number | null; restrictedToCancelDays: number | null }
interface TillSubscriptionRow extends PolicyColumns {
  tenantId: string;
  subscriptionId: string | null;
  planId: string | null;
  periodEnd: string | null;
  isTrial: boolean | null;
  manualState: ManualState | null;
  licenceValidUntil: string | null;
}

const policy = (r: PolicyColumns) => ({
  ...(r.expiringWindowDays !== null ? { expiringWindowDays: r.expiringWindowDays } : {}),
  ...(r.graceDays !== null ? { graceDays: r.graceDays } : {}),
  ...(r.restrictedToCancelDays !== null ? { restrictedToCancelDays: r.restrictedToCancelDays } : {}),
});

export interface TillEntitlement { token: string; payload: EntitlementPayload }

/**
 * Signed statement of whether this till may start new sales, and until which
 * Pakistan date it may keep doing so offline. Any active member on an enrolled
 * till may fetch it. No subscription or no licence date means no new sales
 * (fail closed); bills already made still sync regardless (D-20).
 */
export async function issueTillEntitlement(
  db: Database, userId: string, deviceId: string, keys: EntitlementKeys, today: string = pakistanDate(new Date()),
): Promise<TillEntitlement> {
  const row = await asUser(db, userId, async (tx) =>
    (await tx.query<{ s: TillSubscriptionRow | null }>("select public.till_subscription($1) as s", [deviceId])).rows[0]?.s ?? null);
  if (!row) throw new AuthError("you cannot use this till: it is not enrolled, was revoked, or belongs to a pharmacy you are not part of", 403);
  const licenceValid = row.licenceValidUntil !== null && today <= row.licenceValidUntil;
  const payload: EntitlementPayload = row.subscriptionId && row.periodEnd && row.planId
    ? buildEntitlement({
        id: row.subscriptionId, tenantId: row.tenantId, planId: row.planId, periodEnd: row.periodEnd,
        isTrial: row.isTrial ?? false, manualState: row.manualState ?? undefined, policy: policy(row),
      }, deviceId, today, licenceValid, row.licenceValidUntil)
    : { v: 1, tenantId: row.tenantId, deviceId, state: "cancelled", sellUntil: addDays(today, -1), licenceValid, issuedOn: today };
  return { token: await signEntitlement(payload, keys.privateKey), payload };
}

// ---------------------------------------------------------------------------
// Daily subscription job (00:05 PKT, plus after a payment)
// ---------------------------------------------------------------------------

export interface SubscriptionNotice extends NotificationDue { tenantId: string; subscriptionId: string; periodEnd: string }

/** Delivers email/SMS/push. In-app delivery is the notification_log row itself. */
export type NoticeSender = (n: SubscriptionNotice) => Promise<void>;

export interface SubscriptionCycleResult { stateChanges: number; notices: SubscriptionNotice[]; failedDeliveries: number }

interface SubRow extends PolicyColumns {
  id: string; tenant_id: string; plan_id: string; period_end: string; is_trial: boolean; manual_state: ManualState | null;
}

/**
 * One pass: update every subscription's state (audited), then send each tenant
 * the latest notice that is due. Safe to run any number of times a day: the
 * notice is claimed in notification_log (unique key) BEFORE it is sent, so two
 * overlapping runs can never both send it. A failed external delivery is logged
 * as an ops error (alerting picks up spikes) and the in-app copy still stands.
 */
export async function runSubscriptionCycle(
  db: Database, send?: NoticeSender, today: string = pakistanDate(new Date()),
): Promise<SubscriptionCycleResult> {
  return trackedJob(db, "subscription_expiry", async () => {
    const stateChanges = Number((await db.query<{ n: number }>("select app.run_subscription_job($1::date) as n", [today])).rows[0]!.n);
    const subs = (await db.query<SubRow>(
      `select s.id, s.tenant_id, s.plan_id, s.period_end::text as period_end, s.is_trial, s.manual_state,
              p.expiring_window_days as "expiringWindowDays", p.grace_days as "graceDays",
              p.restricted_to_cancel_days as "restrictedToCancelDays"
         from public.subscriptions s join public.plans p on p.id = s.plan_id and p.version = s.plan_version`)).rows;

    const notices: SubscriptionNotice[] = [];
    let failedDeliveries = 0;
    for (const s of subs) {
      const sub: Subscription = {
        id: s.id, tenantId: s.tenant_id, planId: s.plan_id, periodEnd: s.period_end, isTrial: s.is_trial,
        manualState: s.manual_state ?? undefined, policy: policy(s),
      };
      // Dedup happens on insert below, so no sent-key lookup is needed here.
      for (const due of notificationsDue(sub, today, new Set())) {
        const claimed = (await db.query(
          `insert into public.notification_log (key, tenant_id, stage, template, channels)
           values ($1, $2, $3, $4, $5) on conflict (key) do nothing returning key`,
          [due.key, sub.tenantId, due.stage, due.template, due.channels])).rows.length === 1;
        if (!claimed) continue;
        const notice: SubscriptionNotice = { ...due, tenantId: sub.tenantId, subscriptionId: sub.id, periodEnd: sub.periodEnd };
        notices.push(notice);
        if (send && due.channels.some((c) => c !== "in_app")) {
          try { await send(notice); } catch (err) {
            failedDeliveries++;
            await recordError(db, "subscription_notice", `${due.key}: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
      }
    }
    return { stateChanges, notices, failedDeliveries };
  });
}
