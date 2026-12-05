import { readFileSync, existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALL_PACKS, CATEGORIES, listingOf, listings, offerPrice, rs } from "../lib/catalogue";
import { CREDITS, credit } from "../lib/credits";
import { PLANS } from "../lib/site";

const RULE = { medicineDiscountBp: 1400 };
const root = new URL("../", import.meta.url);

describe("storefront listing rules", () => {
  it("never lists controlled medicines, even though they are in the data", () => {
    expect(ALL_PACKS.some((p) => p.schedule === "schedule-controlled")).toBe(true);
    const ids = new Set(listings(RULE).map((l) => l.id));
    for (const p of ALL_PACKS.filter((x) => x.schedule === "schedule-controlled")) expect(ids.has(p.id)).toBe(false);
  });

  it("discounts medicines by exactly 14% in integer paisa, and leaves devices at MRP", () => {
    expect(offerPrice({ mrpPaisa: 30_000, form: "tablet" }, RULE)).toBe(25_800);
    expect(offerPrice({ mrpPaisa: 26_500, form: "syrup" }, RULE)).toBe(22_790);
    expect(offerPrice({ mrpPaisa: 650_000, form: "device" }, RULE)).toBe(650_000);
    for (const l of listings(RULE)) expect(Number.isInteger(l.pricePaisa)).toBe(true);
  });

  it("marks prescription medicines and never shows them as add-to-cart items", () => {
    const amox = listings(RULE).find((l) => l.id === "amoxiclav-625")!;
    expect(amox.rx).toBe(true);
    expect(listings(RULE).find((l) => l.id === "paracil-500")!.rx).toBe(false);
  });

  it("treats stock older than 24 hours, or never checked, as unknown, never as in stock", () => {
    const base = ALL_PACKS.find((p) => p.id === "paracil-500")!;
    for (const stockCheckedMins of [25 * 60, null]) {
      const l = listingOf({ ...base, stockCheckedMins }, RULE);
      expect(l.available).toBe(false);
      expect(l.stockLabel).toBe("Ask the shop about stock");
    }
    expect(listingOf({ ...base, stockCheckedMins: 23 * 60 }, RULE).available).toBe(true);
    expect(listingOf({ ...base, inStock: false }, RULE).stockLabel).toBe("Out of stock");
  });

  it("formats rupees without trailing .00", () => {
    expect(rs(25_800)).toBe("Rs 258");
    expect(rs(22_790)).toBe("Rs 227.90");
    expect(rs(145_000)).toBe("Rs 1,450");
  });
});

describe("photos", () => {
  it("every photo used has a licence record and a file, and every file has a record", () => {
    const used = new Set([...ALL_PACKS.map((p) => p.image), ...CATEGORIES.map((c) => c.image)]);
    for (const name of used) expect(() => credit(name)).not.toThrow();
    const files = readdirSync(new URL("public/images/photos/", root)).filter((f) => f.endsWith(".jpg"));
    for (const f of files) expect(Object.values(CREDITS).some((c) => c.file === f)).toBe(true);
    for (const c of Object.values(CREDITS)) expect(existsSync(new URL(`public/images/photos/${c.file}`, root))).toBe(true);
  });

  it("only uses licences that allow commercial use", () => {
    for (const c of Object.values(CREDITS)) expect(c.license).toMatch(/^(cc0|pdm|by|by-sa) /);
  });
});

describe("pricing page matches the billing system", () => {
  it("uses the plan prices and limits seeded in the database", () => {
    const sql = readFileSync(new URL("../../supabase/migrations/20261204000400_subscriptions_admin.sql", root), "utf8");
    for (const p of PLANS) {
      const row = new RegExp(`\\('${p.id}', 1, '${p.name}', (\\d+), 'monthly', '([^']+)'`).exec(sql);
      expect(row, `plan ${p.id} seeded`).not.toBeNull();
      expect(Number(row![1])).toBe(p.pricePaisa);
      const limits = JSON.parse(row![2]!) as { branches: number; registers: number; users: number };
      expect(limits).toEqual({ branches: p.limits.branches, registers: p.limits.tills, users: p.limits.staff });
    }
  });
});
