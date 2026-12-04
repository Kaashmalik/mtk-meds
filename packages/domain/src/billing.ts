/** Subscription billing helpers (Master §6). Money is always integer paisa. */

export type BillingCycle = "monthly" | "quarterly" | "yearly";

/** Monthly-equivalent revenue for MRR, rounded down to whole paisa. */
export function monthlyEquivalent(pricePaisa: number, cycle: BillingCycle): number {
  if (!Number.isSafeInteger(pricePaisa) || pricePaisa < 0) throw new Error("price must be whole paisa");
  return Math.floor(pricePaisa / (cycle === "monthly" ? 1 : cycle === "quarterly" ? 3 : 12));
}

/**
 * Fill `{{name}}` placeholders. Values are plain text (templates are sent as SMS,
 * e-mail text and in-app text, never as HTML). A placeholder with no value is an
 * error: a notice must never go out with a blank where a date or amount should be.
 */
export function renderTemplate(text: string, vars: Readonly<Record<string, string>>): string {
  return text.replace(/\{\{\s*([a-zA-Z][a-zA-Z0-9]*)\s*\}\}/g, (_, name: string) => {
    const v = vars[name];
    if (v === undefined || v === "") throw new Error(`template needs a value for ${name}`);
    return v;
  });
}

/** Placeholders a template uses, for the editor to show and check. */
export function templateVariables(text: string): string[] {
  return [...new Set([...text.matchAll(/\{\{\s*([a-zA-Z][a-zA-Z0-9]*)\s*\}\}/g)].map((m) => m[1]!))];
}
