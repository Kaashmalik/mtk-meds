import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Scheduler calls carry `Authorization: Bearer $MTK_JOB_SECRET` (32+ chars); jobs are disabled without it. */
export function jobAuthorised(request: Request): boolean {
  const secret = process.env.MTK_JOB_SECRET;
  if (!secret || secret.length < 32) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}
