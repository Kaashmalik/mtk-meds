import { describe, expect, it } from "vitest";
import {
  applyPayment,
  buildEntitlement,
  entitlements,
  evaluateState,
  generateSigningKeys,
  notificationsDue,
  offlineMayStartSale,
  pakistanDate,
  signEntitlement,
  verifyEntitlement,
  type Subscription,
} from "../src/index";

const sub: Subscription = { id: "s1", tenantId: "t1", planId: "core", periodEnd: "2026-12-31", isTrial: false };

describe("subscription states (D-20, D-21)", () => {
  it.each([
    ["2026-12-01", "active"],
    ["2026-12-17", "expiring"],
    ["2026-12-31", "expiring"],
    ["2027-01-01", "grace"],
    ["2027-01-07", "grace"],
    ["2027-01-08", "restricted"],
    ["2027-03-08", "restricted"],
    ["2027-03-09", "cancelled"],
  ])("on %s the state is %s", (today, state) => {
    expect(evaluateState(sub, today)).toBe(state);
  });

  it("manual states override automatic evaluation", () => {
    expect(evaluateState({ ...sub, manualState: "suspended" }, "2026-12-01")).toBe("suspended");
  });

  it("trial stays trial until it ends unpaid", () => {
    expect(evaluateState({ ...sub, isTrial: true }, "2026-12-30")).toBe("trial");
    expect(evaluateState({ ...sub, isTrial: true }, "2027-01-02")).toBe("grace");
  });

  it("uses Pakistan dates (UTC+5)", () => {
    expect(pakistanDate(new Date("2026-12-31T19:30:00Z"))).toBe("2027-01-01");
    expect(pakistanDate(new Date("2026-12-31T18:59:00Z"))).toBe("2026-12-31");
  });
});

describe("auto-off never traps data (D-14, D-20)", () => {
  it("restricted stops new sales but keeps sync, history, export and safety alerts", () => {
    const e = entitlements("restricted", true);
    expect(e.canStartNewSale).toBe(false);
    expect(e.canFinishInProgressSale).toBe(true);
    expect(e.canSyncExistingBills).toBe(true);
    expect(e.canViewHistory).toBe(true);
    expect(e.canExport).toBe(true);
    expect(e.receivesSafetyAlerts).toBe(true);
    expect(e.marketplaceVisible).toBe(false);
  });

  it("paying never overrides an invalid drug-sale licence", () => {
    expect(entitlements("active", false).canStartNewSale).toBe(false);
  });

  it("grace keeps selling but blocks new branches and devices", () => {
    const e = entitlements("grace", true);
    expect(e.canStartNewSale).toBe(true);
    expect(e.canAddUsersOrDevices).toBe(false);
  });

  it("bills already made can always sync, even when archived", () => {
    expect(entitlements("archived", true).canSyncExistingBills).toBe(true);
  });
});

describe("notifications", () => {
  const due = (today: string, sent: string[] = []) => notificationsDue(sub, today, new Set(sent));

  it("sends T-14, T-7, T-3, T-1, D0, grace, restricted on the right days", () => {
    expect(due("2026-12-17")[0]?.stage).toBe("T-14");
    expect(due("2026-12-24")[0]?.stage).toBe("T-7");
    expect(due("2026-12-28")[0]?.stage).toBe("T-3");
    expect(due("2026-12-30")[0]?.stage).toBe("T-1");
    expect(due("2027-01-01")[0]?.stage).toBe("D0");
    expect(due("2027-01-03")[0]?.stage).toBe("GRACE-3");
    expect(due("2027-01-08")[0]?.stage).toBe("RESTRICTED");
    expect(due("2027-02-07")[0]?.stage).toBe("R+30");
  });

  it("is idempotent: a second run the same day sends nothing", () => {
    const first = due("2026-12-24");
    expect(first).toHaveLength(1);
    expect(due("2026-12-24", [first[0]!.key])).toEqual([]);
  });

  it("after a missed run sends only the latest stage, never a stale one", () => {
    expect(due("2026-12-29").map((n) => n.stage)).toEqual(["T-3"]);
  });

  it("uses SMS only on the last two grace days", () => {
    expect(due("2027-01-04")[0]?.channels).toEqual(["in_app"]);
    expect(due("2027-01-06")[0]?.channels).toContain("sms");
  });

  it("sends nothing for suspended tenants", () => {
    expect(notificationsDue({ ...sub, manualState: "suspended" }, "2026-12-24", new Set())).toEqual([]);
  });
});

describe("payments", () => {
  it("extends from the old end date while active or in grace", () => {
    const { subscription } = applyPayment(sub, "2027-01-03", 30, "p1");
    expect(subscription.periodEnd).toBe("2027-01-30");
    expect(evaluateState(subscription, "2027-01-03")).toBe("active");
  });

  it("reactivates instantly from restricted without charging for the gap", () => {
    const { subscription, receipt } = applyPayment(sub, "2027-02-01", 30, "p2");
    expect(subscription.periodEnd).toBe("2027-03-02");
    expect(evaluateState(subscription, "2027-02-01")).toBe("active");
    expect(receipt.stage).toBe("PAID");
  });

  it("refuses to reactivate suspended or archived tenants by payment alone", () => {
    expect(() => applyPayment({ ...sub, manualState: "suspended" }, "2026-12-01", 30, "p3")).toThrow(/super-admin/);
  });
});

describe("signed offline entitlement", () => {
  it("lets an offline till sell until end + grace, then fails closed", async () => {
    const keys = await generateSigningKeys();
    const token = await signEntitlement(buildEntitlement(sub, "till-1", "2026-12-20", true), keys.privateKey);
    const payload = await verifyEntitlement(token, keys.publicKey);
    expect(payload?.sellUntil).toBe("2027-01-07");
    expect(offlineMayStartSale(payload, "till-1", "2027-01-07")).toBe(true);
    expect(offlineMayStartSale(payload, "till-1", "2027-01-08")).toBe(false);
    expect(offlineMayStartSale(payload, "till-2", "2026-12-21")).toBe(false);
  });

  it("stops offline selling on the day the licence lapses, even when paid (D-14)", () => {
    expect(buildEntitlement(sub, "till-1", "2026-12-20", true, "2026-12-25").sellUntil).toBe("2026-12-25");
    expect(buildEntitlement(sub, "till-1", "2026-12-20", true, "2028-01-01").sellUntil).toBe("2027-01-07");
  });

  it("rejects tampered tokens", async () => {
    const keys = await generateSigningKeys();
    const token = await signEntitlement(buildEntitlement(sub, "till-1", "2026-12-20", true), keys.privateKey);
    const [body, sig] = token.split(".");
    const forged = JSON.parse(atob(body!.replace(/-/g, "+").replace(/_/g, "/")));
    forged.sellUntil = "2099-12-31";
    const forgedBody = btoa(JSON.stringify(forged)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(await verifyEntitlement(`${forgedBody}.${sig}`, keys.publicKey)).toBeNull();
    expect(offlineMayStartSale(null, "till-1", "2026-12-21")).toBe(false);
  });
});
