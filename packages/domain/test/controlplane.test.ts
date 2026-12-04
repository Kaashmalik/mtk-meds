import { describe, expect, it } from "vitest";
import { canMoveTenant, elevationActive, evaluateFlag, rolloutBucket, tenantDisplayState, type FeatureFlag } from "../src/index";

describe("tenant lifecycle", () => {
  it("lets verification take a pharmacy live but only super admin suspends", () => {
    expect(canMoveTenant("onboarding", "pilot", ["verification"])).toBe(true);
    expect(canMoveTenant("live", "suspended", ["verification"])).toBe(false);
    expect(canMoveTenant("live", "suspended", ["super_admin"])).toBe(true);
    expect(canMoveTenant("offboarding", "archived", ["super_admin"])).toBe(false); // two-person only
    expect(canMoveTenant("archived", "live", ["super_admin"])).toBe(false);
  });
  it("shows a stopping lifecycle over the payment state", () => {
    expect(tenantDisplayState("suspended", "active")).toBe("suspended");
    expect(tenantDisplayState("live", "grace")).toBe("grace");
  });
});

describe("feature flags", () => {
  const flag: FeatureFlag = { key: "owner_mobile", enabled: false, killed: false, rolloutPercent: 0 };
  const ctx = { tenantId: "t1", branchId: "b1", planId: "core" };

  it("applies branch over tenant over plan over default", () => {
    expect(evaluateFlag(flag, [], ctx)).toBe(false);
    expect(evaluateFlag(flag, [{ flagKey: "owner_mobile", scope: "plan", scopeId: "core", enabled: true }], ctx)).toBe(true);
    expect(evaluateFlag(flag, [
      { flagKey: "owner_mobile", scope: "plan", scopeId: "core", enabled: true },
      { flagKey: "owner_mobile", scope: "tenant", scopeId: "t1", enabled: false },
    ], ctx)).toBe(false);
    expect(evaluateFlag(flag, [
      { flagKey: "owner_mobile", scope: "tenant", scopeId: "t1", enabled: false },
      { flagKey: "owner_mobile", scope: "branch", scopeId: "b1", enabled: true },
    ], ctx)).toBe(true);
  });

  it("kill switch beats every override", () => {
    expect(evaluateFlag({ ...flag, killed: true, enabled: true }, [{ flagKey: "owner_mobile", scope: "branch", scopeId: "b1", enabled: true }], ctx)).toBe(false);
  });

  it("staged rollout is stable per tenant and grows monotonically", () => {
    const tenants = Array.from({ length: 400 }, (_, i) => `tenant-${i}`);
    const on = (pct: number) => new Set(tenants.filter((t) => evaluateFlag({ ...flag, rolloutPercent: pct }, [], { tenantId: t })));
    const ten = on(10);
    const fifty = on(50);
    expect([...ten].every((t) => fifty.has(t))).toBe(true);
    expect(ten.size).toBeGreaterThan(15);
    expect(ten.size).toBeLessThan(70);
    expect(on(100).size).toBe(400);
    expect(rolloutBucket("x", "t")).toBe(rolloutBucket("x", "t"));
  });
});

describe("support elevation", () => {
  it("is active only between owner approval and expiry, unless revoked", () => {
    const e = { approvedAt: "2026-12-04T10:00:00Z", expiresAt: "2026-12-04T11:00:00Z", revokedAt: null, breakGlass: false };
    expect(elevationActive(e, "2026-12-04T10:30:00Z")).toBe(true);
    expect(elevationActive(e, "2026-12-04T11:00:01Z")).toBe(false);
    expect(elevationActive({ ...e, revokedAt: "2026-12-04T10:10:00Z" }, "2026-12-04T10:30:00Z")).toBe(false);
    expect(elevationActive({ ...e, approvedAt: null }, "2026-12-04T10:30:00Z")).toBe(false);
  });
});
