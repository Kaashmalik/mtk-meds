import { formatPKR, renderTemplate } from "@mtk/domain";
import { AuthError } from "./auth";
import { asUser, type Database, type Queryable } from "./db";
import type { SubscriptionNotice } from "./subscriptions";

/** Billing services (Master §6). Run as the admin; the database enforces roles and writes the audit log. */
async function guarded<T>(db: Database, userId: string, fn: (tx: Queryable) => Promise<T>): Promise<T> {
  try {
    return await asUser(db, userId, fn);
  } catch (err) {
    const e = err as { code?: string; message?: string };
    if (e?.code === "42501") throw new AuthError(e.message ?? "not allowed", 403);
    throw err;
  }
}
const call = async <T = unknown>(db: Database, userId: string, sql: string, params: unknown[]): Promise<T> =>
  guarded(db, userId, async (tx) => (await tx.query<{ r: T }>(`select ${sql} as r`, params)).rows[0]!.r);

export const changePlan = (db: Database, adminId: string, tenantId: string, planId: string, reason: string) =>
  call(db, adminId, "public.admin_change_plan($1, $2, $3)", [tenantId, planId, reason]);
export const setAutoRenew = (db: Database, userId: string, tenantId: string, on: boolean) =>
  call(db, userId, "public.set_auto_renew($1, $2)", [tenantId, on]);
export const issueInvoice = (db: Database, adminId: string, tenantId: string, cycles = 1) =>
  call<string>(db, adminId, "public.issue_invoice($1, $2)", [tenantId, cycles]);
export const payInvoice = (db: Database, adminId: string, invoiceId: string, method: string, reference: string, proofPath: string | null) =>
  call<string>(db, adminId, "public.pay_invoice($1, $2, $3, $4)::text", [invoiceId, method, reference, proofPath]);
export const voidInvoice = (db: Database, adminId: string, invoiceId: string, reason: string) =>
  call(db, adminId, "public.void_invoice($1, $2)", [invoiceId, reason]);
export const issueCreditNote = (db: Database, adminId: string, invoiceId: string, amountPaisa: number, reason: string) =>
  call<string>(db, adminId, "public.issue_credit_note($1, $2, $3)", [invoiceId, amountPaisa, reason]);

export interface BillingSummary {
  mrrPaisa: number; revenueAtRiskPaisa: number; counts: Record<string, number>;
  expiringThisWeek: { tenantId: string; name: string; periodEnd: string }[];
  inGrace: { tenantId: string; name: string; periodEnd: string }[];
  restricted: { tenantId: string; name: string; periodEnd: string }[];
  churnedLast30Days: number; unpaidInvoices: number; failedNoticesLast7Days: number;
}
export const billingSummary = (db: Database, adminId: string) => call<BillingSummary>(db, adminId, "public.admin_billing_summary()", []);

export interface BillingDocument {
  kind: "invoice" | "credit_note" | "receipt"; id: string; number: string; tenantId: string; tenantName: string;
  amountPaisa: number; createdAt: string; status?: string; periodStart?: string; periodEnd?: string; coveredUntil?: string;
  invoiceNumber?: string; reason?: string; planId?: string;
}

/** Invoices, credit notes and receipts visible to this user (owner/accountant: their pharmacy; billing: all). */
export async function listBillingDocuments(db: Database, userId: string, tenantId?: string): Promise<BillingDocument[]> {
  return guarded(db, userId, async (tx) => {
    const where = tenantId ? "where x.tenant_id = $1" : "";
    const p = tenantId ? [tenantId] : [];
    const inv = (await tx.query<Record<string, unknown>>(
      `select x.id, x.number, x.tenant_id, t.name, x.amount_paisa, x.issued_at, x.status, x.period_start::text, x.period_end::text, x.plan_id
         from public.invoices x join public.tenants t on t.id = x.tenant_id ${where} order by x.issued_at desc limit 100`, p)).rows;
    const cn = (await tx.query<Record<string, unknown>>(
      `select x.id, x.number, x.tenant_id, t.name, x.amount_paisa, x.created_at, x.reason, i.number as invoice_number
         from public.credit_notes x join public.invoices i on i.id = x.invoice_id join public.tenants t on t.id = x.tenant_id ${where}
        order by x.created_at desc limit 100`, p)).rows;
    const rc = (await tx.query<Record<string, unknown>>(
      `select x.id, x.number, x.tenant_id, t.name, x.amount_paisa, x.created_at, x.covered_until::text
         from public.receipts x join public.tenants t on t.id = x.tenant_id ${where} order by x.created_at desc limit 100`, p)).rows;
    const iso = (v: unknown) => new Date(v as string).toISOString();
    return [
      ...inv.map((r): BillingDocument => ({ kind: "invoice", id: r.id as string, number: r.number as string, tenantId: r.tenant_id as string, tenantName: r.name as string,
        amountPaisa: Number(r.amount_paisa), createdAt: iso(r.issued_at), status: r.status as string, periodStart: r.period_start as string, periodEnd: r.period_end as string, planId: r.plan_id as string })),
      ...cn.map((r): BillingDocument => ({ kind: "credit_note", id: r.id as string, number: r.number as string, tenantId: r.tenant_id as string, tenantName: r.name as string,
        amountPaisa: Number(r.amount_paisa), createdAt: iso(r.created_at), reason: r.reason as string, invoiceNumber: r.invoice_number as string })),
      ...rc.map((r): BillingDocument => ({ kind: "receipt", id: r.id as string, number: r.number as string, tenantId: r.tenant_id as string, tenantName: r.name as string,
        amountPaisa: Number(r.amount_paisa), createdAt: iso(r.created_at), coveredUntil: r.covered_until as string })),
    ].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  });
}

export interface RenderedNotice { lang: "en" | "ur"; subject: string; body: string }

/**
 * Bilingual text for a subscription notice (trusted server read; templates are
 * admin-only). Contains no medicine or patient data by construction.
 */
export async function renderSubscriptionNotice(db: Database, n: SubscriptionNotice, graceDays = 7): Promise<RenderedNotice[]> {
  const name = (await db.query<{ name: string }>("select name from public.tenants where id = $1", [n.tenantId])).rows[0]?.name ?? "your pharmacy";
  const sellUntil = new Date(Date.parse(`${n.periodEnd}T00:00:00Z`) + graceDays * 86_400_000).toISOString().slice(0, 10);
  const last = (await db.query<{ amount_paisa: string; number: string; covered_until: string }>(
    "select amount_paisa, number, covered_until::text from public.receipts where tenant_id = $1 order by created_at desc limit 1", [n.tenantId])).rows[0];
  const vars: Record<string, string> = {
    pharmacy: name, periodEnd: last && n.stage === "PAID" ? last.covered_until : n.periodEnd, sellUntil,
    ...(last ? { amount: formatPKR(Number(last.amount_paisa)), receipt: last.number } : {}),
  };
  const rows = (await db.query<{ lang: "en" | "ur"; subject: string; body: string }>(
    "select lang, subject, body from public.notice_templates where template = $1 order by lang", [n.template])).rows;
  return rows.map((t) => ({ lang: t.lang, subject: renderTemplate(t.subject, vars), body: renderTemplate(t.body, vars) }));
}

// ---------------------------------------------------------------- in-app notices (owners)

export interface OwnerNotice {
  key: string; stage: string; template: string; sentAt: string; read: boolean;
  /** Rendered text per language; a language is left out if its template cannot be filled (never shown with a blank). */
  text: Partial<Record<"en" | "ur", { subject: string; body: string }>>;
}

/** Template values as stored on the notice (frozen when it was sent). Amounts arrive as paisa. */
function noticeVars(raw: Record<string, unknown> | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw ?? {})) {
    if (k === "amountPaisa") out.amount = formatPKR(Number(v));
    else if (v !== null && v !== undefined) out[k] = String(v);
  }
  return out;
}

/** The pharmacy's in-app subscription notices, newest first (owners only; checked in the database). */
export async function ownerNotices(db: Database, userId: string, tenantId: string): Promise<OwnerNotice[]> {
  const rows = await guarded(db, userId, async (tx) => (await tx.query<{
    key: string; stage: string; template: string; sent_at: string; read_at: string | null;
    vars: Record<string, unknown> | null; texts: Record<string, { subject: string; body: string }>;
  }>("select * from public.owner_notices($1)", [tenantId])).rows);
  return rows.map((r) => {
    const vars = noticeVars(r.vars);
    const text: OwnerNotice["text"] = {};
    for (const lang of ["en", "ur"] as const) {
      const t = r.texts?.[lang];
      if (!t) continue;
      try { text[lang] = { subject: renderTemplate(t.subject, vars), body: renderTemplate(t.body, vars) }; } catch { /* missing value: leave this language out */ }
    }
    return { key: r.key, stage: r.stage, template: r.template, sentAt: new Date(r.sent_at).toISOString(), read: r.read_at !== null, text };
  });
}

export const markNoticesRead = (db: Database, userId: string, tenantId: string) =>
  guarded(db, userId, async (tx) => Number((await tx.query<{ n: number }>("select public.mark_notices_read($1) as n", [tenantId])).rows[0]!.n));
