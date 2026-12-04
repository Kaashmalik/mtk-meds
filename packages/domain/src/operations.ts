import type { Paisa } from "./money";

/**
 * Blind counts (Master §1 workflow 3): staff never see the expected quantity.
 * A difference is a proposed movement, not an overwrite; material differences
 * need a recount and an approver other than the counter.
 */
export interface CountResult {
  lotId: string;
  expected: number;
  counted: number;
  difference: number;
  needsRecount: boolean;
  needsApproval: boolean;
}

export function evaluateCount(lotId: string, expected: number, counted: number, materialUnits = 10): CountResult {
  if (!Number.isSafeInteger(counted) || counted < 0) throw new Error("counted quantity must be a whole number ≥ 0");
  const difference = counted - expected;
  const material = Math.abs(difference) >= materialUnits;
  return { lotId, expected, counted, difference, needsRecount: material, needsApproval: difference !== 0 };
}

export function canApproveCount(countedBy: string, approver: string): boolean {
  return countedBy !== approver;
}

// ---------------------------------------------------------------------------
// Complaints (Catalog §3)
// ---------------------------------------------------------------------------

export const COMPLAINT_TAGS = [
  "software_support",
  "delivery_order_refund",
  "wrong_medicine_strength",
  "expired_counterfeit_quality",
  "side_effect",
  "overcharge",
  "fraud_licence",
  "privacy_security_staff",
] as const;
export type ComplaintTag = (typeof COMPLAINT_TAGS)[number];

export type CaseState =
  | "received"
  | "triaged"
  | "investigating"
  | "awaiting_information"
  | "decision"
  | "remedy_in_progress"
  | "resolved"
  | "closed";

const NEXT: Record<CaseState, CaseState[]> = {
  received: ["triaged"],
  triaged: ["investigating", "awaiting_information", "decision"],
  investigating: ["awaiting_information", "decision"],
  awaiting_information: ["investigating", "decision"],
  decision: ["remedy_in_progress", "resolved"],
  remedy_in_progress: ["resolved"],
  resolved: ["closed", "investigating"],
  closed: ["investigating"], // reopen on new evidence
};

export function canTransition(from: CaseState, to: CaseState): boolean {
  return NEXT[from].includes(to);
}

export type Severity = "critical" | "high" | "routine_commerce" | "routine_support";

/** Proposed, non-statutory triage targets in staffed minutes (Catalog §3). */
export const TRIAGE_TARGET_MINUTES: Record<Severity, number> = {
  critical: 15,
  high: 60,
  routine_commerce: 8 * 60,
  routine_support: 16 * 60,
};

export function severityFor(tags: readonly ComplaintTag[], possibleHarm: boolean): Severity {
  if (possibleHarm || tags.includes("side_effect")) return "critical";
  if (tags.some((t) => t === "wrong_medicine_strength" || t === "expired_counterfeit_quality" || t === "fraud_licence" || t === "privacy_security_staff")) return "high";
  if (tags.some((t) => t === "overcharge" || t === "delivery_order_refund")) return "routine_commerce";
  return "routine_support";
}

// ---------------------------------------------------------------------------
// Customer credit (khata)
// ---------------------------------------------------------------------------

export interface LedgerEntry {
  kind: "credit_sale" | "payment" | "adjustment";
  amount: Paisa;
  at: string;
}

/** Positive balance = customer owes the pharmacy. */
export function khataBalance(entries: readonly LedgerEntry[]): Paisa {
  return entries.reduce((b, e) => (e.kind === "payment" ? b - e.amount : b + e.amount), 0);
}

/** Oldest unpaid credit sale age in days (FIFO settlement), for reminders and aging. */
export function oldestUnpaidDays(entries: readonly LedgerEntry[], today: string): number | null {
  let paid = entries.filter((e) => e.kind === "payment").reduce((a, e) => a + e.amount, 0);
  const sales = entries.filter((e) => e.kind !== "payment").sort((a, b) => a.at.localeCompare(b.at));
  for (const s of sales) {
    if (paid >= s.amount) { paid -= s.amount; continue; }
    return Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(s.at.slice(0, 10) + "T00:00:00Z")) / 86_400_000);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Safety-data freshness (Catalog §2; O-10)
// ---------------------------------------------------------------------------

/** Proposed default until O-10 is decided: stop new sales after 24 h without safety data. */
export const DEFAULT_SAFETY_WINDOW_HOURS = 24;

export function safetyDataStale(lastSafetySyncIso: string | null, now: Date, windowHours = DEFAULT_SAFETY_WINDOW_HOURS): boolean {
  if (!lastSafetySyncIso) return true;
  return now.getTime() - Date.parse(lastSafetySyncIso) > windowHours * 3_600_000;
}

/** English and draft Urdu labels (Urdu needs native-speaker and pharmacist sign-off). */
export const COMPLAINT_TAG_LABELS: Readonly<Record<ComplaintTag, readonly [string, string]>> = {
  software_support: ["Software / support", "سافٹ ویئر / مدد"],
  delivery_order_refund: ["Order / refund", "آرڈر / رقم کی واپسی"],
  wrong_medicine_strength: ["Wrong medicine or strength", "غلط دوا یا طاقت"],
  expired_counterfeit_quality: ["Expired, fake or poor quality", "میعاد ختم، جعلی یا ناقص معیار"],
  side_effect: ["Possible side effect", "ممکنہ مضر اثر"],
  overcharge: ["Overcharged", "زیادہ قیمت وصول کی گئی"],
  fraud_licence: ["Fraud or licence concern", "دھوکہ دہی یا لائسنس"],
  privacy_security_staff: ["Privacy, security or staff", "رازداری، سیکیورٹی یا عملہ"],
};
