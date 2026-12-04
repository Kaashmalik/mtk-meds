import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  AuthError, DEMO, addBranch, asUser, decideStockRequest, dispatchTransfer, fulfilStockRequest, listStockRequests, openPglite, replenishment,
  requestStock, seedDemo, sendApprovedRequest, listTransfers, type Database,
} from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
let db: Database;
let gulberg: string;
const B = { tenantId: "10000000-0000-4000-8000-00000000000b", branchId: "20000000-0000-4000-8000-00000000000b", ownerId: "00000000-0000-4000-8000-0000000000b1" };

beforeAll(async () => {
  db = await openPglite(repoRoot);
  await seedDemo(db);
  await db.query("update public.subscriptions set plan_id = 'chain' where tenant_id = $1", [DEMO.tenantId]);
  gulberg = await addBranch(db, DEMO.ownerId, DEMO.tenantId, "Gulberg", "Lahore");
  await db.query("insert into auth.users (id) values ($1)", [B.ownerId]);
  await db.query("insert into public.tenants (id, name) values ($1, 'Pharmacy B')", [B.tenantId]);
  await db.query("insert into public.branches (id, tenant_id, name) values ($1, $2, 'B Main')", [B.branchId, B.tenantId]);
  await db.query("insert into public.memberships (user_id, tenant_id, role) values ($1, $2, 'owner')", [B.ownerId, B.tenantId]);
}, 60_000);

const denied = (p: Promise<unknown>) => expect(p).rejects.toBeInstanceOf(AuthError);

describe("chain: head-office approval and replenishment", () => {
  it("a branch requests stock, head office approves (never the requester), the sender fulfils with a transfer", async () => {
    const pack = (await db.query<{ id: string }>("select p.id from public.trade_packs p where brand = 'ORS Sachet'")).rows[0]!.id;
    const id = await requestStock(db, DEMO.pharmacistId, gulberg, DEMO.branchId, [{ packId: pack, qty: 20 }], "weekend rush");
    await denied(decideStockRequest(db, DEMO.pharmacistId, id, true));
    await denied(decideStockRequest(db, DEMO.cashierId, id, true));
    const lot = (await db.query<{ lot_id: string }>("select lot_id from public.lot_balances where pack_id = $1 and branch_id = $2 and batch like '%-LATE'", [pack, DEMO.branchId])).rows[0]!.lot_id;
    const t = await dispatchTransfer(db, DEMO.pharmacistId, DEMO.branchId, gulberg, [{ lotId: lot, qty: 20 }]);
    await expect(fulfilStockRequest(db, DEMO.pharmacistId, id, t)).rejects.toThrow(/approved/);
    await decideStockRequest(db, DEMO.ownerId, id, true, "ok");
    await fulfilStockRequest(db, DEMO.pharmacistId, id, t);
    expect((await listStockRequests(db, DEMO.cashierId, DEMO.tenantId))[0]).toMatchObject({ status: "fulfilled", lines: [{ qty: 20, brand: "ORS Sachet 20.5 g" }] });
    await denied(requestStock(db, B.ownerId, gulberg, DEMO.branchId, [{ packId: pack, qty: 1 }]));
  });

  it("sending an approved request picks batches first-expiry-first and refuses unapproved requests", async () => {
    const pack = (await db.query<{ id: string }>("select id from public.trade_packs where brand = 'Glipizide Demo'")).rows[0]!.id;
    const id = await requestStock(db, DEMO.pharmacistId, gulberg, DEMO.branchId, [{ packId: pack, qty: 70 }]);
    await expect(sendApprovedRequest(db, DEMO.pharmacistId, id)).rejects.toThrow(/approved/);
    await decideStockRequest(db, DEMO.ownerId, id, true);
    const transferId = await sendApprovedRequest(db, DEMO.pharmacistId, id);
    const t = (await listTransfers(db, DEMO.ownerId, DEMO.tenantId)).find((x) => x.id === transferId)!;
    // 60 from the soonest-expiring eligible batch, the remaining 10 from the next (the expired batch is never sent).
    expect(t.lines.map((l) => [l.batch.split("-")[1], l.qtySent])).toEqual([["SOON", 60], ["LATE", 10]]);
    expect((await listStockRequests(db, DEMO.ownerId, DEMO.tenantId)).find((r) => r.id === id)!.status).toBe("fulfilled");
  });

  it("suggests moving surplus between branches before buying", async () => {
    const pack = (await db.query<{ id: string }>("select id from public.trade_packs where brand = 'Ibufen'")).rows[0]!.id;
    await db.query("insert into public.offers (tenant_id, branch_id, pack_id, pack_price_paisa) values ($1, $2, $3, 18000) on conflict do nothing", [DEMO.tenantId, gulberg, pack]);
    const lot = (await db.query<{ id: string }>(
      "insert into public.lots (tenant_id, branch_id, pack_id, batch, expiry) values ($1, $2, $3, 'G-1', '2028-01-31') returning id", [DEMO.tenantId, gulberg, pack])).rows[0]!.id;
    await db.query("insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason) values ($1, $2, 300, 'receipt'), ($1, $2, -280, 'sale')", [DEMO.tenantId, lot]);
    const s = (await replenishment(db, DEMO.ownerId, DEMO.tenantId)).find((x) => x.branchId === gulberg && x.packId === pack)!;
    expect(s).toMatchObject({ need: 120, fromBranchId: DEMO.branchId, transferQty: 120, buyQty: 0 });
  });
});

describe("tenant isolation sweep (risk: cross-tenant data leak)", () => {
  it("no table with a tenant_id shows another pharmacy's rows to a member or to anonymous users", async () => {
    const tables = (await db.query<{ table_name: string }>(
      `select c.table_name from information_schema.columns c join information_schema.tables t
         on t.table_schema = c.table_schema and t.table_name = c.table_name
        where c.table_schema = 'public' and c.column_name = 'tenant_id' and t.table_type in ('BASE TABLE', 'VIEW') order by 1`)).rows.map((r) => r.table_name);
    expect(tables.length).toBeGreaterThan(30);
    const leaks: string[] = [];
    for (const t of tables) {
      const own = Number((await db.query<{ n: string }>(`select count(*) as n from public.${t} where tenant_id = $1`, [DEMO.tenantId])).rows[0]!.n);
      const seenByB = await asUser(db, B.ownerId, async (tx) =>
        Number((await tx.query<{ n: string }>(`select count(*) as n from public.${t} where tenant_id = $1`, [DEMO.tenantId])).rows[0]!.n)).catch(() => 0);
      if (seenByB > 0) leaks.push(`${t}: ${seenByB}/${own}`);
      const seenByAnon = await db.transaction(async (tx) => {
        await tx.query("set local role anon");
        return Number((await tx.query<{ n: string }>(`select count(*) as n from public.${t}`)).rows[0]!.n);
      }).catch(() => 0);
      if (seenByAnon > 0) leaks.push(`${t} (anon): ${seenByAnon}`);
    }
    expect(leaks).toEqual([]);
  });

  it("every public table has row-level security enabled", async () => {
    const off = (await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity and c.relname <> '_mtk_migrations' order by 1`)).rows.map((r) => r.relname);
    expect(off).toEqual([]);
  });
});
