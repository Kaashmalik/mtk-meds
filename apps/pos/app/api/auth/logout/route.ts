import { NextResponse } from "next/server";
import { signOut } from "@mtk/server";
import { COOKIE, authApi, authMode, clearSessionCookies } from "@/lib/server";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

/** Sign out: revoke refresh tokens and clear cookies. The till stays enrolled; unsynced bills stay on it. */
export async function POST() {
  const res = NextResponse.json({ ok: true });
  if (authMode() === "supabase") {
    const access = (await cookies()).get(COOKIE.access())?.value;
    if (access) await signOut(authApi(), access);
  }
  clearSessionCookies(res.cookies);
  return res;
}
