import { canonicalJson, fromBase64Url, toBase64Url } from "./canonical";
import { addDays } from "./fefo";
import { evaluateState, policyOf, type Subscription, type SubscriptionState } from "./subscription";

/**
 * Signed entitlement token held by each enrolled till (D-20).
 * It lets an OFFLINE till stop new sales on schedule (end date + grace)
 * without a connection. Signed by the server with ECDSA P-256; tills hold only
 * the public key. It never blocks finishing a sale or syncing existing bills.
 */

export interface EntitlementPayload {
  v: 1;
  tenantId: string;
  deviceId: string;
  state: SubscriptionState;
  /** Last Pakistan date on which NEW sales are allowed offline. */
  sellUntil: string;
  licenceValid: boolean;
  issuedOn: string;
}

/**
 * `licenceValidUntil`, when known, also caps `sellUntil`: an offline till must
 * stop on the day the drug-sale licence lapses even if the subscription is paid.
 */
export function buildEntitlement(
  sub: Subscription, deviceId: string, today: string, licenceValid: boolean, licenceValidUntil?: string | null,
): EntitlementPayload {
  const state = evaluateState(sub, today);
  const selling = state === "trial" || state === "active" || state === "expiring" || state === "grace";
  let sellUntil = selling ? addDays(sub.periodEnd, policyOf(sub).graceDays) : addDays(today, -1);
  if (licenceValidUntil && licenceValidUntil < sellUntil) sellUntil = licenceValidUntil;
  return {
    v: 1,
    tenantId: sub.tenantId,
    deviceId,
    state,
    sellUntil,
    licenceValid,
    issuedOn: today,
  };
}

const ALG = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;

export async function generateSigningKeys(): Promise<CryptoKeyPair> {
  return globalThis.crypto.subtle.generateKey(ALG, true, ["sign", "verify"]);
}

export async function signEntitlement(payload: EntitlementPayload, privateKey: CryptoKey): Promise<string> {
  const body = new TextEncoder().encode(canonicalJson(payload));
  const sig = new Uint8Array(await globalThis.crypto.subtle.sign(SIGN, privateKey, body));
  return `${toBase64Url(body)}.${toBase64Url(sig)}`;
}

export async function verifyEntitlement(token: string, publicKey: CryptoKey): Promise<EntitlementPayload | null> {
  const [bodyPart, sigPart, extra] = token.split(".");
  if (!bodyPart || !sigPart || extra !== undefined) return null;
  try {
    const body = fromBase64Url(bodyPart);
    const ok = await globalThis.crypto.subtle.verify(SIGN, publicKey, fromBase64Url(sigPart), body);
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(body)) as EntitlementPayload;
    return payload.v === 1 ? payload : null;
  } catch {
    return null;
  }
}

/** Offline decision on the till. Missing/invalid token => no new sales (fail closed). */
export function offlineMayStartSale(payload: EntitlementPayload | null, deviceId: string, today: string): boolean {
  if (!payload || payload.deviceId !== deviceId) return false;
  return payload.licenceValid && today <= payload.sellUntil;
}
