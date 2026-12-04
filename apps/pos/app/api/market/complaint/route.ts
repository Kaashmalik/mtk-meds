import { NextResponse } from "next/server";
import { COMPLAINT_TAGS } from "@mtk/domain";
import { guestComplaint } from "@mtk/server";
import { errorResponse } from "@/lib/http";
import { throttleSignIn } from "@/lib/ratelimit";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Public complaint intake (no account). Throttled per address. */
export async function POST(request: Request) {
  const limited = throttleSignIn(request, "complaint", "");
  if (limited) return limited;
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const tags = Array.isArray(b.tags) ? (b.tags as unknown[]).filter((t): t is string => typeof t === "string" && (COMPLAINT_TAGS as readonly string[]).includes(t)) : [];
  if (typeof b.branchId !== "string" || !/^[0-9a-f-]{36}$/i.test(b.branchId) || tags.length === 0 || typeof b.description !== "string") {
    return NextResponse.json({ error: "choose the pharmacy, what it is about, and describe the problem" }, { status: 400 });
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
