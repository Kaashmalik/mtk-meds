import { describe, expect, it } from "vitest";
import { monthlyEquivalent, renderTemplate, templateVariables } from "../src/index";

describe("billing helpers", () => {
  it("computes monthly-equivalent revenue in whole paisa", () => {
    expect(monthlyEquivalent(400_000, "monthly")).toBe(400_000);
    expect(monthlyEquivalent(1_000_000, "quarterly")).toBe(333_333);
    expect(monthlyEquivalent(4_800_000, "yearly")).toBe(400_000);
    expect(() => monthlyEquivalent(1.5, "monthly")).toThrow();
  });

  it("renders bilingual templates and refuses blanks", () => {
    expect(renderTemplate("Ends on {{periodEnd}} for {{ pharmacy }}", { periodEnd: "2027-01-31", pharmacy: "Al-Shifa" })).toBe("Ends on 2027-01-31 for Al-Shifa");
    expect(renderTemplate("{{pharmacy}} کی سبسکرپشن", { pharmacy: "الشفا" })).toBe("الشفا کی سبسکرپشن");
    expect(() => renderTemplate("Pay {{amount}}", {})).toThrow(/amount/);
    expect(templateVariables("{{a}} {{b}} {{a}}")).toEqual(["a", "b"]);
  });
});
