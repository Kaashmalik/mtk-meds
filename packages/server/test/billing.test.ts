import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { addDays, pakistanDate } from "@mtk/domain";
import {
  AuthError, DEMO, asUser, billingSummary, changePlan, enrolTill, issueCreditNote, issueInvoice, listBillingDocuments, openPglite,
  payInvoice, renderSubscriptionNotice, runSubscriptionCycle, seedDemo, setAutoRenew, voidInvoice, type Database,
} from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
const TODAY = pakistanDate(new Date());
let db: Database;

beforeAll(async () => {
  db = await openPglite(repoRoot);
  await seedDemo(db);
}, 60_000);

const denied = (p: Promise<unknown>) => expect(p).rejects.toBeInstanceOf(AuthError);
const sub = async () => (await db.query<{ plan_id: string; period_end: string; auto_renew: boolean }>(
  "select plan_id, period_end::text, auto_renew from public.subscriptions where tenant_id = $1", [DEMO.tenantId])).rows[0]!;

describe("plan limits (register and user limits)", () => {
  it("lets the owner enrol up to the plan's tills, then refuses; a downgrade below usage is refused", async () => {
    await enrolTill(db, DEMO.ownerId, DEMO.tenantId, DEMO.branchId, "Counter 2"); // professional: 2 registers
    await expect(enrolTill(db, DEMO.ownerId, DEMO.tenantId, DEMO.branchId, "Counter 3")).rejects.toThrow(/plan allows 2 tills/);
    await expect(changePlan(db, DEMO.billingId, DEMO.tenantId, "core", "customer asked")).rejects.toThrow(/uses 2 tills/);
    await denied(changePlan(db, DEMO.ownerId, DEMO.tenantId, "chain", "self upgrade"));
    await changePlan(db, DEMO.billingId, DEMO.tenantId, "chain", "opened a second branch");
    expect((await sub()).plan_id).toBe("chain");
    await enrolTill(db, DEMO.ownerId, DEMO.tenantId, DEMO.branchId, "Counter 3");
  });

  it("no new tills or staff while in grace (records and sales of existing tills unaffected)", async () => {
    const end = (await sub()).period_end;
    await db.query("update public.subscriptions set period_end = $2 where tenant_id = $1", [DEMO.tenantId, addDays(TODAY, -2)]);
    await expect(enrolTill(db, DEMO.ownerId, DEMO.tenantId, DEMO.branchId, "Counter 4")).rejects.toThrow(/subscription is grace/);
    const staff = "00000000-0000-4000-8000-0000000000c9";
    await db.query("insert into auth.users (id) values ($1)", [staff]);
    await expect(asUser(db, DEMO.ownerId, (tx) => tx.query("insert into public.memberships (user_id, tenant_id, role) values ($1, $2, 'cashier')", [staff, DEMO.tenantId])))
      .rejects.toThrow(/staff cannot be added/);
    await db.query("update public.subscriptions set period_end = $2 where tenant_id = $1", [DEMO.tenantId, end]);
    await asUser(db, DEMO.ownerId, (tx) => tx.query("insert into public.memberships (user_id, tenant_id, role) values ($1, $2, 'cashier')", [staff, DEMO.tenantId]));
  });

  it("owner and billing can switch auto-renew; cashiers cannot", async () => {
    await setAutoRenew(db, DEMO.ownerId, DEMO.tenantId, true);
    expect((await sub()).auto_renew).toBe(true);
    await denied(setAutoRenew(db, DEMO.cashierId, DEMO.tenantId, false));
  });
});

describe("invoices, credit notes and receipts", () => {
  it("issues a numbered invoice for the next period, pays it with a receipt and extends coverage", async () => {
    const before = (await sub()).period_end;
    const id = await issueInvoice(db, DEMO.billingId, DEMO.tenantId);
    await denied(issueInvoice(db, DEMO.ownerId, DEMO.tenantId));
    const docs = await listBillingDocuments(db, DEMO.billingId, DEMO.tenantId);
    const inv = docs.find((d) => d.id === id)!;
    expect(inv).toMatchObject({ kind: "invoice", status: "issued", amountPaisa: 2_200_000, periodStart: addDays(before, 1) });
    expect(inv.number).toMatch(/^INV-\d{4}-000001$/);

    const newEnd = await payInvoice(db, DEMO.billingId, id, "bank_transfer", "HBL-778899", "proofs/hbl-778899.jpg");
    const days = (Date.parse(inv.periodEnd!) - Date.parse(inv.periodStart!)) / 86_400_000 + 1;
    expect(newEnd).toBe(addDays(before, days));
    await expect(payInvoice(db, DEMO.billingId, id, "cash", "again", null)).rejects.toThrow(/paid/);

    const owner = await listBillingDocuments(db, DEMO.ownerId, DEMO.tenantId);
    const receipt = owner.find((d) => d.kind === "receipt")!;
    expect(receipt).toMatchObject({ amountPaisa: 2_200_000, coveredUntil: newEnd });
    expect(receipt.number).toMatch(/^RCT-\d{4}-000001$/);
    expect(await listBillingDocuments(db, DEMO.cashierId, DEMO.tenantId)).toEqual([]);
    const notice = await db.query("select stage from public.notification_log where tenant_id = $1 and stage = 'PAID'", [DEMO.tenantId]);
    expect(notice.rows).toHaveLength(1);
  });

  it("credit notes correct a paid invoice but never exceed it; only unpaid invoices can be voided", async () => {
    const paid = (await listBillingDocuments(db, DEMO.billingId, DEMO.tenantId)).find((d) => d.kind === "invoice" && d.status === "paid")!;
    await expect(voidInvoice(db, DEMO.billingId, paid.id, "mistake")).rejects.toThrow(/credit note/);
    await issueCreditNote(db, DEMO.billingId, paid.id, 200_000, "outage credit, 3 days");
    await expect(issueCreditNote(db, DEMO.billingId, paid.id, 2_100_000, "too much")).rejects.toThrow(/exceed/);
    const second = await issueInvoice(db, DEMO.billingId, DEMO.tenantId);
    await voidInvoice(db, DEMO.billingId, second, "issued twice by mistake");
    await expect(db.query("delete from public.receipts")).rejects.toThrow();
    await expect(db.query("update public.credit_notes set amount_paisa = 1")).rejects.toThrow();
  });
});

describe("notices and billing dashboard", () => {
  it("renders English and Urdu notices with real values", async () => {
    const out = await renderSubscriptionNotice(db, {
      tenantId: DEMO.tenantId, subscriptionId: "s", periodEnd: "2027-01-31", stage: "T-7", key: "k", date: TODAY,
      audiences: ["owner"], channels: ["sms"], template: "subscription.ending_soon",
    });
    expect(out.map((o) => o.lang)).toEqual(["en", "ur"]);
    expect(out[0]!.body).toContain("Demo Pharmacy");
    expect(out[0]!.subject).toContain("2027-01-31");
    expect(out[1]!.body).toContain("2027-01-31");
  });

  it("summarises MRR, revenue at risk and who needs attention", async () => {
    await runSubscriptionCycle(db, undefined, TODAY);
    const s = await billingSummary(db, DEMO.billingId);
    expect(s.mrrPaisa).toBe(2_200_000);
    expect(s.counts.active).toBe(1);
    expect(s.unpaidInvoices).toBe(0);
    await denied(billingSummary(db, DEMO.supportId));
  });
});
