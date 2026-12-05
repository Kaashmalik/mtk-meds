import "server-only";
import { NextResponse } from "next/server";
import { AuthError } from "@mtk/server";
import { log } from "@/lib/log";

/** Map service errors to responses: 403 for permission, 400 for business rules (their messages carry no secrets). */
export function errorResponse(err: unknown, what: string): NextResponse {
  if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
  const e = err as { code?: string; message?: string };
  if (e?.code === "42501") return NextResponse.json({ error: "you are not allowed to do that" }, { status: 403 });
  if (e?.code === "P0001" || e?.code === "23514" || e?.code === "22P02" || e?.code === "23505") return NextResponse.json({ error: e.message }, { status: 400 });
  log.error(`${what} failed`, err);
  return NextResponse.json({ error: `${what} failed` }, { status: 500 });
}
