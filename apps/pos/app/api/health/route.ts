import { NextResponse } from "next/server";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";

/**
 * Load-balancer / uptime check: 200 when the app can reach its database, 503 otherwise.
 * Reveals nothing but the app version.
 */
export async function GET() {
  const version = process.env.NEXT_PUBLIC_APP_VERSION ?? null;
  try {
    const db = await getDb();
    await db.query("select 1");
    return NextResponse.json({ ok: true, version }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    console.error("health check failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, version }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
