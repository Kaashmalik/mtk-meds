import { asUser, type Database } from "./db";

/** Back-office reads and named-person decisions. All run as the user, under RLS. */

export interface CustomerBalance { id: string; name: string; phone: string | null; limit: number; balance: number }
export interface Supplier { id: string; name: string }

export async function listCustomers(db: Database, userId: string, tenantId: string): Promise<CustomerBalance[]> {
  return asUser(db, userId, async (tx) => (await tx.query<{ customer_id: string; name: string; phone: string | null; credit_limit_paisa: string; balance_paisa: string }>(
    "select customer_id, name, phone, credit_limit_paisa, balance_paisa from public.customer_balances where tenant_id = $1 order by name", [tenantId],
  )).rows.map((r) => ({ id: r.customer_id, name: r.name, phone: r.phone, limit: Number(r.credit_limit_paisa), balance: Number(r.balance_paisa) })));
}

export async function createCustomer(db: Database, userId: string, tenantId: string, name: string, phone: string | null, limit: number): Promise<string> {
  return asUser(db, userId, async (tx) => (await tx.query<{ id: string }>(
    "insert into public.customers (tenant_id, name, phone, credit_limit_paisa) values ($1, $2, $3, $4) returning id", [tenantId, name, phone, limit],
  )).rows[0]!.id);
}

export async function listSuppliers(db: Database, userId: string, tenantId: string): Promise<Supplier[]> {
  return asUser(db, userId, async (tx) => (await tx.query<Supplier>(
    "select id, name from public.suppliers where tenant_id = $1 and active order by name", [tenantId])).rows);
}

export interface PendingCount { id: string; batch: string; brand: string; expected: number; counted: number; difference: number; countedBy: string }

export async function listPendingCounts(db: Database, userId: string, tenantId: string): Promise<PendingCount[]> {
  return asUser(db, userId, async (tx) => (await tx.query<{ id: string; batch: string; brand: string; expected: string; counted: string; difference: string; counted_by: string }>(
    `select c.id, l.batch, p.brand, c.expected, c.counted, c.difference, c.counted_by
       from public.stock_counts c join public.lots l on l.id = c.lot_id join public.trade_packs p on p.id = l.pack_id
      where c.tenant_id = $1 and c.status = 'pending' order by c.created_at`, [tenantId],
  )).rows.map((r) => ({ id: r.id, batch: r.batch, brand: r.brand, expected: Number(r.expected), counted: Number(r.counted), difference: Number(r.difference), countedBy: r.counted_by })));
}

export async function decideCount(db: Database, userId: string, countId: string, approve: boolean): Promise<void> {
  await asUser(db, userId, (tx) => tx.query("select public.decide_count($1, $2)", [countId, approve]));
}

export interface ComplaintRow { id: string; caseRef: string; severity: string; state: string; tags: string[]; description: string; createdAt: string }

export async function listComplaints(db: Database, userId: string, tenantId: string): Promise<ComplaintRow[]> {
  return asUser(db, userId, async (tx) => (await tx.query<{ id: string; case_ref: string; severity: string; state: string; tags: string[]; description: string; created_at: string }>(
    `select id, case_ref, severity, state, tags, description, created_at::text from public.complaints where tenant_id = $1
      order by case severity when 'critical' then 0 when 'high' then 1 else 2 end, created_at`, [tenantId],
  )).rows.map((r) => ({ id: r.id, caseRef: r.case_ref, severity: r.severity, state: r.state, tags: r.tags, description: r.description, createdAt: r.created_at })));
}

export async function setComplaintState(db: Database, userId: string, caseId: string, state: string, note: string): Promise<void> {
  await asUser(db, userId, (tx) => tx.query("select public.set_complaint_state($1, $2, $3)", [caseId, state, note]));
}

export interface ExceptionRow { id: number; kind: string; quantity: number; brand: string | null; createdAt: string }

export async function listStockExceptions(db: Database, userId: string, tenantId: string): Promise<ExceptionRow[]> {
  return asUser(db, userId, async (tx) => (await tx.query<{ id: number; kind: string; quantity: string; brand: string | null; created_at: string }>(
    `select e.id, e.kind, e.quantity, p.brand, e.created_at::text from public.stock_exceptions e
       left join public.trade_packs p on p.id = e.pack_id where e.tenant_id = $1 and e.status = 'open' order by e.created_at`, [tenantId],
  )).rows.map((r) => ({ id: Number(r.id), kind: r.kind, quantity: Number(r.quantity), brand: r.brand, createdAt: r.created_at })));
}
