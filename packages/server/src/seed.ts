import type { Database } from "./db";

/** Fixed ids for the local demo pharmacy (development only — never seed production). */
export const DEMO = {
  tenantId: "10000000-0000-4000-8000-000000000001",
  branchId: "20000000-0000-4000-8000-000000000001",
  deviceId: "30000000-0000-4000-8000-000000000001",
  ownerId: "00000000-0000-4000-8000-0000000000a1",
  cashierId: "00000000-0000-4000-8000-0000000000a2",
  pharmacistId: "00000000-0000-4000-8000-0000000000a3",
  supplierId: "40000000-0000-4000-8000-000000000001",
  customerId: "50000000-0000-4000-8000-000000000001",
  superAdminId: "00000000-0000-4000-8000-0000000000f1",
  superAdmin2Id: "00000000-0000-4000-8000-0000000000f2",
  billingId: "00000000-0000-4000-8000-0000000000f3",
  supportId: "00000000-0000-4000-8000-0000000000f7",
  verificationId: "00000000-0000-4000-8000-0000000000f8",
  safetyId: "00000000-0000-4000-8000-0000000000f9",
  auditorId: "00000000-0000-4000-8000-0000000000fa",
  marketCustomerId: "00000000-0000-4000-8000-0000000000d1",
} as const;

/**
 * Demo marketplace: the demo pharmacy is a verified, live seller in Lahore with
 * online ordering on, one demo customer, and the antibiotic marked prescription-only.
 * Idempotent; never touches a tenant whose licence was already verified.
 */
async function ensureDemoMarket(db: Database): Promise<void> {
  await db.query("insert into auth.users (id) values ($1) on conflict do nothing", [DEMO.marketCustomerId]);
  await db.query("insert into public.market_customers (user_id, name, phone) values ($1, 'Demo Customer', '0300-1234567') on conflict do nothing", [DEMO.marketCustomerId]);
  await db.query(`update public.tenants set lifecycle = 'live', licence_number = coalesce(licence_number, 'DEMO-LHR-0001'), licence_verified_at = now(),
                  licence_valid_until = greatest(coalesce(licence_valid_until, '2027-12-31'), '2027-12-31')
                  where id = $1 and licence_verified_at is null`, [DEMO.tenantId]);
  await db.query(`update public.branches set lat = 31.5204, lng = 74.3587, service_radius_km = 10, marketplace_enabled = true,
                  pickup_hours = coalesce(pickup_hours, '9:00–23:00 daily') where id = $1 and lat is null`, [DEMO.branchId]);
  await db.query(`update public.medicine_identities set rx_required = true where 'amoxicillin' = any (ingredients)`);
}

/** Demo admins for the other roles; idempotent so existing dev databases get them too. */
async function ensureDemoAdmins(db: Database): Promise<void> {
  const extra: [string, string][] = [[DEMO.supportId, "support"], [DEMO.verificationId, "verification"], [DEMO.safetyId, "safety_officer"], [DEMO.auditorId, "auditor"]];
  for (const [id, role] of extra) {
    await db.query("insert into auth.users (id) values ($1) on conflict do nothing", [id]);
    await db.query("insert into public.platform_admins (user_id, role) values ($1, $2) on conflict do nothing", [id, role]);
  }
}

const TAB = (strips: number, tabs: number) =>
  JSON.stringify({
    version: 1,
    levels: [
      { unit: "box", key: "b", contains: strips, sellable: true },
      { unit: "strip", key: "s", contains: tabs, sellable: true },
      { unit: "tablet", key: "t", sellable: true },
    ],
  });
const SINGLE = (unit: string, key: string) => JSON.stringify({ version: 1, levels: [{ unit, key, sellable: true }] });

/** Illustrative demo products (fictional brands; NOT a verified catalogue — Catalog §1). */
const PRODUCTS: [string, string[], string, string, string, string, string[], string[], number, string | null][] = [
  // brand, ingredients, strength, form, conversion, manufacturer, codes, aliases, pack price (paisa), schedule
  ["Paracil", ["paracetamol"], "500 mg", "tablet", TAB(10, 10), "Demo Labs", ["0000000000017"], ["parasil", "panadool"], 30000, null],
  ["Paracil", ["paracetamol"], "1000 mg", "tablet", TAB(5, 10), "Demo Labs", ["0000000000024"], [], 42000, null],
  ["Amoxiclav Demo", ["amoxicillin", "clavulanic acid"], "625 mg", "tablet", TAB(1, 6), "Demo Pharma", ["0000000000031"], ["amoksiklav"], 51000, null],
  ["Ibufen", ["ibuprofen"], "400 mg", "tablet", TAB(3, 10), "Demo Labs", ["0000000000048"], ["brufin"], 18000, null],
  ["Glipizide Demo", ["glipizide"], "5 mg", "tablet", TAB(3, 10), "Demo Pharma", ["0000000000055"], [], 22000, null],
  ["Glyburide Demo", ["glyburide"], "5 mg", "tablet", TAB(3, 10), "Demo Pharma", ["0000000000062"], [], 20000, null],
  ["ORS Sachet", ["oral rehydration salts"], "20.5 g", "powder", SINGLE("sachet", "s"), "Demo Care", ["0000000000079"], ["o r s"], 8000, null],
  ["Calmazepam Demo", ["diazepam"], "5 mg", "tablet", TAB(1, 10), "Demo Pharma", ["0000000000086"], [], 9000, "schedule-controlled"],
];

/** Create the demo pharmacy. Idempotent: does nothing if it already exists. */
export async function seedDemo(db: Database): Promise<void> {
  const { rows } = await db.query<{ n: number }>("select count(*)::int as n from public.tenants where id = $1", [DEMO.tenantId]);
  if ((rows[0]?.n ?? 0) > 0) { await ensureDemoAdmins(db); await ensureDemoMarket(db); return; }
  await db.transaction(async (tx) => {
    const users = [DEMO.ownerId, DEMO.cashierId, DEMO.pharmacistId, DEMO.superAdminId, DEMO.superAdmin2Id, DEMO.billingId];
    for (const u of users) await tx.query("insert into auth.users (id) values ($1) on conflict do nothing", [u]);
    await tx.query("insert into public.platform_admins (user_id, role) values ($1, 'super_admin'), ($2, 'super_admin'), ($3, 'billing')",
      [DEMO.superAdminId, DEMO.superAdmin2Id, DEMO.billingId]);
    await tx.query("insert into public.tenants (id, name, lifecycle, licence_valid_until) values ($1, 'Demo Pharmacy', 'pilot', '2027-12-31')", [DEMO.tenantId]);
    await tx.query("insert into public.branches (id, tenant_id, name, city) values ($1, $2, 'Main Branch', 'Lahore')", [DEMO.branchId, DEMO.tenantId]);
    await tx.query("insert into public.memberships (user_id, tenant_id, role) values ($1, $4, 'owner'), ($2, $4, 'cashier'), ($3, $4, 'pharmacist')",
      [DEMO.ownerId, DEMO.cashierId, DEMO.pharmacistId, DEMO.tenantId]);
    await tx.query("insert into public.suppliers (id, tenant_id, name, phone) values ($1, $2, 'Demo Distributors', '0300-0000000')", [DEMO.supplierId, DEMO.tenantId]);
    await tx.query("insert into public.customers (id, tenant_id, name, phone, credit_limit_paisa) values ($1, $2, 'Demo Customer', '0301-0000000', 500000)", [DEMO.customerId, DEMO.tenantId]);
    await tx.query("insert into public.devices (id, tenant_id, branch_id, name) values ($1, $2, $3, 'Counter till 1')",
      [DEMO.deviceId, DEMO.tenantId, DEMO.branchId]);
    await tx.query(
      `insert into public.subscriptions (tenant_id, plan_id, plan_version, period_end, is_trial, state)
       values ($1, 'professional', 1, (now() at time zone 'Asia/Karachi')::date + 30, false, 'active')`, [DEMO.tenantId]);
    await tx.query(`insert into public.lasa_entries (name, display, grp) values
      ('glipizide demo', 'glipiZIDE Demo', 'sulfonylurea'), ('glyburide demo', 'glyBURIDE Demo', 'sulfonylurea')`);

    let n = 0;
    for (const [brand, ingredients, strength, form, conversion, maker, codes, aliases, price, schedule] of PRODUCTS) {
      n++;
      const { rows: idRows } = await tx.query<{ id: string }>(
        "insert into public.medicine_identities (ingredients, strength, form, schedule_class) values ($1, $2, $3, $4) returning id",
        [ingredients, strength, form, schedule]);
      const { rows: packRows } = await tx.query<{ id: string }>(
        `insert into public.trade_packs (identity_id, brand, manufacturer, conversion, codes, aliases, source_ref)
         values ($1, $2, $3, $4::jsonb, $5, $6, 'demo-only') returning id`,
        [idRows[0]!.id, brand, maker, conversion, codes, aliases]);
      const packId = packRows[0]!.id;
      await tx.query("insert into public.offers (tenant_id, branch_id, pack_id, pack_price_paisa) values ($1, $2, $3, $4)",
        [DEMO.tenantId, DEMO.branchId, packId, price]);
      const lots: [string, string, number, string][] = [
        [`B${n}-OLD`, "2026-11-30", 40, "eligible"], // expired: must never be offered
        [`B${n}-SOON`, "2027-01-31", 60, "eligible"],
        [`B${n}-LATE`, "2028-06-30", 300, "eligible"],
      ];
      if (n === 4) lots.push([`B${n}-HOLD`, "2027-03-31", 50, "hold"]);
      for (const [batch, expiry, qty, status] of lots) {
        const { rows: lotRows } = await tx.query<{ id: string }>(
          `insert into public.lots (tenant_id, branch_id, pack_id, batch, expiry, status, unit_cost_paisa)
           values ($1, $2, $3, $4, $5, $6, $7) returning id`,
          [DEMO.tenantId, DEMO.branchId, packId, batch, expiry, status, Math.round(price / 120)]);
        await tx.query("insert into public.stock_movements (tenant_id, lot_id, qty_delta, reason) values ($1, $2, $3, 'receipt')",
          [DEMO.tenantId, lotRows[0]!.id, qty]);
      }
    }
  });
  await ensureDemoAdmins(db);
  await ensureDemoMarket(db);
}
