import { NextResponse } from "next/server";
import { addBranch, decideStockRequest, dispatchTransfer, listBranches, listStockRequests, listTransfers, receiveTransfer, replenishment, requestStock, sendApprovedRequest } from "@mtk/server";
import { errorResponse } from "@/lib/http";
import { getDb, requireUser } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Branch transfers (online only: both branches must see the same numbers). */
export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const db = await getDb();
  try {
    const [branches, transfers, requests] = await Promise.all([
      listBranches(db, user.userId, user.tenantId), listTransfers(db, user.userId, user.tenantId), listStockRequests(db, user.userId, user.tenantId)]);
    const suggestions = user.role === "owner" && branches.length > 1 ? await replenishment(db, user.userId, user.tenantId) : [];
    return NextResponse.json({ role: user.role, userId: user.userId, branchId: user.branchId, branches, transfers, requests, suggestions });
  } catch (err) { return errorResponse(err, "loading transfers"); }
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const db = await getDb();
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    if (b.action === "dispatch" && typeof b.to === "string" && Array.isArray(b.lines)) {
      const lines = (b.lines as { lotId?: unknown; qty?: unknown }[]).map((l) => ({ lotId: String(l.lotId), qty: Math.trunc(Number(l.qty)) }));
      return NextResponse.json({ ok: true, id: await dispatchTransfer(db, user.userId, user.branchId, b.to, lines, typeof b.note === "string" ? b.note.slice(0, 200) : undefined) });
    }
    if (b.action === "receive" && typeof b.id === "string" && Array.isArray(b.lines)) {
      const lines = (b.lines as { lineId?: unknown; qtyReceived?: unknown; reason?: unknown }[]).map((l) => ({
        lineId: Number(l.lineId), qtyReceived: Math.trunc(Number(l.qtyReceived)), ...(typeof l.reason === "string" ? { reason: l.reason.slice(0, 200) } : {}),
      }));
      return NextResponse.json({ ok: true, status: await receiveTransfer(db, user.userId, b.id, lines) });
    }
    if (b.action === "request" && typeof b.from === "string" && Array.isArray(b.lines)) {
      const lines = (b.lines as { packId?: unknown; qty?: unknown }[]).map((l) => ({ packId: String(l.packId), qty: Math.trunc(Number(l.qty)) }));
      return NextResponse.json({ ok: true, id: await requestStock(db, user.userId, typeof b.to === "string" ? b.to : user.branchId, b.from, lines, typeof b.note === "string" ? b.note.slice(0, 300) : undefined) });
    }
    if (b.action === "decide" && typeof b.id === "string") {
      await decideStockRequest(db, user.userId, b.id, b.approve === true, typeof b.note === "string" ? b.note.slice(0, 300) : undefined);
      return NextResponse.json({ ok: true });
    }
    if (b.action === "sendRequest" && typeof b.id === "string") return NextResponse.json({ ok: true, transferId: await sendApprovedRequest(db, user.userId, b.id) });
    if (b.action === "addBranch" && typeof b.name === "string" && b.name.trim()) {
      return NextResponse.json({ ok: true, id: await addBranch(db, user.userId, user.tenantId, b.name, typeof b.city === "string" ? b.city : "") });
    }
    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  } catch (err) { return errorResponse(err, "transfer"); }
}
