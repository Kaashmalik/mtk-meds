import { describe, expect, it } from "vitest";
import { RateLimiter, replenishmentSuggestions, targetStock } from "../src/index";

describe("replenishment", () => {
  it("targets 14 days of average demand by default", () => {
    expect(targetStock(280)).toBe(140);
    expect(targetStock(0)).toBe(0);
  });
  it("moves a sister branch's surplus before buying, without starving the donor", () => {
    const s = replenishmentSuggestions([
      { branchId: "A", packId: "p", brand: "Paracil", strength: "500 mg", onHand: 20, sold28d: 280 },   // target 140 → needs 120
      { branchId: "B", packId: "p", brand: "Paracil", strength: "500 mg", onHand: 200, sold28d: 56 },   // target 28 → spare 172
      { branchId: "C", packId: "q", brand: "Ibufen", strength: "400 mg", onHand: 0, sold28d: 28 },      // target 14, no donor
      { branchId: "D", packId: "r", brand: "Slow", strength: "1 mg", onHand: 0, sold28d: 0 },           // never sold → nothing
    ]);
    expect(s).toEqual([
      { branchId: "A", packId: "p", brand: "Paracil", strength: "500 mg", need: 120, fromBranchId: "B", transferQty: 120, buyQty: 0 },
      { branchId: "C", packId: "q", brand: "Ibufen", strength: "400 mg", need: 14, fromBranchId: null, transferQty: 0, buyQty: 14 },
    ]);
  });
});

describe("sign-in rate limiting", () => {
  it("allows the limit per window, then refuses until the window passes", () => {
    let t = 0;
    const rl = new RateLimiter(3, 60_000, () => t);
    expect([rl.attempt("ip|a"), rl.attempt("ip|a"), rl.attempt("ip|a"), rl.attempt("ip|a")]).toEqual([true, true, true, false]);
    expect(rl.attempt("ip|b")).toBe(true);
    expect(rl.retryAfterSeconds("ip|a")).toBe(60);
    t = 60_000;
    expect(rl.attempt("ip|a")).toBe(true);
  });
});
