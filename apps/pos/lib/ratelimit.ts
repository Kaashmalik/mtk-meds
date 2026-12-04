import "server-only";
import { NextResponse } from "next/server";
import { RateLimiter } from "@mtk/domain";

/**
 * Sign-in throttling per client address AND per account, so one address cannot
 * try many accounts and many addresses cannot hammer one account. In-memory per
 * server instance; the auth server applies its own limits as well.
 */
const perIp = new RateLimiter(30, 10 * 60_000);
const perAccount = new RateLimiter(8, 10 * 60_000);

function clientIp(request: Request): string {
  // Behind the platform proxy the first X-Forwarded-For hop is the client.
  return (request.headers.get("x-forwarded-for")?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "local").trim().slice(0, 64);
}

/** Returns a 429 response when over the limit, otherwise null. */
export function throttleSignIn(request: Request, scope: string, account: string): NextResponse | null {
  const ipKey = `${scope}|ip|${clientIp(request)}`;
  const accKey = `${scope}|acct|${account.toLowerCase()}`;
  const okIp = perIp.attempt(ipKey);
  const okAcc = account ? perAccount.attempt(accKey) : true;
  if (okIp && okAcc) return null;
  const retry = Math.max(okIp ? 0 : perIp.retryAfterSeconds(ipKey), okAcc ? 0 : perAccount.retryAfterSeconds(accKey));
  return NextResponse.json({ error: "too many attempts, wait a few minutes and try again" }, { status: 429, headers: { "retry-after": String(retry) } });
}
