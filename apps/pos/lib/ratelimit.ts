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

/**
 * Client address for throttling. The FIRST X-Forwarded-For entry is whatever the client sent
 * (forgeable); each proxy appends the address it saw. So count MTK_TRUSTED_PROXY_HOPS (default 1:
 * one platform proxy/load balancer in front of the app) from the RIGHT. Set it to 0 when the app is
 * exposed directly, so forwarded headers are ignored.
 */
export function clientIp(request: Request): string {
  const hops = Math.max(0, Math.min(5, Number(process.env.MTK_TRUSTED_PROXY_HOPS ?? 1) || 0));
  if (hops === 0) return "direct";
  const chain = (request.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const ip = chain.length >= hops ? chain[chain.length - hops] : (request.headers.get("x-real-ip") ?? chain[0]);
  return (ip ?? "local").slice(0, 64);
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
