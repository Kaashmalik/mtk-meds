import { NextResponse } from "next/server";
import { recordHeartbeat } from "@mtk/server";
import { getDb, requireUser } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Till check-in: version, queue size, oldest pending bill, rejected count, free storage. */
export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const b = (await request.json()) as Record<string, unknown>;
  const int = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : 0);
  try {
    await recordHeartbeat(await getDb(), user.userId, {
      deviceId: user.deviceId,
      appVersion: typeof b.appVersion === "string" ? b.appVersion.slice(0, 40) : "unknown",
      pendingCount: int(b.pendingCount),
      oldestPendingAt: typeof b.oldestPendingAt === "string" ? b.oldestPendingAt : null,
      rejectedCount: int(b.rejectedCount),
      storageFreeMb: Number.isSafeInteger(b.storageFreeMb) ? (b.storageFreeMb as number) : null,
      inpP75Ms: Number.isSafeInteger(b.inpP75Ms) && (b.inpP75Ms as number) >= 0 && (b.inpP75Ms as number) <= 60_000 ? (b.inpP75Ms as number) : null,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 403 });
  }
}
