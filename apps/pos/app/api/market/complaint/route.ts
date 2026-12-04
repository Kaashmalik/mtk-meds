import { NextResponse } from "next/server";
import { COMPLAINT_TAGS, RateLimiter } from "@mtk/domain";
import { guestComplaint } from "@mtk/server";
import { errorResponse } from "@/lib/http";
import { clientIp, throttleSignIn } from "@/lib/ratelimit";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";

/**
 * Repeat reports about ONE pharmacy from ONE address. Keyed on the pair, never on the branch
 * alone: a branch-wide cap would let someone flood a pharmacy with junk until genuine reports
 * are refused. Reports marked "possible harm" are never refused by this limit.
 */
const perBranchSender = new RateLimiter(5, 10 * 60_000);

/** Public complaint intake (no account). Throttled per address, and per (pharmacy, address). */
export async function POST(request: Request) {
  const limited = throttleSignIn(request, "complaint", "");
  if (limited) return limited;
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const tags = Array.isArray(b.tags) ? (b.tags as unknown[]).filter((t): t is string => typeof t === "string" && (COMPLAINT_TAGS as readonly string[]).includes(t)) : [];
  if (typeof b.branchId !== "string" || !/^[0-9a-f-]{36}$/i.test(b.branchId) || tags.length === 0 || typeof b.description !== "string") {
    return NextResponse.json({ error: "choose the pharmacy, what it is about, and describe the problem" }, { status: 400 });
  }
  if (b.possibleHarm !== true && !perBranchSender.attempt(`complaint|${b.branchId.toLowerCase()}|${clientIp(request)}`)) {
    return NextResponse.json({ error: "you have sent several reports about this pharmacy; please wait a few minutes" }, { status: 429 });
  }
  try {
    const ref = await guestComplaint(await getDb(), {
      branchId: b.branchId, tags, description: b.description.slice(0, 2000), possibleHarm: b.possibleHarm === true,
      ...(typeof b.batch === "string" ? { batch: b.batch } : {}), ...(typeof b.contact === "string" ? { contact: b.contact } : {}),
      language: b.language === "ur" ? "ur" : "en",
    });
    return NextResponse.json({ caseRef: ref });
  } catch (err) { return errorResponse(err, "complaint"); }
}
