import { describe, expect, it } from "vitest";
import { addToCart, canMoveOrder, marketSpeculationRules, orderIsOpen, prescriptionConsentText, stockFreshness } from "../src/index";

describe("marketplace rules", () => {
  it("keeps one pharmacy per cart and caps quantities", () => {
    let r = addToCart([], { packId: "p1", branchId: "b1", packs: 2 });
    r = addToCart(r.cart, { packId: "p1", branchId: "b1", packs: 30 > 20 ? 19 : 1 });
    expect(r.cart).toEqual([{ packId: "p1", branchId: "b1", packs: 20 }]);
    const other = addToCart(r.cart, { packId: "p9", branchId: "b2", packs: 1 });
    expect(other).toEqual({ cart: [{ packId: "p9", branchId: "b2", packs: 1 }], replaced: true });
    expect(() => addToCart([], { packId: "p", branchId: "b", packs: 0 })).toThrow();
  });
  it("only allows forward order moves", () => {
    expect(canMoveOrder("awaiting_quote", "quoted")).toBe(true);
    expect(canMoveOrder("awaiting_quote", "reserved")).toBe(false);
    expect(canMoveOrder("collected", "cancelled")).toBe(false);
    expect(orderIsOpen("ready")).toBe(true);
    expect(orderIsOpen("expired")).toBe(false);
  });
  it("states consent narrowly and labels stock freshness", () => {
    expect(prescriptionConsentText("Al-Shifa", "ORD-2026-000001")).toMatch(/Al-Shifa only, for order ORD-2026-000001 only/);
    const now = new Date("2026-12-04T12:00:00Z");
    expect(stockFreshness("2026-12-04T11:45:00Z", now)).toEqual({ label: "Stock checked 15 min ago", fresh: true });
    expect(stockFreshness("2026-12-03T10:00:00Z", now).fresh).toBe(false);
  });
  it("never prerenders state-changing pages", () => {
    expect(marketSpeculationRules()).toContain("/market/(orders|cart|account)*");
  });
});
