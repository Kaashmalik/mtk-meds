import { NextResponse } from "next/server";
import { marketSearch } from "@mtk/server";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Public search: no sign-in, no exact stock numbers, verified sellers only. */
export async function GET(request: Request) {
  const u = new URL(request.url);
  const q = (u.searchParams.get("q") ?? "").trim();
  const lat = Number(u.searchParams.get("lat"));
  const lng = Number(u.searchParams.get("lng"));
  const onlinePayments = process.env.MTK_MARKET_ONLINE_PAYMENTS === "1";
  if (q.length < 2) return NextResponse.json({ hits: [], onlinePayments });
  try {
    return NextResponse.json({ hits: await marketSearch(await getDb(), q, lat, lng), onlinePayments }, { headers: { "cache-control": "no-store" } });
  } catch { return NextResponse.json({ error: "choose your location" }, { status: 400 }); }
}
