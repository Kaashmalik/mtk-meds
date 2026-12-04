import { NextResponse } from "next/server";
import { DEMO_ADMINS } from "@/lib/admin";
import { authMode } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Development only: act as one of the seeded demo admins. */
export async function POST(request: Request) {
  if (authMode() !== "demo") return NextResponse.json({ error: "not found" }, { status: 404 });
  const { admin } = (await request.json()) as { admin?: string };
  if (!admin || !(admin in DEMO_ADMINS)) return NextResponse.json({ error: "unknown admin" }, { status: 400 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set("mtk_demo_admin", admin, { httpOnly: true, sameSite: "strict", path: "/" });
  return res;
}
