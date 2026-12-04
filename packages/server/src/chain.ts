import { replenishmentSuggestions, type ReplenishmentRow, type Suggestion } from "@mtk/domain";
import { AuthError } from "./auth";
import { asUser, type Database, type Queryable } from "./db";
import { dispatchTransfer } from "./product";

async function guarded<T>(db: Database, userId: string, fn: (tx: Queryable) => Promise<T>): Promise<T> {
  try {
    return await asUser(db, userId, fn);
  } catch (err) {
    const e = err as { code?: string; message?: string };
    if (e?.code === "42501") throw new AuthError(e.message ?? "not allowed", 403);
    throw err;
  }
}

export const requestStock = (db: Database, userId: string, toBranch: string, fromBranch: string, lines: { packId: string; qty: number }[], note?: string) =>
  guarded(db, userId, async (tx) => (await tx.query<{ id: string }>("select public.request_stock($1, $2, $3::jsonb, $4) as id",
    [toBranch, fromBranch, JSON.stringify(lines), note ?? null])).rows[0]!.id);
export const decideStockRequest = (db: Database, ownerId: string, id: string, approve: boolean, note?: string) =>
  guarded(db, ownerId, (tx) => tx.query("select public.decide_stock_request($1, $2, $3)", [id, approve, note ?? null]));
export const fulfilStockRequest = (db: Database, userId: string, id: string, transferId: string) =>
  guarded(db, userId, (tx) => tx.query("select public.fulfil_stock_request($1, $2)", [id, transferId]));

export interface StockRequestView {
  id: string; toBranch: string; fromBranch: string; status: string; lines: { packId: string; qty: number; brand?: string }[];
  note: string | null; requestedBy: string; decisionNote: string | null; createdAt: string;
}
export async function listStockRequests(db: Database, userId: string, tenantId: string): Promise<StockRequestView[]> {
  return guarded(db, userId, async (tx) => (await tx.query<Record<string, unknown>>(
    `select r.*, (select json_agg(json_build_object('packId', l->>'packId', 'qty', (l->>'qty')::bigint, 'brand', p.brand || ' ' || i.strength))
                    from jsonb_array_elements(r.lines) l join public.trade_packs p on p.id = (l->>'packId')::uuid
                    join public.medicine_identities i on i.id = p.identity_id) as named
       from public.stock_requests r where r.tenant_id = $1 order by r.created_at desc limit 50`, [tenantId])).rows.map((r) => ({
    id: r.id as string, toBranch: r.to_branch as string, fromBranch: r.from_branch as string, status: r.status as string,
    lines: (r.named as StockRequestView["lines"]) ?? [], note: (r.note as string | null) ?? null, requestedBy: r.requested_by as string,
    decisionNote: (r.decision_note as string | null) ?? null, createdAt: new Date(r.created_at as string).toISOString(),
  })));
}

/** Replenishment suggestions across the pharmacy's branches (head-office view). */
export async function replenishment(db: Database, userId: string, tenantId: string): Promise<Suggestion[]> {
  const rows = await guarded(db, userId, async (tx) => (await tx.query<Record<string, string>>(
    "select branch_id, pack_id, brand, strength, on_hand, sold_28d from public.replenishment_inputs where tenant_id = $1", [tenantId])).rows);
  return replenishmentSuggestions(rows.map((r): ReplenishmentRow => ({
    branchId: r.branch_id!, packId: r.pack_id!, brand: r.brand!, strength: r.strength!, onHand: Number(r.on_hand), sold28d: Number(r.sold_28d),
  })));
}

/**
 * Send an approved request: picks batches first-expiry-first (eligible, unexpired)
 * at the sending branch, dispatches one transfer and links it to the request.
 */
export async function sendApprovedRequest(db: Database, userId: string, requestId: string): Promise<string> {
  const req = (await guarded(db, userId, async (tx) => (await tx.query<{ from_branch: string; to_branch: string; status: string; lines: { packId: string; qty: number }[] }>(
    "select from_branch, to_branch, status, lines from public.stock_requests where id = $1", [requestId])).rows[0]));
  if (!req) throw new AuthError("request not found", 403);
  if (req.status !== "approved") throw new Error("only an approved request can be sent");
  const picks: { lotId: string; qty: number }[] = [];
  for (const line of req.lines) {
    let need = Number(line.qty);
    const lots = await guarded(db, userId, async (tx) => (await tx.query<{ lot_id: string; on_hand: string }>(
      `select lot_id, on_hand from public.lot_balances where branch_id = $1 and pack_id = $2 and status = 'eligible'
          and expiry >= (now() at time zone 'Asia/Karachi')::date and on_hand > 0 order by expiry, lot_id`, [req.from_branch, line.packId])).rows);
    for (const l of lots) {
      if (need <= 0) break;
      const take = Math.min(need, Number(l.on_hand));
      picks.push({ lotId: l.lot_id, qty: take });
      need -= take;
    }
    if (need > 0) throw new Error("not enough stock at the sending branch for this request");
  }
  const transferId = await dispatchTransfer(db, userId, req.from_branch, req.to_branch, picks, `stock request ${requestId.slice(0, 8)}`);
  await fulfilStockRequest(db, userId, requestId, transferId);
  return transferId;
}
