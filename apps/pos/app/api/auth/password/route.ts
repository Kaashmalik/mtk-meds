import { NextResponse } from "next/server";
import { AuthError, updatePassword } from "@mtk/server";
import { throttleSignIn } from "@/lib/ratelimit";
import { authApi, authMode } from "@/lib/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/**
 * Set a password from an invitation or reset link. The page reads the one-time access
 * token from the link's #fragment (never sent to servers or logs) and posts it here once.
 * No session cookie is set: the person then signs in normally (on their till, or in /admin).
 */
export async function POST(request: Request) {
  if (authMode() !== "supabase") return NextResponse.json({ error: "not used in demo mode" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { accessToken?: unknown; password?: unknown } | null;
  const token = typeof body?.accessToken === "string" ? body.accessToken : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) || token.length > 4096) return NextResponse.json({ error: "this link is not valid; ask for a new one" }, { status: 400 });
  const limited = throttleSignIn(request, "password", token.slice(-32));
  if (limited) return limited;
  try {
    await updatePassword(authApi(), token, password);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: 400 });
    log.error("set password failed", err);
    return NextResponse.json({ error: "could not save the password right now" }, { status: 503 });
  }
}
