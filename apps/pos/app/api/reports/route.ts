import { NextResponse } from "next/server";
import { grossProfit } from "@mtk/server";
import { getDb, requireUser } from "@/lib/server";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!DATE.test(from) || !DATE.test(to) || from > to) return NextResponse.json({ error: "from/to must be YYYY-MM-DD" }, { status: 400 });
  try {
    return NextResponse.json(await grossProfit(await getDb(), user.userId, user.tenantId, from, to));
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 403 });
  }
}
