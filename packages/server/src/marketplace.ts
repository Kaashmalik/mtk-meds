import { AuthError } from "./auth";
import { asUser, type Database, type Queryable } from "./db";

async function guarded<T>(db: Database, userId: string, fn: (tx: Queryable) => Promise<T>): Promise<T> {
  try {
    return await asUser(db, userId, fn);
  } catch (err) {
    const e = err as { code?: string; message?: string };
    if (e?.code === "42501") throw new AuthError(e.message ?? "not allowed", 403);
    throw err;
  }
}
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

export interface MarketHit {
  packId: string; brand: string; strength: string; form: string; rxRequired: boolean; branchId: string; pharmacy: string; branch: string;
  distanceKm: number; pricePaisa: number; licenceNumber: string; licenceVerifiedAt: string; stockCheckedAt: string; pickupHours: string | null;
}

/** Public search (no sign-in). Only verified, live, licensed sellers with fresh stock appear. */
export async function marketSearch(db: Database, query: string, lat: number, lng: number): Promise<MarketHit[]> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error("invalid location");
  return db.transaction(async (tx) => {
    await tx.query("set local role anon");
    return (await tx.query<Record<string, unknown>>("select * from public.market_search($1, $2, $3)", [query.slice(0, 60), lat, lng])).rows.map((r) => ({
      packId: r.pack_id as string, brand: r.brand as string, strength: r.strength as string, form: r.form as string, rxRequired: r.rx_required as boolean,
      branchId: r.branch_id as string, pharmacy: r.pharmacy as string, branch: r.branch as string, distanceKm: Number(r.distance_km),
      pricePaisa: Number(r.price_paisa), licenceNumber: r.licence_number as string, licenceVerifiedAt: iso(r.licence_verified_at)!,
      stockCheckedAt: iso(r.stock_checked_at)!, pickupHours: (r.pickup_hours as string | null) ?? null,
    }));
  });
}

export const saveCustomerProfile = (db: Database, userId: string, name: string, phone: string | null) =>
  guarded(db, userId, (tx) => tx.query(
    `insert into public.market_customers (user_id, name, phone) values (auth.uid(), $1, $2)
     on conflict (user_id) do update set name = excluded.name, phone = excluded.phone`, [name.trim().slice(0, 80), phone?.trim() || null]));

export const placeMarketOrder = (db: Database, customerId: string, branchId: string, lines: { packId: string; packs: number }[], paymentMode: "at_pickup" | "online" = "at_pickup") =>
  guarded(db, customerId, async (tx) => (await tx.query<{ id: string }>("select public.market_place_order($1, $2::jsonb, $3) as id",
    [branchId, JSON.stringify(lines), paymentMode])).rows[0]!.id);

export const addPrescription = (db: Database, customerId: string, filePath: string) =>
  guarded(db, customerId, async (tx) => (await tx.query<{ id: string }>(
    "insert into public.market_prescriptions (customer_id, file_path) values (auth.uid(), $1) returning id", [filePath])).rows[0]!.id);
export const sharePrescription = (db: Database, customerId: string, rxId: string, orderId: string, consentText: string) =>
  guarded(db, customerId, (tx) => tx.query("select public.market_share_prescription($1, $2, $3)", [rxId, orderId, consentText]));
export const withdrawPrescription = (db: Database, customerId: string, rxId: string) =>
  guarded(db, customerId, (tx) => tx.query("select public.market_withdraw_prescription($1)", [rxId]));
export const quoteMarketOrder = (db: Database, pharmacistId: string, orderId: string, accept: boolean, note: string, lines?: { lineId: number; packs: number }[]) =>
  guarded(db, pharmacistId, (tx) => tx.query("select public.market_quote($1, $2, $3, $4::jsonb)", [orderId, accept, note, lines ? JSON.stringify(lines) : null]));
export const acceptMarketQuote = (db: Database, customerId: string, orderId: string) =>
  guarded(db, customerId, (tx) => tx.query("select public.market_accept_quote($1)", [orderId]));
export const updateMarketOrder = (db: Database, staffId: string, orderId: string, to: "ready" | "collected") =>
  guarded(db, staffId, (tx) => tx.query("select public.market_pharmacy_update($1, $2)", [orderId, to]));
export const cancelMarketOrder = (db: Database, userId: string, orderId: string, reason: string) =>
  guarded(db, userId, (tx) => tx.query("select public.market_cancel($1, $2)", [orderId, reason]));

/** Expired holds are released and their orders expire (schedule every 5 minutes). */
export async function sweepMarketReservations(db: Database): Promise<number> {
  return Number((await db.query<{ n: number }>("select app.market_sweep() as n")).rows[0]!.n);
}

export interface MarketOrderView {
  id: string; number: string; state: string; needsRx: boolean; totalPaisa: number; paymentMode: string; pharmacyNote: string | null;
  createdAt: string; tenantId: string; branchId: string; pharmacy: string; customerName: string | null; customerPhone: string | null;
  lines: { id: number; packs: number; unitPricePaisa: number; brand: string; strength: string; form: string; rxRequired: boolean }[];
  prescription: { id: string; state: string } | null; payment: { state: string; amountPaisa: number; refundedPaisa: number } | null;
  holdExpiresAt: string | null;
}

/** Orders visible to this user under RLS: a customer's own, or a pharmacy's. */
export async function listMarketOrders(db: Database, userId: string, tenantId?: string): Promise<MarketOrderView[]> {
  return guarded(db, userId, async (tx) => (await tx.query<Record<string, unknown>>(
    `select o.*, public.pharmacy_public_name(o.tenant_id) as pharmacy, c.name as customer_name, c.phone as customer_phone,
            (select json_agg(json_build_object('id', l.id, 'packs', l.packs, 'unitPricePaisa', l.unit_price_paisa, 'brand', l.snapshot->>'brand',
                    'strength', l.snapshot->>'strength', 'form', l.snapshot->>'form', 'rxRequired', (l.snapshot->>'rxRequired')::boolean) order by l.id)
               from public.market_order_lines l where l.order_id = o.id) as lines,
            (select json_build_object('id', r.id, 'state', r.state) from public.market_prescriptions r where r.shared_order = o.id limit 1) as rx,
            (select json_build_object('state', p.state, 'amountPaisa', p.amount_paisa, 'refundedPaisa', p.refunded_paisa)
               from public.market_payments p where p.order_id = o.id order by p.updated_at desc limit 1) as payment,
            (select min(expires_at) from public.market_reservations r where r.order_id = o.id and r.state = 'held') as hold_expires
       from public.market_orders o
       left join public.market_customers c on c.user_id = o.customer_id
      where ($1::uuid is null and o.customer_id = auth.uid()) or o.tenant_id = $1::uuid
      order by o.created_at desc limit 50`, [tenantId ?? null])).rows.map((r) => ({
    id: r.id as string, number: r.number as string, state: r.state as string, needsRx: r.needs_rx as boolean, totalPaisa: Number(r.total_paisa),
    paymentMode: r.payment_mode as string, pharmacyNote: (r.pharmacy_note as string | null) ?? null, createdAt: iso(r.created_at)!,
    tenantId: r.tenant_id as string, branchId: r.branch_id as string, pharmacy: r.pharmacy as string,
    customerName: (r.customer_name as string | null) ?? null, customerPhone: (r.customer_phone as string | null) ?? null,
    lines: (r.lines as MarketOrderView["lines"]) ?? [], prescription: (r.rx as MarketOrderView["prescription"]) ?? null,
    payment: (r.payment as MarketOrderView["payment"]) ?? null, holdExpiresAt: iso(r.hold_expires),
  })));
}

export async function myPrescriptions(db: Database, customerId: string) {
  return guarded(db, customerId, async (tx) => (await tx.query<{ id: string; state: string; created_at: string; shared_order: string | null }>(
    "select id, state, created_at, shared_order from public.market_prescriptions where customer_id = auth.uid() order by created_at desc")).rows);
}

/** The stored file of a prescription, only if this user may see it under RLS (owner customer, or the pharmacy it was shared with). */
export async function prescriptionFile(db: Database, userId: string, rxId: string): Promise<string | null> {
  return guarded(db, userId, async (tx) => (await tx.query<{ file_path: string }>(
    "select file_path from public.market_prescriptions where id = $1 and state <> 'withdrawn'", [rxId])).rows[0]?.file_path ?? null);
}

export interface SellerSettings { lat: number; lng: number; serviceRadiusKm: number; enabled: boolean; pickupHours: string }
export const saveSellerSettings = (db: Database, ownerId: string, branchId: string, s: SellerSettings) =>
  guarded(db, ownerId, async (tx) => {
    const n = (await tx.query(
      `update public.branches set lat = $2, lng = $3, service_radius_km = $4, marketplace_enabled = $5, pickup_hours = nullif($6, '')
        where id = $1 returning id`, [branchId, s.lat, s.lng, s.serviceRadiusKm, s.enabled, s.pickupHours.slice(0, 120)])).rows.length;
    if (n !== 1) throw new AuthError("only the owner can change online ordering", 403);
  });

/** Trusted (webhook) path: provider events move the PAYMENT state only; order state is separate. */
export async function applyMarketPaymentEvent(tx: Queryable, provider: string, ev: { id: string; kind: string; reference?: string; amountPaisa?: number; paymentRef?: string }): Promise<boolean> {
  if (!ev.reference || !/^[0-9a-f-]{36}$/i.test(ev.reference) || !Number.isSafeInteger(ev.amountPaisa) || (ev.amountPaisa ?? 0) <= 0) return false;
  const ref = ev.paymentRef ?? ev.id;
  if (ev.kind === "market.payment.succeeded" || ev.kind === "market.payment.failed") {
    const state = ev.kind.endsWith("succeeded") ? "succeeded" : "failed";
    return (await tx.query(
      `insert into public.market_payments (order_id, tenant_id, provider, provider_ref, state, amount_paisa)
       select o.id, o.tenant_id, $2, $3, $4, $5 from public.market_orders o where o.id = $1::uuid
       on conflict (provider, provider_ref) do update set state = excluded.state, updated_at = now() returning id`,
      [ev.reference, provider, ref, state, ev.amountPaisa])).rows.length === 1;
  }
  if (ev.kind === "market.refund.succeeded") {
    return (await tx.query(
      `update public.market_payments set refunded_paisa = least(amount_paisa, refunded_paisa + $3),
              state = case when refunded_paisa + $3 >= amount_paisa then 'refunded' else 'partially_refunded' end, updated_at = now()
        where provider = $1 and provider_ref = $2 returning id`, [provider, ref, ev.amountPaisa])).rows.length === 1;
  }
  return false;
}

/** Guest complaint (no account): goes to the branch's complaint queue; returns the opaque case reference. */
export async function guestComplaint(db: Database, input: {
  branchId: string; tags: string[]; description: string; possibleHarm: boolean; batch?: string; contact?: string; language: "en" | "ur";
}): Promise<string> {
  return db.transaction(async (tx) => {
    await tx.query("set local role anon");
    return (await tx.query<{ ref: string }>("select public.guest_complaint($1, $2, $3, $4, $5, $6, $7) as ref",
      [input.branchId, input.tags, input.description, input.possibleHarm, input.batch ?? null, input.contact ?? null, input.language])).rows[0]!.ref;
  });
}
