/**
 * Server logging with redaction (Roadmap Phase 1: "structured logs with no Rx or patient data in logs").
 *
 * One JSON line per event, so Vercel / any log drain can filter by `what` and `code`.
 * Never logs the raw error object: Postgres errors carry `detail` / `where` with row values
 * (phone numbers, names), and auth errors can echo the e-mail address. Only the error's name,
 * SQLSTATE / provider code, and a redacted message are kept.
 */

import { describeError } from "@mtk/domain";

function emit(level: "error" | "warn" | "info", what: string, err?: unknown, fields?: Record<string, string | number | boolean>): void {
  const line = JSON.stringify({ level, at: new Date().toISOString(), what, ...(fields ?? {}), ...(err === undefined ? {} : { error: describeError(err) }) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

/** `what` is a fixed description ("sign-in failed"), never user input. */
export const log = {
  error: (what: string, err?: unknown, fields?: Record<string, string | number | boolean>) => emit("error", what, err, fields),
  warn: (what: string, fields?: Record<string, string | number | boolean>) => emit("warn", what, undefined, fields),
  info: (what: string, fields?: Record<string, string | number | boolean>) => emit("info", what, undefined, fields),
};
