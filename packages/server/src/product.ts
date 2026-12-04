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
}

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
    };
  });
}

export type OnboardingStatus = Record<"licenceVerified" | "branch" | "till" | "tillOnline" | "pharmacist" | "cashier" | "prices" | "openingStock" | "firstSale" | "firstSync" | "shiftClosed", boolean>;
export const onboardingStatus = (db: Database, userId: string, tenantId: string) =>
  guarded(db, userId, async (tx) => (await tx.query<{ s: OnboardingStatus }>("select public.onboarding_status($1) as s", [tenantId])).rows[0]!.s);
