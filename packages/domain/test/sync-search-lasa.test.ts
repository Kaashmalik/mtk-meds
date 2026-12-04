import { describe, expect, it } from "vitest";
import {
  applyOnce,
  buildLasaIndex,
  confusablePairsInResults,
  createOperation,
  displayName,
  editDistance,
  findSequenceGaps,
  phoneticKey,
  retryDelay,
  search,
  summarizeQueue,
  verifyPickScan,
  type IdempotencyRecord,
  type SearchItem,
} from "../src/index";

function memoryStore<R>() {
  const map = new Map<string, IdempotencyRecord<R>>();
  return { get: async (id: string) => map.get(id), put: async (r: IdempotencyRecord<R>) => void map.set(r.opId, r) };
}

const base = { tenantId: "t1", branchId: "b1", deviceId: "till-1", type: "sale.completed" as const };

describe("outbox exactly-once (Master §5 duplicate-retry gate)", () => {
  it("applies a sale once no matter how often it is resent", async () => {
    // Sequential retries here; concurrent delivery is enforced by the DB unique
    // constraint on op_id (see supabase/tests).
    const store = memoryStore<string>();
    const op = await createOperation({ ...base, deviceSeq: 1, payload: { total: 36_900 } });
    let postings = 0;
    const handler = async () => `sale-${++postings}`;
    const first = await applyOnce(store, op, handler);
    const retries = [];
    for (let i = 0; i < 5; i++) retries.push(await applyOnce(store, op, handler));
    expect(postings).toBe(1);
    expect(first).toEqual({ status: "applied", result: "sale-1" });
    expect(retries.every((r) => r.status === "duplicate")).toBe(true);
  });

  it("flags the same id with a changed payload as an integrity conflict", async () => {
    const store = memoryStore<string>();
    const op = await createOperation({ ...base, deviceSeq: 1, payload: { total: 100 } });
    await applyOnce(store, op, async () => "ok");
    const tampered = await createOperation({ ...base, opId: op.opId, deviceSeq: 1, payload: { total: 1 } });
    expect((await applyOnce(store, tampered, async () => "bad")).status).toBe("integrity-conflict");
  });

  it("rejects payloads that do not match their hash", async () => {
    const op = await createOperation({ ...base, deviceSeq: 2, payload: { total: 100 } });
    const res = await applyOnce(memoryStore(), { ...op, payload: { total: 999 } }, async () => "x");
    expect(res.status).toBe("integrity-conflict");
  });

  it("hash ignores key order", async () => {
    const a = await createOperation({ ...base, deviceSeq: 3, payload: { a: 1, b: 2 } });
    const b = await createOperation({ ...base, deviceSeq: 3, payload: { b: 2, a: 1 } });
    expect(a.payloadHash).toBe(b.payloadHash);
  });

  it("finds missing sequence numbers and backs off with a cap", () => {
    expect(findSequenceGaps(3, [4, 6, 7, 9])).toEqual([5, 8]);
    expect(retryDelay(20, () => 0.999)).toBeLessThan(60_000);
    expect(retryDelay(0, () => 0.5)).toBe(500);
  });

  it("summarises the queue for the status bar", () => {
    expect(
      summarizeQueue([
        { createdAt: "2026-12-04T10:00:00Z", state: "pending" },
        { createdAt: "2026-12-04T09:00:00Z", state: "pending" },
        { createdAt: "2026-12-04T08:00:00Z", state: "acked" },
        { createdAt: "2026-12-04T07:00:00Z", state: "rejected" },
      ]),
    ).toEqual({ pendingCount: 2, oldestPendingAt: "2026-12-04T09:00:00Z", rejectedCount: 1 });
  });
});

const items: SearchItem[] = [
  { id: "1", brand: "Panadol", strength: "500 mg", form: "tablet", ingredients: ["paracetamol"], codes: ["0012345678905"], aliases: ["panadool"] },
  { id: "2", brand: "Panadol", strength: "1000 mg", form: "tablet", ingredients: ["paracetamol"], codes: ["0012345678912"], aliases: [] },
  { id: "3", brand: "Augmentin", strength: "625 mg", form: "tablet", ingredients: ["amoxicillin", "clavulanic acid"], codes: ["5000000000017"], aliases: [] },
  { id: "4", brand: "Brufen", strength: "400 mg", form: "tablet", ingredients: ["ibuprofen"], codes: ["5000000000024"], aliases: [] },
];

describe("search (gap analysis §2.6)", () => {
  it("auto-selects only a single exact code, keeping leading zeros", () => {
    expect(search(items, "0012345678905").autoSelect?.id).toBe("1");
    expect(search(items, "12345678905").autoSelect).toBeNull();
  });

  it("never auto-selects a name search, even an exact one", () => {
    const r = search(items, "panadol");
    expect(r.autoSelect).toBeNull();
    expect(r.hits.map((h) => h.item.id)).toEqual(["2", "1"]);
    expect(r.hits.every((h) => h.kind === "exact")).toBe(true);
  });

  it("filters by strength typed in the query", () => {
    expect(search(items, "panadol 500").hits.map((h) => h.item.id)).toEqual(["1"]);
  });

  it("matches Roman Urdu / phonetic spellings and typos", () => {
    expect(search(items, "agmantin").hits[0]?.item.id).toBe("3");
    expect(search(items, "brufin").hits[0]?.item.id).toBe("4");
    expect(search(items, "panadool").hits[0]?.kind).toBe("alias");
    expect(search(items, "ibu").hits[0]?.item.id).toBe("4");
    expect(phoneticKey("augmentin")).toBe(phoneticKey("agmantin"));
    expect(editDistance("brufen", "burfen")).toBe(1);
  });

  it("does not fuzzy-match very short queries", () => {
    expect(search(items, "zzz").hits).toEqual([]);
  });
});

describe("LASA (gap analysis §2.5)", () => {
  const index = buildLasaIndex([
    { name: "glipizide", display: "glipiZIDE", group: "g1" },
    { name: "glyburide", display: "glyBURIDE", group: "g1" },
  ]);

  it("renders curated names in Tall Man form", () => {
    expect(displayName("Glipizide", index)).toEqual({ text: "glipiZIDE", isLasa: true, group: "g1" });
    expect(displayName("Panadol", index).isLasa).toBe(false);
  });

  it("flags confusable pairs shown together", () => {
    expect([...confusablePairsInResults(["glipizide", "glyburide", "panadol"], index)].sort()).toEqual(["glipizide", "glyburide"]);
    expect(confusablePairsInResults(["glipizide"], index).size).toBe(0);
  });

  it("rejects a Tall Man form that spells a different name", () => {
    expect(() => buildLasaIndex([{ name: "glipizide", display: "glipiZIDES", group: "x" }])).toThrow();
  });

  it("blocks a mismatched pick scan", () => {
    expect(verifyPickScan(["0012345678905"], "0012345678905")).toBe("match");
    expect(verifyPickScan(["0012345678905"], "12345678905")).toBe("mismatch");
  });
});
