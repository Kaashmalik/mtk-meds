import { KHATA_REMINDER_INTERVAL_DAYS, khataReminderText, sha256Hex, verifyWebhook } from "@mtk/domain";
import { AuthError } from "./auth";
import { asUser, type Database, type Queryable } from "./db";
import { applyMarketPaymentEvent } from "./marketplace";

async function guarded<T>(db: Database, userId: string, fn: (tx: Queryable) => Promise<T>): Promise<T> {
  try {
    return await asUser(db, userId, fn);
  } catch (err) {
    const e = err as { code?: string; message?: string };
    if (e?.code === "42501") throw new AuthError(e.message ?? "not allowed", 403);
    throw err;
  }
}

// ---------------------------------------------------------------- branch transfers

export interface TransferLineIn { lotId: string; qty: number }
export interface ReceiveLineIn { lineId: number; qtyReceived: number; reason?: string }

export const dispatchTransfer = (db: Database, userId: string, fromBranch: string, toBranch: string, lines: TransferLineIn[], note?: string) =>
  guarded(db, userId, async (tx) => (await tx.query<{ id: string }>("select public.dispatch_transfer($1, $2, $3::jsonb, $4) as id",
    [fromBranch, toBranch, JSON.stringify(lines), note ?? null])).rows[0]!.id);

export const receiveTransfer = (db: Database, userId: string, transferId: string, lines: ReceiveLineIn[]) =>
  guarded(db, userId, async (tx) => (await tx.query<{ s: string }>("select public.receive_transfer($1, $2::jsonb) as s",
    [transferId, JSON.stringify(lines)])).rows[0]!.s);

export interface TransferView {
  id: string; fromBranch: string; fromName: string; toBranch: string; toName: string; status: string; dispatchedAt: string; note: string | null;
  lines: { id: number; brand: string; strength: string; batch: string; expiry: string; qtySent: number; qtyReceived: number | null; shortageReason: string | null }[];
}

export async function listTransfers(db: Database, userId: string, tenantId: string): Promise<TransferView[]> {
  return guarded(db, userId, async (tx) => (await tx.query<Record<string, unknown>>(
    `select t.id, t.from_branch, fb.name as from_name, t.to_branch, tb.name as to_name, t.status, t.dispatched_at, t.note,
            json_agg(json_build_object('id', l.id, 'brand', p.brand, 'strength', i.strength, 'batch', lo.batch, 'expiry', lo.expiry::text,
                     'qtySent', l.qty_sent, 'qtyReceived', l.qty_received, 'shortageReason', l.shortage_reason) order by l.id) as lines
       from public.transfers t
       join public.branches fb on fb.id = t.from_branch join public.branches tb on tb.id = t.to_branch
       join public.transfer_lines l on l.transfer_id = t.id join public.lots lo on lo.id = l.source_lot_id
       join public.trade_packs p on p.id = lo.pack_id join public.medicine_identities i on i.id = p.identity_id
      where t.tenant_id = $1 group by t.id, fb.name, tb.name order by t.dispatched_at desc limit 50`, [tenantId])).rows.map((r) => ({
    id: r.id as string, fromBranch: r.from_branch as string, fromName: r.from_name as string, toBranch: r.to_branch as string,
    toName: r.to_name as string, status: r.status as string, dispatchedAt: new Date(r.dispatched_at as string).toISOString(),
    note: (r.note as string | null) ?? null, lines: r.lines as TransferView["lines"],
  })));
}

export async function listBranches(db: Database, userId: string, tenantId: string): Promise<{ id: string; name: string; city: string | null }[]> {
  return guarded(db, userId, async (tx) => (await tx.query<{ id: string; name: string; city: string | null }>(
    "select id, name, city from public.branches where tenant_id = $1 order by created_at", [tenantId])).rows);
}

export const addBranch = (db: Database, ownerId: string, tenantId: string, name: string, city: string) =>
  guarded(db, ownerId, async (tx) => (await tx.query<{ id: string }>(
    "insert into public.branches (tenant_id, name, city) values ($1, $2, nullif($3, '')) returning id", [tenantId, name.trim().slice(0, 80), city.trim().slice(0, 60)])).rows[0]!.id);

// ---------------------------------------------------------------- aliases

export const suggestAlias = (db: Database, userId: string, packId: string, alias: string) =>
  guarded(db, userId, (tx) => tx.query("select public.suggest_alias($1, $2)", [packId, alias]));
export const reviewAlias = (db: Database, adminId: string, id: number, approve: boolean) =>
  guarded(db, adminId, (tx) => tx.query("select public.review_alias($1, $2)", [id, approve]));
export async function pendingAliases(db: Database, adminId: string) {
  return guarded(db, adminId, async (tx) => (await tx.query<{ id: number; alias: string; brand: string; strength: string; created_at: string }>(
    `select a.id, a.alias, p.brand, i.strength, a.created_at from public.alias_suggestions a
       join public.trade_packs p on p.id = a.pack_id join public.medicine_identities i on i.id = p.identity_id
      where a.status = 'pending' order by a.created_at limit 100`)).rows);
}

// ---------------------------------------------------------------- look-alike (LASA) list

export interface LasaRow { name: string; display: string; group: string }
/** The curated look-alike list, grouped (everyone signed in may read it; tills cache it offline). */
export async function listLasa(db: Database, userId: string): Promise<LasaRow[]> {
  return guarded(db, userId, async (tx) => (await tx.query<LasaRow>(
    `select name, display, grp as "group" from public.lasa_entries order by grp, name`)).rows);
}
/** Add a name or correct its Tall Man form (steward, audited). Removal is a two-person request: `safety.lasa_remove`. */
export const saveLasa = (db: Database, adminId: string, name: string, display: string, group: string, reason: string) =>
  guarded(db, adminId, (tx) => tx.query("select public.lasa_save($1, $2, $3, $4)", [name, display, group, reason]));

// ---------------------------------------------------------------- khata reminders

export interface KhataReminder { customerId: string; name: string; phone: string; balancePaisa: number; text: { romanUrdu: string; english: string } }
export type SmsSender = (to: string, text: string) => Promise<void>;

/** Customers owing money, with a phone, not reminded in the last 7 days. */
export async function dueKhataReminders(db: Database, userId: string, tenantId: string): Promise<KhataReminder[]> {
  return guarded(db, userId, async (tx) => {
    // Who owes money is for the owner and pharmacist, not every cashier.
    const allowed = (await tx.query<{ ok: boolean }>("select app.has_role($1, array['owner', 'pharmacist']) as ok", [tenantId])).rows[0]?.ok;
    if (!allowed) throw new AuthError("only the owner or pharmacist manages khata reminders", 403);
    const pharmacy = (await tx.query<{ name: string }>("select name from public.tenants where id = $1", [tenantId])).rows[0]?.name ?? "";
    const rows = (await tx.query<{ customer_id: string; name: string; phone: string; balance_paisa: string }>(
      `select b.customer_id, b.name, b.phone, b.balance_paisa from public.customer_balances b
        where b.tenant_id = $1 and b.balance_paisa > 0 and b.phone is not null
          and not exists (select 1 from public.khata_reminders r where r.customer_id = b.customer_id
                           and r.sent_at > now() - make_interval(days => $2))
        order by b.balance_paisa desc limit 200`, [tenantId, KHATA_REMINDER_INTERVAL_DAYS])).rows;
    return rows.map((r) => ({
      customerId: r.customer_id, name: r.name, phone: r.phone, balancePaisa: Number(r.balance_paisa),
      text: khataReminderText({ customerName: r.name, pharmacy, balancePaisa: Number(r.balance_paisa) }),
    }));
  });
}

/** Send by SMS where a gateway is configured, otherwise record an in-app reminder for the counter to hand over. */
export async function sendKhataReminders(db: Database, userId: string, tenantId: string, sms?: SmsSender): Promise<{ sent: number; failed: number }> {
  const due = await dueKhataReminders(db, userId, tenantId);
  let sent = 0;
  let failed = 0;
  for (const r of due) {
    let channel: "sms" | "in_app" = "in_app";
    if (sms) {
      try { await sms(r.phone, r.text.romanUrdu); channel = "sms"; } catch { failed++; continue; }
    }
    await guarded(db, userId, (tx) => tx.query(
      "insert into public.khata_reminders (tenant_id, customer_id, balance_paisa, channel, sent_by) values ($1, $2, $3, $4, auth.uid())",
      [tenantId, r.customerId, r.balancePaisa, channel]));
    sent++;
  }
  return { sent, failed };
}

// ---------------------------------------------------------------- payment provider webhooks

export interface PaymentEvent { id: string; kind: string; tenantId?: string; amountPaisa?: number; reference?: string; paymentRef?: string }
export type WebhookOutcome = "applied" | "duplicate" | "ignored" | "bad_signature";

/**
 * Verified, deduplicated provider event (trusted server). A "qr.paid" event marks
 * the dynamic-QR tender of that sale as verified. Unknown kinds are stored and ignored.
 */
export async function handlePaymentWebhook(
  db: Database, provider: string, secret: string, headers: { timestamp: string; signature: string }, rawBody: string, now = new Date(),
): Promise<WebhookOutcome> {
  if (!(await verifyWebhook(secret, headers.timestamp, rawBody, headers.signature, now))) return "bad_signature";
  let ev: PaymentEvent;
  try { ev = JSON.parse(rawBody) as PaymentEvent; } catch { return "ignored"; }
  if (typeof ev.id !== "string" || typeof ev.kind !== "string") return "ignored";
  return db.transaction(async (tx) => {
    const fresh = (await tx.query(
      `insert into public.payment_events (provider, event_id, tenant_id, kind, amount_paisa, reference, payload_hash)
       values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing returning event_id`,
      [provider, ev.id, ev.tenantId ?? null, ev.kind, ev.amountPaisa ?? null, ev.reference ?? null, await sha256Hex(rawBody)])).rows.length === 1;
    if (!fresh) return "duplicate";
    if (ev.kind === "qr.paid" && ev.reference && ev.tenantId && Number.isSafeInteger(ev.amountPaisa) && (ev.amountPaisa ?? 0) > 0) {
      const n = (await tx.query(
        `insert into public.qr_verifications (tenant_id, sale_op_id, amount_paisa, verified_by)
         select s.tenant_id, s.op_id, $3, null from public.sales s where s.op_id = $1::uuid and s.tenant_id = $2::uuid
         returning id`, [ev.reference, ev.tenantId, ev.amountPaisa])).rows.length;
      return n === 1 ? "applied" : "ignored";
    }
    if (ev.kind.startsWith("market.")) return (await applyMarketPaymentEvent(tx, provider, ev)) ? "applied" : "ignored";
    return "ignored";
  });
}

// ---------------------------------------------------------------- owner companion and onboarding

export interface OwnerDigest {
  today: { sales: number; totalPaisa: number };
  yesterday: { sales: number; totalPaisa: number };
  attention: { stockExceptions: number; reviewQueue: number; seriousComplaints: number; countsToApprove: number; expiringIn30Days: number; unsyncedBills: number };
  khataOutstandingPaisa: number;
  /** Last 30 days including today, oldest first, zero-filled (Asia/Karachi days). */
  trend: { day: string; sales: number; totalPaisa: number }[];
  /** The 30 days before `trend`, for "vs last month". */
  previous30Paisa: number;
  /** Last 12 calendar months including this one, oldest first. */
  monthly: { month: string; totalPaisa: number }[];
  /** Best sellers over the last 30 days by sales value. */
  topMedicines: { name: string; strength: string; bills: number; totalPaisa: number; daily: number[] }[];
  /** Newest first: sales and goods received. */
  recent: { kind: "sale" | "receipt"; at: string; amountPaisa: number; label: string }[];
  /** Packs with an offer: in stock, low (under 20 base units), out. Expired and held lots do not count. */
  stock: { inStock: number; low: number; out: number };
}

/** Units below this count as "low" on the owner dashboard (no per-item reorder levels yet). */
export const LOW_STOCK_UNITS = 20;

/** Today at a glance for the owner's phone (morning digest uses the same numbers). */
export async function ownerDigest(db: Database, userId: string, tenantId: string): Promise<OwnerDigest> {
  return guarded(db, userId, async (tx) => {
    const one = async (sql: string) => (await tx.query<Record<string, string>>(sql, [tenantId])).rows[0]!;
    const day = (offset: number) => `(now() at time zone 'Asia/Karachi')::date - ${offset}`;
    const sales = async (offset: number) => {
      const r = await one(`select count(*) as n, coalesce(sum(total_paisa), 0) as t from public.sales
                           where tenant_id = $1 and (sold_at at time zone 'Asia/Karachi')::date = ${day(offset)}`);
      return { sales: Number(r.n), totalPaisa: Number(r.t) };
    };
    const a = await one(`select
      (select count(*) from public.stock_exceptions where tenant_id = $1 and status = 'open') as se,
      (select count(*) from public.operation_conflicts where tenant_id = $1 and status = 'open') as rq,
      (select count(*) from public.complaints where tenant_id = $1 and severity in ('critical', 'high') and state not in ('resolved', 'closed')) as sc,
      (select count(*) from public.stock_counts where tenant_id = $1 and status = 'pending') as ca,
      (select count(*) from public.lot_balances where tenant_id = $1 and on_hand > 0 and status = 'eligible'
          and expiry between ${day(0)} and ${day(0)} + 30) as ex,
      (select coalesce(sum(pending_count), 0) from public.devices where tenant_id = $1 and revoked_at is null) as ub,
      (select coalesce(sum(balance_paisa), 0) from public.customer_balances where tenant_id = $1 and balance_paisa > 0) as kh`);
    return {
      today: await sales(0), yesterday: await sales(1),
      attention: { stockExceptions: Number(a.se), reviewQueue: Number(a.rq), seriousComplaints: Number(a.sc), countsToApprove: Number(a.ca),
        expiringIn30Days: Number(a.ex), unsyncedBills: Number(a.ub) },
      khataOutstandingPaisa: Number(a.kh),
      ...(await dashboardExtras(tx, tenantId)),
    };
  });
}

type Tx = { query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> };

/** Charts and lists for the owner dashboard. Runs inside the caller's RLS-guarded transaction. */
async function dashboardExtras(tx: Tx, tenantId: string): Promise<Pick<OwnerDigest, "trend" | "previous30Paisa" | "monthly" | "topMedicines" | "recent" | "stock">> {
  const today = "(now() at time zone 'Asia/Karachi')::date";
  const localDay = "(s.sold_at at time zone 'Asia/Karachi')::date";
  // Bounds on the raw column too, passed as plain parameters: comparing a column with a constant is leakproof,
  // so Postgres applies it BEFORE the per-row RLS check, and the policy runs on the window only, not on every
  // sale ever made. (An expression with `at time zone` is not leakproof and would be checked after RLS.)
  const b = (await tx.query<{ d29: string; d59: string; m11: string }>(
    `select (${today} - 29)::timestamp at time zone 'Asia/Karachi' as d29, (${today} - 59)::timestamp at time zone 'Asia/Karachi' as d59,
            (date_trunc('month', ${today}) - interval '11 months')::timestamp at time zone 'Asia/Karachi' as m11`)).rows[0]!;
  const trend = (await tx.query<{ day: string; n: string; t: string }>(
    `select to_char(d, 'YYYY-MM-DD') as day, count(s.id) as n, coalesce(sum(s.total_paisa), 0) as t
       from generate_series(${today} - 29, ${today}, interval '1 day') d
       left join public.sales s on s.tenant_id = $1 and s.sold_at >= $2::timestamptz and ${localDay} = d::date
      group by d order by d`, [tenantId, b.d29])).rows.map((r) => ({ day: r.day, sales: Number(r.n), totalPaisa: Number(r.t) }));
  const prev = (await tx.query<{ t: string }>(
    `select coalesce(sum(total_paisa), 0) as t from public.sales s
      where s.tenant_id = $1 and s.sold_at >= $2::timestamptz and s.sold_at < $3::timestamptz and ${localDay} between ${today} - 59 and ${today} - 30`, [tenantId, b.d59, b.d29])).rows[0]!;
  const monthly = (await tx.query<{ m: string; t: string }>(
    `select to_char(m, 'YYYY-MM') as m, coalesce(sum(s.total_paisa), 0) as t
       from generate_series(date_trunc('month', ${today}) - interval '11 months', date_trunc('month', ${today}), interval '1 month') m
       left join public.sales s on s.tenant_id = $1
                                and s.sold_at >= $2::timestamptz
                                and date_trunc('month', ${localDay}) = m
      group by m order by m`, [tenantId, b.m11])).rows.map((r) => ({ month: r.m, totalPaisa: Number(r.t) }));
  const top = (await tx.query<{ name: string; strength: string; bills: string; t: string; daily: number[] }>(
    `with l as (
       select s.id, ${localDay} as day, l ->> 'packId' as pack, l -> 'snapshot' ->> 'name' as name,
              coalesce(l -> 'snapshot' ->> 'strength', '') as strength, coalesce((l ->> 'net')::bigint, 0) as net
         from public.sales s, jsonb_array_elements(s.lines) l
        where s.tenant_id = $1 and s.sold_at >= $2::timestamptz and ${localDay} > ${today} - 30),
     top as (
       select name, strength, count(distinct id) as bills, sum(net) as t
         from l where name is not null group by name, strength order by t desc limit 5),
     per_day as (
       select l.name, l.strength, l.day, sum(l.net) as net
         from l join top using (name, strength) group by l.name, l.strength, l.day)
     -- One pass over the lines, then zero-fill 30 days per top medicine (not a rescan per day).
     select top.name, top.strength, top.bills, top.t,
            array_agg(coalesce(p.net, 0)::float8 order by d) as daily
       from top
       cross join generate_series(${today} - 29, ${today}, interval '1 day') d
       left join per_day p on p.name = top.name and p.strength = top.strength and p.day = d::date
      group by top.name, top.strength, top.bills, top.t
      order by top.t desc`, [tenantId, b.d29])).rows
    .map((r) => ({ name: r.name, strength: r.strength, bills: Number(r.bills), totalPaisa: Number(r.t), daily: r.daily.map(Number) }));
  const recent = (await tx.query<{ kind: "sale" | "receipt"; at: string; amount: string; label: string }>(
    `(select 'sale' as kind, s.sold_at as at, s.total_paisa as amount,
             jsonb_array_length(s.lines)::text || case when jsonb_array_length(s.lines) = 1 then ' item' else ' items' end as label
        from public.sales s where s.tenant_id = $1 order by s.sold_at desc limit 6)
     union all
     (select 'receipt', g.received_at, g.invoice_total_paisa, coalesce(sp.name, 'Supplier') || ' · invoice ' || g.invoice_no
        from public.goods_receipts g left join public.suppliers sp on sp.id = g.supplier_id
       where g.tenant_id = $1 order by g.received_at desc limit 6)
     order by at desc limit 6`, [tenantId])).rows
    .map((r) => ({ kind: r.kind, at: new Date(r.at).toISOString(), amountPaisa: Number(r.amount), label: r.label }));
  const stock = (await tx.query<{ ins: string; low: string; out: string }>(
    `with p as (
       select o.pack_id, coalesce(sum(b.on_hand) filter (where b.status = 'eligible' and b.expiry >= ${today}), 0) as qty
         from public.offers o left join public.lot_balances b on b.pack_id = o.pack_id and b.tenant_id = o.tenant_id and b.branch_id = o.branch_id
        where o.tenant_id = $1 group by o.pack_id)
     select count(*) filter (where qty >= ${LOW_STOCK_UNITS}) as ins, count(*) filter (where qty > 0 and qty < ${LOW_STOCK_UNITS}) as low,
            count(*) filter (where qty <= 0) as out from p`, [tenantId])).rows[0]!;
  return {
    trend, previous30Paisa: Number(prev.t), monthly, topMedicines: top, recent,
    stock: { inStock: Number(stock.ins), low: Number(stock.low), out: Number(stock.out) },
  };
}

export type OnboardingStatus = Record<"licenceVerified" | "branch" | "till" | "tillOnline" | "pharmacist" | "cashier" | "prices" | "openingStock" | "firstSale" | "firstSync" | "shiftClosed", boolean>;
export const onboardingStatus = (db: Database, userId: string, tenantId: string) =>
  guarded(db, userId, async (tx) => (await tx.query<{ s: OnboardingStatus }>("select public.onboarding_status($1) as s", [tenantId])).rows[0]!.s);
