import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { DEMO, openPglite, ownerDigest, seedDemo, seedDemoHistory, type Database } from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
let db: Database;

beforeAll(async () => {
  db = await openPglite(repoRoot);
  await seedDemo(db);
  await seedDemoHistory(db);
  await seedDemoHistory(db); // idempotent
}, 120_000);

describe("owner dashboard digest", () => {
  it("gives 30 zero-filled days, 12 months, a top-five list and stock levels", async () => {
    const d = await ownerDigest(db, DEMO.ownerId, DEMO.tenantId);
    expect(d.trend).toHaveLength(30);
    expect(d.monthly).toHaveLength(12);
    expect(d.trend.slice(0, 29).every((t) => t.sales > 0)).toBe(true);
    expect(d.previous30Paisa).toBeGreaterThan(0);
    expect(d.topMedicines.length).toBeGreaterThan(0);
    expect(d.topMedicines.length).toBeLessThanOrEqual(5);
    expect(d.topMedicines[0]!.daily).toHaveLength(30);
    expect(d.topMedicines.map((m) => m.name)).not.toContain("Calmazepam Demo"); // controlled: never in sample sales
    const sorted = [...d.topMedicines].sort((a, b) => b.totalPaisa - a.totalPaisa);
    expect(d.topMedicines).toEqual(sorted);
    expect(d.recent.length).toBeGreaterThan(0);
    expect(d.stock.inStock + d.stock.low + d.stock.out).toBe(8);
    const sum = d.trend.reduce((s, t) => s + t.totalPaisa, 0);
    const { rows } = await db.query<{ n: number }>("select count(*)::int as n from public.sales where tenant_id = $1", [DEMO.tenantId]);
    expect(rows[0]!.n).toBeGreaterThan(3000);
    expect(sum).toBeGreaterThan(0);
  }, 30_000); // PGlite checks RLS per row over a year of sample sales; slow when the suites run in parallel
});
