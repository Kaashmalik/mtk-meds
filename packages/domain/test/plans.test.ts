import { describe, expect, it } from "vitest";
import { planChangeProblems } from "../src/plans";

describe("plan catalogue changes", () => {
  it("accepts a valid partial change", () => {
    expect(planChangeProblems({ trialDays: 30, limits: { users: 20 }, entitlements: { transfers: true } })).toEqual([]);
  });
  it("refuses empty, unknown and out-of-range changes", () => {
    expect(planChangeProblems({})).toEqual(["nothing to change"]);
    expect(planChangeProblems({ discount: 5 })).toContain("unknown field: discount");
    expect(planChangeProblems({ graceDays: 61 })).toEqual(["grace days: 0 to 60"]);
    expect(planChangeProblems({ pricePaisa: 12.5 })).toEqual(["price: a whole number of paisa, 0 or more"]);
    expect(planChangeProblems({ cycle: "weekly" })).toEqual(["cycle: one of monthly, quarterly, yearly"]);
    expect(planChangeProblems({ limits: { tills: 2 } })).toEqual(["limits: unknown key tills"]);
    expect(planChangeProblems({ limits: { users: 0 } })).toEqual(["limits.users: a whole number from 1 to 1000"]);
    expect(planChangeProblems({ entitlements: { owner_mobile: "yes" } })).toEqual(["entitlements.owner_mobile: true or false"]);
    expect(planChangeProblems({ limits: {} })).toEqual(["limits: give at least one key"]);
    expect(planChangeProblems(null)).toEqual(["changes must be an object"]);
  });
});
