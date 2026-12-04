import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { signOut } from "@mtk/server";
import { ADMIN_COOKIE, clearAdminCookies } from "@/lib/admin";
import { authApi, authMode } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  if (authMode() === "supabase") {
    const access = (await cookies()).get(ADMIN_COOKIE.access())?.value;
    if (access) await signOut(authApi(), access);
  }
  clearAdminCookies(res.cookies);
  return res;
}
