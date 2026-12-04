import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { signWebhook } from "@mtk/domain";
import {
  AuthError, DEMO, acceptMarketQuote, guestComplaint, addPrescription, asUser, cancelMarketOrder, handlePaymentWebhook, listMarketOrders, marketSearch,
  openPglite, placeMarketOrder, prescriptionFile, quoteMarketOrder, saveCustomerProfile, seedDemo, sharePrescription,
  sweepMarketReservations, updateMarketOrder, type Database,
} from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
const LAHORE = { lat: 31.5300, lng: 74.3500 };
const KARACHI = { lat: 24.8607, lng: 67.0011 };
const BUYER2 = "00000000-0000-4000-8000-0000000000d2";
let db: Database;
let paracil500: string;
let amoxiclav: string;

beforeAll(async () => {
  db = await openPglite(repoRoot);
  await seedDemo(db);
  await db.query("update public.devices set last_seen_at = now() where tenant_id = $1", [DEMO.tenantId]);
  await db.query("insert into auth.users (id) values ($1)", [BUYER2]);
  await saveCustomerProfile(db, BUYER2, "Second Buyer", "0301-7654321");
  const pack = async (brand: string, strength: string) => (await db.query<{ id: string }>(
    "select p.id from public.trade_packs p join public.medicine_identities i on i.id = p.identity_id where p.brand = $1 and i.strength = $2", [brand, strength])).rows[0]!.id;
  paracil500 = await pack("Paracil", "500 mg");
  amoxiclav = await pack("Amoxiclav Demo", "625 mg");
}, 60_000);

const denied = (p: Promise<unknown>) => expect(p).rejects.toBeInstanceOf(AuthError);
const orderState = async (id: string) => (await db.query<{ state: string }>("select state from public.market_orders where id = $1", [id])).rows[0]!.state;

describe("search: verified sellers, nearby, fresh stock only", () => {
  it("finds nearby stock with the licence badge and freshness, never controlled medicines", async () => {
    const hits = await marketSearch(db, "paracil", LAHORE.lat, LAHORE.lng);
    expect(hits.map((h) => h.strength).sort()).toEqual(["1000 mg", "500 mg"]);
    expect(hits[0]).toMatchObject({ pharmacy: "Demo Pharmacy", licenceNumber: "DEMO-LHR-0001" });
    expect(hits[0]!.distanceKm).toBeLessThan(2);
    expect(await marketSearch(db, "paracil", KARACHI.lat, KARACHI.lng)).toEqual([]);
    expect(await marketSearch(db, "calmazepam", LAHORE.lat, LAHORE.lng)).toEqual([]);
    expect(await marketSearch(db, "diazepam", LAHORE.lat, LAHORE.lng)).toEqual([]);
  });

  it("hides sellers that are not live, whose licence lapsed, or whose tills have not checked in for a day", async () => {
    await db.query("update public.devices set last_seen_at = now() - interval '25 hours' where tenant_id = $1", [DEMO.tenantId]);
    expect(await marketSearch(db, "paracil", LAHORE.lat, LAHORE.lng)).toEqual([]);
    await db.query("update public.devices set last_seen_at = now() where tenant_id = $1", [DEMO.tenantId]);
    await db.query("update public.tenants set lifecycle = 'suspended' where id = $1", [DEMO.tenantId]);
    expect(await marketSearch(db, "paracil", LAHORE.lat, LAHORE.lng)).toEqual([]);
    await db.query("update public.tenants set lifecycle = 'live', licence_valid_until = current_date - 1 where id = $1", [DEMO.tenantId]);
    expect(await marketSearch(db, "paracil", LAHORE.lat, LAHORE.lng)).toEqual([]);
    await db.query("update public.tenants set licence_valid_until = '2027-12-31' where id = $1", [DEMO.tenantId]);
    // Subscription auto-off hides listings too (restricted = 10 days past the paid period).
    const end = (await db.query<{ e: string }>("select period_end::text as e from public.subscriptions where tenant_id = $1", [DEMO.tenantId])).rows[0]!.e;
    await db.query("update public.subscriptions set period_end = current_date - 10 where tenant_id = $1", [DEMO.tenantId]);
    expect(await marketSearch(db, "paracil", LAHORE.lat, LAHORE.lng)).toEqual([]);
    await db.query("update public.subscriptions set period_end = $2 where tenant_id = $1", [DEMO.tenantId, end]);
    expect((await marketSearch(db, "paracil", LAHORE.lat, LAHORE.lng)).length).toBe(2);
  });
});

describe("atomic reservations with race-safe expiry", () => {
  it("two buyers can never hold the same stock; an expired hold frees it even before the sweeper", async () => {
    // Paracil 500: boxes of 100 tablets; 360 tablets with ≥ 30 days shelf life → 3 boxes.
    const a = await placeMarketOrder(db, DEMO.marketCustomerId, DEMO.branchId, [{ packId: paracil500, packs: 3 }]);
    expect(await orderState(a)).toBe("reserved");
    await expect(placeMarketOrder(db, BUYER2, DEMO.branchId, [{ packId: paracil500, packs: 1 }])).rejects.toThrow(/no longer in stock/);
    expect((await marketSearch(db, "paracil", LAHORE.lat, LAHORE.lng)).map((h) => h.strength)).toEqual(["1000 mg"]);

    await db.query("update public.market_reservations set expires_at = now() - interval '1 second' where order_id = $1", [a]);
    const b = await placeMarketOrder(db, BUYER2, DEMO.branchId, [{ packId: paracil500, packs: 1 }]);
    expect(await orderState(b)).toBe("reserved");
    expect(await sweepMarketReservations(db)).toBe(1);
    expect(await orderState(a)).toBe("expired");
    expect(await sweepMarketReservations(db)).toBe(0);
    await cancelMarketOrder(db, BUYER2, b, "changed my mind");
    const held = await db.query("select 1 from public.market_reservations where order_id = $1 and state = 'held'", [b]);
    expect(held.rows).toHaveLength(0);
  });

  it("customers see only their own orders; refuse controlled medicines and unknown customers", async () => {
    const mine = await listMarketOrders(db, BUYER2);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((o) => o.customerName === "Second Buyer" && o.pharmacy === "Demo Pharmacy")).toBe(true);
    expect((await listMarketOrders(db, DEMO.marketCustomerId)).some((o) => o.customerName === "Second Buyer")).toBe(false);
    const calm = (await db.query<{ id: string }>("select id from public.trade_packs where brand = 'Calmazepam Demo'")).rows[0]!.id;
    await expect(placeMarketOrder(db, BUYER2, DEMO.branchId, [{ packId: calm, packs: 1 }])).rejects.toThrow(/controlled/);
    await denied(placeMarketOrder(db, DEMO.cashierId, DEMO.branchId, [{ packId: paracil500, packs: 1 }]));
  });
});

describe("prescription orders: private, shared by consent, pharmacist quote, customer acceptance", () => {
  it("runs the full click-and-collect flow with separate order, Rx and reservation states", async () => {
    const id = await placeMarketOrder(db, DEMO.marketCustomerId, DEMO.branchId, [{ packId: amoxiclav, packs: 2 }]);
    expect(await orderState(id)).toBe("awaiting_quote");
    expect((await db.query("select 1 from public.market_reservations where order_id = $1", [id])).rows).toHaveLength(0);

    const rx = await addPrescription(db, DEMO.marketCustomerId, "rx/demo.jpg");
    expect(await prescriptionFile(db, DEMO.pharmacistId, rx)).toBeNull(); // private until shared
    await expect(quoteMarketOrder(db, DEMO.pharmacistId, id, true, "ok")).rejects.toThrow(/not shared/);
    await expect(sharePrescription(db, DEMO.marketCustomerId, rx, id, "ok")).rejects.toThrow(/consent/);
    await sharePrescription(db, DEMO.marketCustomerId, rx, id, "I agree to share this prescription with Demo Pharmacy only, for this order only.");
    await denied(sharePrescription(db, BUYER2, rx, id, "I agree to share this prescription with Demo Pharmacy only."));
    expect(await prescriptionFile(db, DEMO.pharmacistId, rx)).toBe("rx/demo.jpg");
    expect(await prescriptionFile(db, BUYER2, rx)).toBeNull();
    await denied(quoteMarketOrder(db, DEMO.cashierId, id, true, "ok"));

    const line = (await listMarketOrders(db, DEMO.pharmacistId, DEMO.tenantId)).find((o) => o.id === id)!.lines[0]!;
    await quoteMarketOrder(db, DEMO.pharmacistId, id, true, "Course is 5 days: 1 pack is enough", [{ lineId: line.id, packs: 1 }]);
    const quoted = (await listMarketOrders(db, DEMO.marketCustomerId)).find((o) => o.id === id)!;
    expect(quoted).toMatchObject({ state: "quoted", totalPaisa: 51_000, prescription: { state: "accepted" } });

    await acceptMarketQuote(db, DEMO.marketCustomerId, id);
    expect(await orderState(id)).toBe("reserved");
    await expect(updateMarketOrder(db, DEMO.cashierId, id, "collected")).rejects.toThrow(/cannot move/);
    await updateMarketOrder(db, DEMO.cashierId, id, "ready");
    const before = Number((await db.query<{ n: string }>("select count(*) as n from public.stock_movements where note like 'market order %'")).rows[0]!.n);
    await updateMarketOrder(db, DEMO.cashierId, id, "collected");
    const after = Number((await db.query<{ n: string }>("select count(*) as n from public.stock_movements where note like 'market order %'")).rows[0]!.n);
    expect(after).toBeGreaterThan(before);
    expect((await db.query("select 1 from public.market_reservations where order_id = $1 and state = 'consumed'", [id])).rows.length).toBeGreaterThan(0);
  });
});

describe("payments through the provider only; refunds reconciled", () => {
  const event = async (body: object) => {
    const now = new Date();
    const ts = String(Math.floor(now.getTime() / 1000));
    const raw = JSON.stringify(body);
    return handlePaymentWebhook(db, "demo-psp", "whsec_market", { timestamp: ts, signature: await signWebhook("whsec_market", ts, raw) }, raw, now);
  };

  it("online orders hand over only after the provider confirms; cancelled paid orders show the refund due until refunded", async () => {
    const id = await placeMarketOrder(db, BUYER2, DEMO.branchId, [{ packId: paracil500, packs: 1 }], "online");
    await updateMarketOrder(db, DEMO.pharmacistId, id, "ready");
    await expect(updateMarketOrder(db, DEMO.pharmacistId, id, "collected")).rejects.toThrow(/payment/);
    expect(await event({ id: "pay_1", kind: "market.payment.succeeded", reference: id, amountPaisa: 30_000, paymentRef: "pi_1" })).toBe("applied");
    await updateMarketOrder(db, DEMO.pharmacistId, id, "collected");

    const id2 = await placeMarketOrder(db, BUYER2, DEMO.branchId, [{ packId: paracil500, packs: 1 }], "online");
    await event({ id: "pay_2", kind: "market.payment.succeeded", reference: id2, amountPaisa: 30_000, paymentRef: "pi_2" });
    await cancelMarketOrder(db, DEMO.pharmacistId, id2, "out of stock after all");
    const due = async () => (await asUser(db, DEMO.ownerId, (tx) => tx.query<{ refund_due_paisa: string }>(
      "select refund_due_paisa from public.market_refund_reconciliation where order_id = $1", [id2]))).rows[0]!.refund_due_paisa;
    expect(Number(await due())).toBe(30_000);
    expect(await event({ id: "ref_1", kind: "market.refund.succeeded", reference: id2, amountPaisa: 30_000, paymentRef: "pi_2" })).toBe("applied");
    expect(await event({ id: "ref_1", kind: "market.refund.succeeded", reference: id2, amountPaisa: 30_000, paymentRef: "pi_2" })).toBe("duplicate");
    expect(Number(await due())).toBe(0);
    expect(await orderState(id2)).toBe("cancelled"); // payment events never change the order state
  });
});

describe("guest complaint intake (no account)", () => {
  it("lands in that pharmacy's queue with the normal severity rule; bad input is refused", async () => {
    const ref = await guestComplaint(db, { branchId: DEMO.branchId, tags: ["side_effect"], description: "Rash after the first tablet of this pack", possibleHarm: true, contact: "0300-0000001", language: "ur" });
    expect(ref).toMatch(/\S{6,}/);
    const seen = await asUser(db, DEMO.pharmacistId, (tx) => tx.query<{ severity: string; language: string }>(
      "select severity, language from public.complaints where case_ref = $1", [ref]));
    expect(seen.rows[0]).toEqual({ severity: "critical", language: "ur" });
    await expect(guestComplaint(db, { branchId: DEMO.branchId, tags: ["made_up"], description: "something happened here", possibleHarm: false, language: "en" })).rejects.toThrow(/choose/);
    await expect(guestComplaint(db, { branchId: DEMO.branchId, tags: ["overcharge"], description: "short", possibleHarm: false, language: "en" })).rejects.toThrow(/10 to 2000/);
    await expect(guestComplaint(db, { branchId: crypto.randomUUID(), tags: ["overcharge"], description: "charged twice for one box", possibleHarm: false, language: "en" })).rejects.toThrow(/not found/);
    const anonRead = await db.transaction(async (tx) => { await tx.query("set local role anon"); return (await tx.query("select 1 from public.complaints")).rows.length; }).catch(() => 0);
    expect(anonRead).toBe(0);
  });
});
