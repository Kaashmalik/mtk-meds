import { NextResponse } from "next/server";
import { AuthError, normaliseEmail, requestPasswordReset } from "@mtk/server";
import { throttleSignIn } from "@/lib/ratelimit";
import { authApi, authMode, passwordLink } from "@/lib/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/**
 * "Forgot password": the auth server e-mails a link to /account/password.
 * The answer is the same whether or not the account exists.
 */
export async function POST(request: Request) {
  if (authMode() !== "supabase") return NextResponse.json({ error: "not used in demo mode" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = normaliseEmail(body?.email);
  if (!email) return NextResponse.json({ error: "enter a valid e-mail address" }, { status: 400 });
  const limited = throttleSignIn(request, "recover", email);
  if (limited) return limited;
  try {
    await requestPasswordReset(authApi(), email, passwordLink());
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: 429 });
    log.error("password reset request failed", err);
    return NextResponse.json({ error: "could not send the e-mail right now; try again later" }, { status: 503 });
  }
  return NextResponse.json({ ok: true, message: "If this e-mail has an account, a link to set a new password is on its way." });
}
