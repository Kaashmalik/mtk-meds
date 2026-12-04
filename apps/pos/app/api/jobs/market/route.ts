import { NextResponse } from "next/server";
import { sweepMarketReservations, trackedJob } from "@mtk/server";
import { jobAuthorised } from "@/lib/jobs";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Every 5 minutes: release expired marketplace holds and expire their orders. Idempotent. */
export async function POST(request: Request) {
  if (!jobAuthorised(request)) return NextResponse.json({ error: "not allowed" }, { status: 401 });
  const db = await getDb();
  try { return NextResponse.json({ expired: await trackedJob(db, "market_sweep", () => sweepMarketReservations(db)) }); }
  catch (err) { console.error("market sweep failed", err); return NextResponse.json({ error: "job failed" }, { status: 500 }); }
}
