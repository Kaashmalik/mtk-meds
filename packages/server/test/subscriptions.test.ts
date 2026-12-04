import "fake-indexeddb/auto";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { addDays, offlineMayStartSale, pakistanDate, verifyEntitlement, type Operation } from "@mtk/domain";
import { enrollDevice, openLocalDb, saveSaleLocally, syncAll } from "@mtk/sync";
import {
  AuthError, DEMO, asUser, generateEntitlementKeys, ingestBatch, issueTillEntitlement, loadBranchCatalog, openPglite,
  runSubscriptionCycle, seedDemo, type Database, type EntitlementKeys, type SubscriptionNotice,
} from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
const TODAY = pakistanDate(new Date());
let db: Database;
let keys: EntitlementKeys;
let publicKey: CryptoKey;

beforeAll(async () => {
  db = await openPglite(repoRoot);
  await seedDemo(db);
  keys = (await generateEntitlementKeys()).keys;
  publicKey = await crypto.subtle.importKey("jwk", keys.publicJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
}, 60_000);

const setSub = (sql: string, params: unknown[] = []) => db.query(`update public.subscriptions set ${sql} where tenant_id = '${DEMO.tenantId}'`, params);
async function tillMaySell(userId: string = DEMO.cashierId): Promise<boolean> {
  const { token } = await issueTillEntitlement(db, userId, DEMO.deviceId, keys, TODAY);
  return offlineMayStartSale(await verifyEntitlement(token, publicKey), DEMO.deviceId, TODAY);
}

describe("till entitlement (D-20)", () => {
  it("any member on an enrolled till gets a signed token; tampering is detected", async () => {
    const { token, payload } = await issueTillEntitlement(db, DEMO.cashierId, DEMO.deviceId, keys, TODAY);
    expect(payload).toMatchObject({ tenantId: DEMO.tenantId, deviceId: DEMO.deviceId, state: "active", licenceValid: true, sellUntil: addDays(TODAY, 37) });
    expect(await verifyEntitlement(token, publicKey)).toEqual(payload);
    const other = await generateEntitlementKeys();
    expect(await verifyEntitlement((await issueTillEntitlement(db, DEMO.cashierId, DEMO.deviceId, other.keys, TODAY)).token, publicKey)).toBeNull();
  });

  it("cashiers still cannot read the subscription itself", async () => {
    expect((await asUser(db, DEMO.cashierId, (tx) => tx.query("select * from public.subscriptions"))).rows).toHaveLength(0);
  });

  it("refuses non-members and revoked tills", async () => {
    await expect(issueTillEntitlement(db, DEMO.billingId, DEMO.deviceId, keys, TODAY)).rejects.toBeInstanceOf(AuthError);
    const lost = crypto.randomUUID();
    await db.query("insert into public.devices (id, tenant_id, branch_id, name, revoked_at) values ($1, $2, $3, 'lost', now())", [lost, DEMO.tenantId, DEMO.branchId]);
    await expect(issueTillEntitlement(db, DEMO.ownerId, lost, keys, TODAY)).rejects.toBeInstanceOf(AuthError);
  });

  it("an expired or missing licence blocks new sales even when paid (D-14)", async () => {
    await db.query("update public.tenants set licence_valid_until = $2 where id = $1", [DEMO.tenantId, addDays(TODAY, -1)]);
    expect(await tillMaySell()).toBe(false);
    await db.query("update public.tenants set licence_valid_until = null where id = $1", [DEMO.tenantId]);
    expect(await tillMaySell()).toBe(false);
    await db.query("update public.tenants set licence_valid_until = '2099-12-31' where id = $1", [DEMO.tenantId]);
    expect(await tillMaySell()).toBe(true);
  });

  it("a suspended pharmacy cannot start sales", async () => {
    await setSub("manual_state = 'suspended'");
    expect(await tillMaySell()).toBe(false);
    await setSub("manual_state = null");
    expect(await tillMaySell()).toBe(true);
  });
});

describe("daily subscription job and auto-off (Phase 4 exit gate)", () => {
  it("restricts on schedule, notifies once, keeps syncing bills, reactivates on payment", async () => {
    // Paid period ended 10 days ago: past the 7-day grace.
    await setSub("period_end = $1, is_trial = false, state = 'active'", [addDays(TODAY, -10)]);
    const sent: SubscriptionNotice[] = [];
    const first = await runSubscriptionCycle(db, async (n) => { sent.push(n); }, TODAY);
    expect(first.stateChanges).toBe(1);
    expect(first.notices.map((n) => n.stage)).toEqual(["RESTRICTED"]);
    expect(sent).toHaveLength(1);
    expect((await db.query<{ state: string }>("select state from public.subscriptions where tenant_id = $1", [DEMO.tenantId])).rows[0]!.state).toBe("restricted");

    // Running the job again the same day changes nothing and sends nothing.
    const second = await runSubscriptionCycle(db, async (n) => { sent.push(n); }, TODAY);
    expect(second).toEqual({ stateChanges: 0, notices: [], failedDeliveries: 0 });
    expect(sent).toHaveLength(1);
    const audits = await db.query("select 1 from public.admin_audit_log where action = 'subscription.state_change' and tenant_id = $1", [DEMO.tenantId]);
    expect(audits.rows).toHaveLength(1);

    // Auto-off: no new sales...
    expect(await tillMaySell()).toBe(false);
    // ...but a bill made before the cut-off still reaches the server.
    const local = openLocalDb("restricted-till");
    await enrollDevice(local, { tenantId: DEMO.tenantId, branchId: DEMO.branchId, deviceId: DEMO.deviceId });
    const catalog = await loadBranchCatalog(db, DEMO.cashierId, DEMO.branchId);
    await local.catalog.bulkPut(catalog);
    const p = catalog.find((c) => c.brand === "Paracil" && c.strength === "500 mg")!;
    await saveSaleLocally(local, { lines: [{ packId: p.id, quantity: { strip: 1 } }], tenders: [{ kind: "cash", amount: 3_000 }], today: TODAY });
    const push = await syncAll(local, async (ops: Operation[]) => ({ results: await ingestBatch(db, DEMO.cashierId, ops) }));
    expect(push.acked).toBe(1);

    // Billing records a manual payment: the next token allows sales at once.
    await asUser(db, DEMO.billingId, (tx) => tx.query(
      "select public.record_subscription_payment(s.id, 400000, 'bank_transfer', 'TRX-RESTRICTED-1', 30) from public.subscriptions s where s.tenant_id = $1",
      [DEMO.tenantId]));
    expect(await tillMaySell()).toBe(true);
    const { payload } = await issueTillEntitlement(db, DEMO.cashierId, DEMO.deviceId, keys, TODAY);
    expect(payload.sellUntil).toBe(addDays(TODAY, 29 + 7)); // covered from today, not billed for the restricted days
  });

  it("a payment during grace continues from the old end date (no days lost, no gap charged)", async () => {
    await setSub("period_end = $1, manual_state = null", [addDays(TODAY, -3)]); // 3 days into the 7-day grace
    const end = await asUser(db, DEMO.billingId, async (tx) => (await tx.query<{ e: string }>(
      "select public.record_subscription_payment(s.id, 400000, 'raast', 'RAAST-GRACE-1', 30)::text as e from public.subscriptions s where s.tenant_id = $1",
      [DEMO.tenantId])).rows[0]!.e);
    expect(end).toBe(addDays(TODAY, 27));
    expect(await tillMaySell()).toBe(true);
  });

  it("a failed email/SMS delivery is logged, never resent as a duplicate, and the in-app copy stays", async () => {
    await setSub("period_end = $1", [addDays(TODAY, 3)]); // T-3 notice due
    const r = await runSubscriptionCycle(db, async () => { throw new Error("sms gateway down"); }, TODAY);
    expect(r.failedDeliveries).toBe(1);
    expect(r.notices.map((n) => n.stage)).toEqual(["T-3"]);
    const logged = await db.query("select 1 from public.notification_log where key = $1", [r.notices[0]!.key]);
    expect(logged.rows).toHaveLength(1);
    const errors = await db.query("select 1 from ops.error_events where source = 'subscription_notice'");
    expect(errors.rows.length).toBeGreaterThan(0);
    expect((await runSubscriptionCycle(db, async () => undefined, TODAY)).notices).toEqual([]);
    const job = await db.query<{ status: string }>("select status from ops.job_runs where job = 'subscription_expiry' order by finished_at desc limit 1");
    expect(job.rows[0]!.status).toBe("ok");
  });
});
