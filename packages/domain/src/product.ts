import { formatPKR } from "./money";
import type { SearchItem } from "./search";

// ---------------------------------------------------------------------------
// Alternatives panel: same molecule(s), strength and form; the pharmacist decides
// ---------------------------------------------------------------------------

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const molecules = (i: SearchItem) => [...new Set(i.ingredients.map(norm))].sort().join("+");

/**
 * Packs that are therapeutically the same product line (identical ingredients,
 * strength and form) but a different brand or pack. Never suggests a different
 * strength or form. Cashiers may see the list; only a pharmacist may switch.
 */
export function alternativesFor<T extends SearchItem & { lots?: { available: number; status: string; expiry: string }[] }>(
  item: T, catalog: readonly T[], today: string,
): T[] {
  const key = molecules(item);
  return catalog
    .filter((c) => c.id !== item.id && molecules(c) === key && norm(c.strength) === norm(item.strength) && norm(c.form) === norm(item.form))
    .filter((c) => !c.lots || c.lots.some((l) => l.status === "eligible" && l.expiry >= today && l.available > 0));
}

export const ALTERNATIVE_DECIDERS = ["pharmacist", "owner"] as const;
export function canSwitchToAlternative(role: string): boolean {
  return (ALTERNATIVE_DECIDERS as readonly string[]).includes(role);
}

/** Alias text as stored: lowercase Latin letters, digits and single spaces, 2–40 characters. */
export function normaliseAlias(text: string): string | null {
  const a = text.trim().toLowerCase().replace(/\s+/g, " ");
  return /^[a-z0-9 ]{2,40}$/.test(a) ? a : null;
}

// ---------------------------------------------------------------------------
// Khata reminders: amount and pharmacy only — never medicine names (privacy)
// ---------------------------------------------------------------------------

export interface KhataReminderInput { customerName: string; pharmacy: string; balancePaisa: number }

/** Roman Urdu for SMS (works on every handset) and English. Built from fixed text: no item data can leak in. */
export function khataReminderText(r: KhataReminderInput): { romanUrdu: string; english: string } {
  const amount = formatPKR(r.balancePaisa);
  return {
    romanUrdu: `Assalam-o-Alaikum ${r.customerName}, ${r.pharmacy} ke khata mein aap ka baqaya ${amount} hai. Shukriya.`,
    english: `Dear ${r.customerName}, your account balance at ${r.pharmacy} is ${amount}. Thank you.`,
  };
}

export const KHATA_REMINDER_INTERVAL_DAYS = 7;

export function khataReminderDue(balancePaisa: number, lastReminderAt: string | null, now: Date): boolean {
  if (balancePaisa <= 0) return false;
  if (!lastReminderAt) return true;
  return now.getTime() - Date.parse(lastReminderAt) >= KHATA_REMINDER_INTERVAL_DAYS * 86_400_000;
}

// ---------------------------------------------------------------------------
// Payment provider webhooks: HMAC-SHA256 over "timestamp.body", replay window
// ---------------------------------------------------------------------------

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export async function signWebhook(secret: string, timestamp: string, body: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await globalThis.crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`)));
}

/**
 * True only for a correct signature made within `toleranceSeconds` of now
 * (stops replays of old captured requests). Comparison is constant-time.
 */
export async function verifyWebhook(
  secret: string, timestamp: string, body: string, signature: string, now: Date, toleranceSeconds = 300,
): Promise<boolean> {
  const ts = Number(timestamp);
  if (!secret || !Number.isSafeInteger(ts) || Math.abs(now.getTime() / 1000 - ts) > toleranceSeconds) return false;
  const want = await signWebhook(secret, timestamp, body);
  const got = signature.trim().toLowerCase();
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}
