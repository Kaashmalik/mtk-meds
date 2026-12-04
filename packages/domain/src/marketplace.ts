/**
 * Marketplace rules (Phase 5, Master §7). Order, reservation, prescription and
 * payment each have their own state; none is inferred from another.
 */

export type OrderState = "awaiting_quote" | "quoted" | "reserved" | "ready" | "collected" | "cancelled" | "expired" | "rejected";
export type ReservationState = "held" | "released" | "consumed";
export type PrescriptionState = "private" | "shared" | "accepted" | "rejected" | "withdrawn";
export type MarketPaymentState = "pending" | "succeeded" | "failed" | "refunded" | "partially_refunded";

/** Mirrors the database functions; anything else is refused there too. */
export const ORDER_TRANSITIONS: Readonly<Record<OrderState, readonly OrderState[]>> = {
  awaiting_quote: ["quoted", "rejected", "cancelled"],
  quoted: ["reserved", "cancelled"],
  reserved: ["ready", "cancelled", "expired"],
  ready: ["collected", "cancelled", "expired"],
  collected: [], cancelled: [], expired: [], rejected: [],
};
export const canMoveOrder = (from: OrderState, to: OrderState) => ORDER_TRANSITIONS[from].includes(to);
export const orderIsOpen = (s: OrderState) => ORDER_TRANSITIONS[s].length > 0;

/** The exact words the customer agrees to before a pharmacy can see their prescription. */
export function prescriptionConsentText(pharmacy: string, orderNumber: string): string {
  return `I agree to share this prescription with ${pharmacy} only, for order ${orderNumber} only, so their pharmacist can check it. I can withdraw it until the order is collected.`;
}

/** "Stock last checked" wording; older than 24 h is never shown (search leaves it out). */
export function stockFreshness(checkedAt: string | null, now: Date): { label: string; fresh: boolean } {
  if (!checkedAt) return { label: "Stock not checked", fresh: false };
  const mins = Math.max(0, Math.round((now.getTime() - Date.parse(checkedAt)) / 60_000));
  const fresh = mins <= 24 * 60;
  if (mins < 2) return { label: "Stock checked just now", fresh };
  if (mins < 60) return { label: `Stock checked ${mins} min ago`, fresh };
  return { label: `Stock checked ${Math.floor(mins / 60)} h ago`, fresh };
}

/** One pharmacy per cart: adding from another pharmacy starts a new cart (the caller confirms first). */
export interface CartLine { packId: string; branchId: string; packs: number }
export function addToCart(cart: readonly CartLine[], line: CartLine): { cart: CartLine[]; replaced: boolean } {
  if (!Number.isInteger(line.packs) || line.packs < 1 || line.packs > 20) throw new Error("1 to 20 packs");
  if (cart.length > 0 && cart[0]!.branchId !== line.branchId) return { cart: [line], replaced: true };
  const existing = cart.find((c) => c.packId === line.packId);
  if (existing) return { cart: cart.map((c) => (c.packId === line.packId ? { ...c, packs: Math.min(20, c.packs + line.packs) } : c)), replaced: false };
  if (cart.length >= 20) throw new Error("an order has at most 20 items");
  return { cart: [...cart, line], replaced: false };
}

/**
 * Speculation Rules for marketplace pages: Chromium-only, so callers must feature-detect
 * (HTMLScriptElement.supports("speculationrules")) before inserting it. Never prerender
 * pages that change state (cart, order, sign-in).
 */
export function marketSpeculationRules(): string {
  return JSON.stringify({
    prerender: [{ where: { and: [{ href_matches: "/market/*" }, { not: { href_matches: "/market/(orders|cart|account)*" } }] }, eagerness: "moderate" }],
  });
}
