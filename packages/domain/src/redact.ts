/**
 * Redaction for server logs (Roadmap Phase 1: no Rx or patient data in logs).
 * Postgres errors carry row values in `detail` and "Key (col)=(value)"; auth errors can echo e-mails.
 * Keep only the error's name, its code and a redacted message.
 */

const REDACTIONS: [RegExp, string][] = [
  [/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[jwt]"],
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]"],
  [/(?:\+?92|0)3\d{2}[-\s]?\d{7}\b/g, "[phone]"],
  [/\b\d{7,}\b/g, "[number]"],
  [/\((?:[^()]|\([^()]*\))*\)=\((?:[^()]|\([^()]*\))*\)/g, "(…)=(…)"], // Postgres "Key (col)=(value)"
  [/(password|secret|token|apikey|api_key|authorization)(["'\s:=]+)[^\s"',}]+/gi, "$1$2[redacted]"],
];

export function redact(text: string): string {
  let out = text;
  for (const [re, sub] of REDACTIONS) out = out.replace(re, sub);
  return out.length > 500 ? `${out.slice(0, 500)}…` : out;
}

export interface LoggedError { name: string; code?: string; message: string }

export function describeError(err: unknown): LoggedError {
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    return { name: err.name, ...(typeof code === "string" || typeof code === "number" ? { code: String(code) } : {}), message: redact(err.message) };
  }
  return { name: typeof err, message: redact(String(err)) };
}
