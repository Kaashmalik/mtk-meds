import { NextResponse } from "next/server";
import { createCustomer, listCustomers } from "@mtk/server";
import { getDb, requireUser } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  return NextResponse.json({ customers: await listCustomers(await getDb(), user.userId, user.tenantId) });
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const body = (await request.json()) as { name?: string; phone?: string; limit?: number };
  const name = body.name?.trim();
  if (!name || name.length > 120) return NextResponse.json({ error: "name is required" }, { status: 400 });
  const limit = Number.isSafeInteger(body.limit) && (body.limit ?? 0) >= 0 ? body.limit! : 0;
  try {
    const id = await createCustomer(await getDb(), user.userId, user.tenantId, name, body.phone?.trim() || null, limit);
    return NextResponse.json({ id });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 403 });
  }
}
