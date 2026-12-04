import { NextResponse } from "next/server";
import { authMode } from "@/lib/server";

export const dynamic = "force-dynamic";

/** DEV ONLY: switch the demo user's role. Refused unless demo auth is active. */
export async function POST(request: Request) {
  if (authMode() !== "demo") return NextResponse.json({ error: "not available" }, { status: 404 });
  const { role } = (await request.json()) as { role?: string };
  if (role !== "cashier" && role !== "pharmacist" && role !== "owner") return NextResponse.json({ error: "bad role" }, { status: 400 });
  const res = NextResponse.json({ role });
  res.cookies.set("mtk_demo_role", role, { httpOnly: true, sameSite: "strict", path: "/" });
  return res;
}
