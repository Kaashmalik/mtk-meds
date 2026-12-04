import "fake-indexeddb/auto";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { pakistanDate, signWebhook, type Operation } from "@mtk/domain";
import { enrollDevice, openLocalDb, saveSaleLocally, syncAll } from "@mtk/sync";
import {
  AuthError, DEMO, addBranch, asUser, dispatchTransfer, dueKhataReminders, handlePaymentWebhook, ingestBatch, listBranches, listTransfers,
  loadBranchCatalog, onboardingStatus, openPglite, ownerDigest, pendingAliases, receiveTransfer, reviewAlias, seedDemo, sendKhataReminders,
  suggestAlias, type Database,
} from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
const TODAY = pakistanDate(new Date());
let db: Database;
let branch2: string;

beforeAll(async () => {
  db = await openPglite(repoRoot);
  await seedDemo(db);
}, 60_000);

const denied = (p: Promise<unknown>) => expect(p).rejects.toBeInstanceOf(AuthError);
const onHand = async (lotId: string) => Number((await db.query<{ q: string }>("select on_hand as q from public.lot_balances where lot_id = $1", [lotId])).rows[0]?.q ?? 0);

describe("branches and transfers (Phase 4 exit gate: balances reconcile)", () => {
  it("plan limits branches: Professional has 1, Chain allows 3", async () => {
    await expect(addBranch(db, DEMO.ownerId, DEMO.tenantId, "Gulberg", "Lahore")).rejects.toThrow(/allows 1 branch/);
    await db.query("update public.subscriptions set plan_id = 'chain' where tenant_id = $1", [DEMO.tenantId]);
    branch2 = await addBranch(db, DEMO.ownerId, DEMO.tenantId, "Gulberg", "Lahore");
    await denied(addBranch(db, DEMO.cashierId, DEMO.tenantId, "Rogue", ""));
    expect((await listBranches(db, DEMO.cashierId, DEMO.tenantId)).map((b) => b.name)).toEqual(["Main Branch", "Gulberg"]);
  });

  it("dispatch → in transit → received with a shortage; stock and records reconcile", async () => {
    const lot = (await db.query<{ lot_id: string }>(
      "select lot_id from public.lot_balances where branch_id = $1 and batch like '%-LATE' and status = 'eligible' order by batch limit 1", [DEMO.branchId])).rows[0]!.lot_id;
    const before = await onHand(lot);
    await denied(dispatchTransfer(db, DEMO.cashierId, DEMO.branchId, branch2, [{ lotId: lot, qty: 10 }]));
    await expect(dispatchTransfer(db, DEMO.pharmacistId, DEMO.branchId, branch2, [{ lotId: lot, qty: before + 1 }])).rejects.toThrow(/only/);
    const held = (await db.query<{ lot_id: string }>("select lot_id from public.lot_balances where branch_id = $1 and status = 'hold' limit 1", [DEMO.branchId])).rows[0]!.lot_id;
    await expect(dispatchTransfer(db, DEMO.pharmacistId, DEMO.branchId, branch2, [{ lotId: held, qty: 1 }])).rejects.toThrow(/hold/);

    const id = await dispatchTransfer(db, DEMO.pharmacistId, DEMO.branchId, branch2, [{ lotId: lot, qty: 100 }], "weekly top-up");
    expect(await onHand(lot)).toBe(before - 100); // left the sender at once
    const t = (await listTransfers(db, DEMO.ownerId, DEMO.tenantId))[0]!;
    expect(t).toMatchObject({ id, status: "in_transit", toName: "Gulberg" });
    const lineId = t.lines[0]!.id;
    await expect(receiveTransfer(db, DEMO.pharmacistId, id, [{ lineId, qtyReceived: 101 }])).rejects.toThrow(/between 0 and 100/);
    await expect(receiveTransfer(db, DEMO.pharmacistId, id, [{ lineId, qtyReceived: 90 }])).rejects.toThrow(/reason/);
    expect(await receiveTransfer(db, DEMO.pharmacistId, id, [{ lineId, qtyReceived: 90, reason: "one box damaged in transit" }])).toBe("received_short");
    await expect(receiveTransfer(db, DEMO.pharmacistId, id, [{ lineId, qtyReceived: 90, reason: "again" }])).rejects.toThrow(/already/);

    const dest = (await db.query<{ dest_lot_id: string }>("select dest_lot_id from public.transfer_lines where id = $1", [lineId])).rows[0]!.dest_lot_id;
    expect(await onHand(dest)).toBe(90);
    const rec = (await db.query<Record<string, string>>("select * from public.transfer_reconciliation where transfer_id = $1", [id])).rows[0]!;
    expect({ sent: Number(rec.sent), received: Number(rec.received), short: Number(rec.short), out: Number(rec.moved_out), in: Number(rec.moved_in) })
      .toEqual({ sent: 100, received: 90, short: 10, out: 100, in: 90 });
    // The receiving branch can sell it at once (price copied from the sender).
    const catalog = await loadBranchCatalog(db, DEMO.cashierId, branch2);
    expect(catalog.some((c) => c.lots.some((l) => l.id === dest && l.available === 90))).toBe(true);
  });
});

describe("alias review", () => {
  it("tills suggest, the catalogue steward approves, and the alias reaches everyone", async () => {
    const pack = (await db.query<{ id: string }>("select id from public.trade_packs where brand = 'Ibufen'")).rows[0]!.id;
    await suggestAlias(db, DEMO.cashierId, pack, "  Bru Fen ");
    await expect(suggestAlias(db, DEMO.cashierId, pack, "برو فین")).rejects.toThrow();
    const pending = await pendingAliases(db, DEMO.superAdminId);
    expect(pending.map((p) => p.alias)).toEqual(["bru fen"]);
    await denied(reviewAlias(db, DEMO.supportId, pending[0]!.id, true));
    await reviewAlias(db, DEMO.superAdminId, pending[0]!.id, true);
    const aliases = (await db.query<{ aliases: string[] }>("select aliases from public.trade_packs where id = $1", [pack])).rows[0]!.aliases;
    expect(aliases).toContain("bru fen");
  });
});

describe("khata reminders", () => {
  it("lists customers who owe money, sends once a week, never names medicines", async () => {
    await db.query("insert into public.customer_ledger (tenant_id, customer_id, kind, amount_paisa) values ($1, $2, 'credit_sale', 125000)", [DEMO.tenantId, DEMO.customerId]);
    const due = await dueKhataReminders(db, DEMO.ownerId, DEMO.tenantId);
    expect(due).toHaveLength(1);
    expect(due[0]!.text.romanUrdu).not.toMatch(/paracil|ibufen|tablet/i);
    const sms: string[] = [];
    expect(await sendKhataReminders(db, DEMO.ownerId, DEMO.tenantId, async (to, text) => { sms.push(`${to}: ${text}`); })).toEqual({ sent: 1, failed: 0 });
    expect(await sendKhataReminders(db, DEMO.ownerId, DEMO.tenantId, async () => undefined)).toEqual({ sent: 0, failed: 0 });
    expect(sms).toHaveLength(1);
    await denied(dueKhataReminders(db, DEMO.cashierId, DEMO.tenantId));
  });
});

describe("payment provider webhook (dynamic Raast QR)", () => {
  it("verifies, deduplicates and marks the sale's QR payment verified", async () => {
    const local = openLocalDb("qr-till");
    await enrollDevice(local, { tenantId: DEMO.tenantId, branchId: DEMO.branchId, deviceId: DEMO.deviceId });
    const catalog = await loadBranchCatalog(db, DEMO.cashierId, DEMO.branchId);
    await local.catalog.bulkPut(catalog);
    const p = catalog.find((c) => c.brand === "Paracil" && c.strength === "500 mg")!;
    const { sale } = await saveSaleLocally(local, { lines: [{ packId: p.id, quantity: { strip: 1 } }], tenders: [{ kind: "raast_qr", amount: 3_000, verified: false }], today: TODAY });
    await syncAll(local, async (ops: Operation[]) => ({ results: await ingestBatch(db, DEMO.cashierId, ops) }));

    const now = new Date();
    const ts = String(Math.floor(now.getTime() / 1000));
    const body = JSON.stringify({ id: "evt_1", kind: "qr.paid", tenantId: DEMO.tenantId, amountPaisa: 3_000, reference: sale.opId });
    const sig = await signWebhook("whsec", ts, body);
    expect(await handlePaymentWebhook(db, "demo-psp", "whsec", { timestamp: ts, signature: "0".repeat(64) }, body, now)).toBe("bad_signature");
    expect(await handlePaymentWebhook(db, "demo-psp", "whsec", { timestamp: ts, signature: sig }, body, now)).toBe("applied");
    expect(await handlePaymentWebhook(db, "demo-psp", "whsec", { timestamp: ts, signature: sig }, body, now)).toBe("duplicate");
    const v = await db.query("select 1 from public.qr_verifications where sale_op_id = $1", [sale.opId]);
    expect(v.rows).toHaveLength(1);
  });
});

describe("owner companion and one-day onboarding", () => {
  it("summarises today for the owner only", async () => {
    const d = await ownerDigest(db, DEMO.ownerId, DEMO.tenantId);
    expect(d.today.sales).toBeGreaterThanOrEqual(1);
    expect(d.khataOutstandingPaisa).toBe(125_000);
    expect(d.attention.expiringIn30Days).toBeGreaterThanOrEqual(0);
  });

  it("shows what is left before go-live", async () => {
    const s = await onboardingStatus(db, DEMO.ownerId, DEMO.tenantId);
    expect(s).toMatchObject({ branch: true, till: true, pharmacist: true, cashier: true, prices: true, openingStock: true, firstSale: true, licenceVerified: true });
    await denied(onboardingStatus(db, DEMO.cashierId, DEMO.tenantId));
    await asUser(db, DEMO.ownerId, (tx) => tx.query("select 1"));
  });
});
