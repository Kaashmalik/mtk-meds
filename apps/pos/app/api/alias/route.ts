import { NextResponse } from "next/server";
import { normaliseAlias } from "@mtk/domain";
import { suggestAlias } from "@mtk/server";
import { errorResponse } from "@/lib/http";
import { getDb, requireUser } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Best-effort: "staff searched X and picked this pack" becomes an alias suggestion for the catalogue steward. */
export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const b = (await request.json().catch(() => ({}))) as { packId?: unknown; alias?: unknown };
  const alias = typeof b.alias === "string" ? normaliseAlias(b.alias) : null;
  if (typeof b.packId !== "string" || !alias) return NextResponse.json({ ok: false }, { status: 400 });
  try { await suggestAlias(await getDb(), user.userId, b.packId, alias); return NextResponse.json({ ok: true }); } catch (err) { return errorResponse(err, "alias suggestion"); }
}
