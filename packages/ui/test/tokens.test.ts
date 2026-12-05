import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio, requiredPairs, statCards, themes, toCssVariables } from "../src/tokens";

describe("design tokens meet WCAG 2.2 AA", () => {
  for (const [name, theme] of Object.entries(themes)) {
    for (const pair of requiredPairs(theme)) {
      it(`${name} ${pair.name} ≥ ${pair.min}:1`, () => {
        expect(contrastRatio(pair.fg, pair.bg)).toBeGreaterThanOrEqual(pair.min);
      });
    }
  }

  for (const [tone, c] of Object.entries(statCards)) {
    it(`stat card ${tone}: text ≥ 4.5:1 on both gradient stops`, () => {
      expect(contrastRatio(c.text, c.from)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(c.text, c.to)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("matches the ratios published in the design plan", () => {
    expect(contrastRatio("#0F172A", "#FFFFFF")).toBe(17.85);
    expect(contrastRatio("#0F766E", "#FFFFFF")).toBe(5.47);
    expect(contrastRatio("#FFFFFF", "#115E59")).toBe(7.58);
  });

  it("rejects the decorative teal as a text CTA", () => {
    expect(contrastRatio("#0D9488", "#FFFFFF")).toBeLessThan(4.5);
  });

  it("generated CSS stays in sync with tokens.ts", () => {
    const css = readFileSync(new URL("../src/tokens.css", import.meta.url), "utf8");
    expect(css).toContain(toCssVariables(themes.light));
    expect(css).toContain(toCssVariables(themes.dark));
  });
});
