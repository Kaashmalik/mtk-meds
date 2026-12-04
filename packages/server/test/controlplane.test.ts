import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { addDays, pakistanDate } from "@mtk/domain";
import {
  AuthError, DEMO, approveRequest, asUser, buildTenantExport, decideSupportAccess, executeRequest, flagsFor, generateEntitlementKeys,
  issueTillEntitlement, killFeature, listSupportAccess, openPglite, platformHealth, rejectRequest, requestApproval, requestOwnerExport,
  requestSupportAccess, resolveAdminSession, revokeSupportAccess, seedDemo, verifyTotp, setTenantLifecycle, verifyLicence, type Database,
} from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
const TODAY = pakistanDate(new Date());
let db: Database;

// A second pharmacy, to prove nothing leaks across tenants.
const B = { tenantId: "10000000-0000-4000-8000-00000000000b", branchId: "20000000-0000-4000-8000-00000000000b", ownerId: "00000000-0000-4000-8000-0000000000b1" };
const SUPPORT = "00000000-0000-4000-8000-0000000000f4";
const VERIFY = "00000000-0000-4000-8000-0000000000f5";
const SAFETY = "00000000-0000-4000-8000-0000000000f6";

beforeAll(async () => {
  db = await openPglite(repoRoot);
  await seedDemo(db);
  for (const [id, role] of [[SUPPORT, "support"], [VERIFY, "verification"], [SAFETY, "safety_officer"]] as const) {
    await db.query("insert into auth.users (id) values ($1)", [id]);
    await db.query("insert into public.platform_admins (user_id, role) values ($1, $2)", [id, role]);
  }
  await db.query("insert into auth.users (id) values ($1)", [B.ownerId]);
  await db.query("insert into public.tenants (id, name) values ($1, 'Pharmacy B')", [B.tenantId]);
  await db.query("insert into public.branches (id, tenant_id, name) values ($1, $2, 'B Main')", [B.branchId, B.tenantId]);
  await db.query("insert into public.memberships (user_id, tenant_id, role) values ($1, $2, 'owner')", [B.ownerId, B.tenantId]);
}, 60_000);

const denied = (p: Promise<unknown>) => expect(p).rejects.toBeInstanceOf(AuthError);
const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0]!;

describe("tenant lifecycle and licence (security fix)", () => {
  it("an owner can rename the pharmacy but never touch its licence or lifecycle", async () => {
    await asUser(db, DEMO.ownerId, (tx) => tx.query("update public.tenants set name = 'Demo Pharmacy (Main)' where id = $1", [DEMO.tenantId]));
    await expect(asUser(db, DEMO.ownerId, (tx) => tx.query("update public.tenants set licence_valid_until = '2099-12-31' where id = $1", [DEMO.tenantId])))
      .rejects.toMatchObject({ code: "42501" });
    await expect(asUser(db, DEMO.ownerId, (tx) => tx.query("update public.tenants set lifecycle = 'suspended' where id = $1", [DEMO.tenantId])))
      .rejects.toMatchObject({ code: "42501" });
  });

  it("verification goes live only after recording a current licence; support cannot", async () => {
    await expect(setTenantLifecycle(db, VERIFY, B.tenantId, "pilot", "pilot store")).rejects.toThrow(/licence/);
    await denied(verifyLicence(db, SUPPORT, B.tenantId, "DL-123", "2027-12-31", "checked"));
    await verifyLicence(db, VERIFY, B.tenantId, "DL-LHR-0042", addDays(TODAY, 365), "checked against DRAP portal");
    await denied(setTenantLifecycle(db, SUPPORT, B.tenantId, "pilot", "pilot store"));
    await setTenantLifecycle(db, VERIFY, B.tenantId, "pilot", "pilot store");
    await denied(setTenantLifecycle(db, VERIFY, B.tenantId, "suspended", "fraud"));
    await expect(setTenantLifecycle(db, DEMO.superAdminId, B.tenantId, "archived", "closing")).rejects.toThrow(/two-person/);
    const audit = await db.query("select action from public.admin_audit_log where tenant_id = $1 order by id", [B.tenantId]);
    expect(audit.rows.map((r) => (r as { action: string }).action)).toEqual(["tenant.licence_verified", "tenant.lifecycle"]);
  });
});

describe("two-person rule (Phase 4 exit gate)", () => {
  it("suspension needs a second admin, stops sales, and reactivation restores them", async () => {
    const keys = (await generateEntitlementKeys()).keys;
    const sells = async () => (await issueTillEntitlement(db, DEMO.cashierId, DEMO.deviceId, keys, TODAY)).payload.state;
    const id = await requestApproval(db, DEMO.superAdminId, "subscription.suspend", DEMO.tenantId, {}, "chargeback fraud case 7");
    await expect(executeRequest(db, DEMO.superAdminId, id)).rejects.toThrow(/not approved/);
    await denied(approveRequest(db, DEMO.superAdminId, id));
    await approveRequest(db, DEMO.superAdmin2Id, id);
    await executeRequest(db, DEMO.superAdminId, id);
    expect(await sells()).toBe("suspended");
    await expect(executeRequest(db, DEMO.superAdminId, id)).rejects.toThrow(/executed/);

    const back = await requestApproval(db, DEMO.superAdmin2Id, "subscription.reactivate", DEMO.tenantId, {}, "case 7 closed, cleared");
    await approveRequest(db, DEMO.superAdminId, back);
    await executeRequest(db, DEMO.superAdmin2Id, back);
    expect(await sells()).not.toBe("suspended");
  });

  it("a rejected request can never run, and pharmacy users cannot ask", async () => {
    const id = await requestApproval(db, DEMO.superAdminId, "subscription.comp_period", DEMO.tenantId, { days: 365 }, "goodwill year");
    await rejectRequest(db, DEMO.superAdmin2Id, id, "too generous");
    await expect(executeRequest(db, DEMO.superAdminId, id)).rejects.toThrow(/rejected/);
    await denied(requestApproval(db, DEMO.ownerId, "subscription.comp_period", DEMO.tenantId, { days: 30 }, "please"));
  });

  it("a regulator recall broadcast reaches every pharmacy's matching batch", async () => {
    const pack = await one<{ pack_id: string; batch: string }>(
      "select l.pack_id, l.batch from public.lots l where l.tenant_id = $1 and l.batch like '%-SOON' limit 1", [DEMO.tenantId]);
    await db.query("insert into public.lots (tenant_id, branch_id, pack_id, batch, expiry) values ($1, $2, $3, $4, '2027-06-30')",
      [B.tenantId, B.branchId, pack.pack_id, pack.batch]);
    const id = await requestApproval(db, SAFETY, "safety.recall_broadcast", null, { packId: pack.pack_id, batch: pack.batch }, "DRAP alert 2026-41");
    await approveRequest(db, DEMO.superAdminId, id);
    expect(await executeRequest(db, SAFETY, id)).toEqual({ lotsRecalled: 2 });
    const statuses = await db.query<{ status: string }>("select status from public.lots where pack_id = $1 and batch = $2", [pack.pack_id, pack.batch]);
    expect(statuses.rows.map((r) => r.status)).toEqual(["recalled", "recalled"]);
  });

  it("global configuration changes go through two people and keep the old value", async () => {
    const id = await requestApproval(db, DEMO.superAdminId, "config.global_change", null, { key: "safety_staleness_hours", value: 12 }, "tighter window per O-10");
    await approveRequest(db, DEMO.superAdmin2Id, id);
    expect(await executeRequest(db, DEMO.superAdminId, id)).toEqual({ before: 24 });
    expect((await one<{ value: number; version: number }>("select value, version from public.global_config where key = 'safety_staleness_hours'"))).toEqual({ value: 12, version: 2 });
    await expect(asUser(db, DEMO.superAdminId, (tx) => tx.query("update public.global_config set value = '1' where key = 'units'"))).rejects.toThrow();
  });
});

describe("support elevation", () => {
  const salesSeen = (userId: string, tenantId: string) =>
    asUser(db, userId, async (tx) => (await tx.query("select 1 from public.lots where tenant_id = $1", [tenantId])).rows.length);

  it("support sees nothing until the owner approves, only that pharmacy, and access ends", async () => {
    expect(await salesSeen(SUPPORT, DEMO.tenantId)).toBe(0);
    const id = await requestSupportAccess(db, SUPPORT, DEMO.tenantId, "till 1 stock mismatch, ticket 88", 30);
    expect(await salesSeen(SUPPORT, DEMO.tenantId)).toBe(0);
    await denied(decideSupportAccess(db, B.ownerId, id, true));
    await denied(decideSupportAccess(db, DEMO.cashierId, id, true));
    await decideSupportAccess(db, DEMO.ownerId, id, true);
    expect(await salesSeen(SUPPORT, DEMO.tenantId)).toBeGreaterThan(0);
    expect(await salesSeen(SUPPORT, B.tenantId)).toBe(0);
    const customers = await asUser(db, SUPPORT, (tx) => tx.query("select 1 from public.customers"));
    expect(customers.rows).toHaveLength(0); // never patient/customer data
    expect((await listSupportAccess(db, DEMO.ownerId, DEMO.tenantId)).some((e) => e.id === id && e.active)).toBe(true);

    await revokeSupportAccess(db, DEMO.ownerId, id);
    expect(await salesSeen(SUPPORT, DEMO.tenantId)).toBe(0);
  });

  it("expired access stops by itself; break-glass needs two people and is visible to the owner", async () => {
    const id = await requestSupportAccess(db, SUPPORT, DEMO.tenantId, "follow-up on ticket 88", 5);
    await decideSupportAccess(db, DEMO.ownerId, id, true);
    await db.query("update public.support_elevations set expires_at = now() - interval '1 second' where id = $1", [id]);
    expect(await salesSeen(SUPPORT, DEMO.tenantId)).toBe(0);

    const req = await requestApproval(db, SUPPORT, "support.break_glass", DEMO.tenantId, { minutes: 30 }, "owner unreachable, tills down at peak");
    await approveRequest(db, DEMO.superAdminId, req);
    await executeRequest(db, SUPPORT, req);
    expect(await salesSeen(SUPPORT, DEMO.tenantId)).toBeGreaterThan(0);
    expect((await listSupportAccess(db, DEMO.ownerId, DEMO.tenantId)).find((e) => e.breakGlass)?.active).toBe(true);
  });
});

describe("feature flags", () => {
  it("evaluates overrides for one till; kill switch by safety officer is immediate and audited", async () => {
    await asUser(db, DEMO.superAdminId, async (tx) => {
      await tx.query("insert into public.feature_flags (key, description, enabled) values ('owner_mobile', 'Owner mobile companion', false)");
      await tx.query("insert into public.feature_flag_overrides (flag_key, scope, scope_id, enabled) values ('owner_mobile', 'tenant', $1, true)", [DEMO.tenantId]);
    });
    expect(await flagsFor(db, { tenantId: DEMO.tenantId, branchId: DEMO.branchId, planId: "core" })).toEqual({ owner_mobile: true });
    expect(await flagsFor(db, { tenantId: B.tenantId })).toEqual({ owner_mobile: false });
    await denied(asUser(db, DEMO.ownerId, (tx) => tx.query("select 1 from public.feature_flag_overrides")).then((r) => { if (r.rows.length === 0) throw new AuthError("hidden", 403); }));
    await denied(killFeature(db, SUPPORT, "owner_mobile", true, "bug"));
    await killFeature(db, SAFETY, "owner_mobile", true, "wrong totals reported");
    expect(await flagsFor(db, { tenantId: DEMO.tenantId })).toEqual({ owner_mobile: false });
    const audits = await db.query("select 1 from public.admin_audit_log where action like 'flag.%'");
    expect(audits.rows.length).toBeGreaterThanOrEqual(3);
  });
});

describe("health, export and offboarding", () => {
  it("platform health is for admins only", async () => {
    const rows = await platformHealth(db, SUPPORT);
    expect(rows.find((r) => r.tenantId === DEMO.tenantId)).toMatchObject({ devices: 1 });
    await denied(platformHealth(db, DEMO.ownerId));
  });

  it("an approved bulk export can be built and is marked ready", async () => {
    const req = await requestApproval(db, DEMO.superAdminId, "tenant.bulk_export", DEMO.tenantId, {}, "regulator data request #12");
    await approveRequest(db, DEMO.superAdmin2Id, req);
    const { exportId } = (await executeRequest(db, DEMO.superAdminId, req)) as { exportId: string };
    const built = await buildTenantExport(db, exportId, async (e) => `exports/${e.tenantId}/${e.exportId}.json`);
    expect(built.rowCounts.tenants).toBe(1);
    expect((await one<{ status: string }>("select status from public.tenant_exports where id = $1", [exportId])).status).toBe("ready");
    const visible = await asUser(db, DEMO.auditorId, (tx) => tx.query("select 1 from public.tenant_exports where id = $1", [exportId]));
    expect(visible.rows).toHaveLength(1);
  });

  it("owner exports everything; archiving needs offboarding first and two people, and revokes tills", async () => {
    const exportId = await requestOwnerExport(db, DEMO.ownerId, B.tenantId).catch((e: unknown) => e);
    expect(exportId).toBeInstanceOf(AuthError);
    const mine = await requestOwnerExport(db, B.ownerId, B.tenantId);
    let stored = "";
    const built = await buildTenantExport(db, mine, async (e) => { stored = JSON.stringify(e.data); return `exports/${e.tenantId}/${e.exportId}.json`; });
    expect(built.rowCounts).toMatchObject({ tenants: 1, branches: 1, lots: 1 });
    expect(stored).not.toContain(DEMO.tenantId);
    expect((await one<{ status: string }>("select status from public.tenant_exports where id = $1", [mine])).status).toBe("ready");

    await db.query("insert into public.devices (tenant_id, branch_id, name) values ($1, $2, 'B till')", [B.tenantId, B.branchId]);
    const del = await requestApproval(db, DEMO.superAdminId, "tenant.delete", B.tenantId, {}, "owner closed the shop");
    await approveRequest(db, DEMO.superAdmin2Id, del);
    await expect(executeRequest(db, DEMO.superAdminId, del)).rejects.toThrow(/offboarding/);
    await setTenantLifecycle(db, DEMO.superAdminId, B.tenantId, "offboarding", "owner closed the shop");
    const del2 = await requestApproval(db, DEMO.superAdminId, "tenant.delete", B.tenantId, {}, "owner closed the shop");
    await approveRequest(db, DEMO.superAdmin2Id, del2);
    await executeRequest(db, DEMO.superAdminId, del2);
    expect((await one<{ lifecycle: string }>("select lifecycle from public.tenants where id = $1", [B.tenantId])).lifecycle).toBe("archived");
    expect((await one<{ n: number }>("select count(*)::int as n from public.devices where tenant_id = $1 and revoked_at is null", [B.tenantId])).n).toBe(0);
    expect((await one<{ n: number }>("select count(*)::int as n from public.lots where tenant_id = $1", [B.tenantId])).n).toBe(1); // records kept
  });
});

describe("admin sign-in", () => {
  it("only active platform admins get an admin session", async () => {
    expect(await resolveAdminSession(db, DEMO.superAdminId)).toEqual({ userId: DEMO.superAdminId, role: "super_admin" });
    await denied(resolveAdminSession(db, DEMO.ownerId));
    await db.query("update public.platform_admins set active = false where user_id = $1", [SAFETY]);
    await denied(resolveAdminSession(db, SAFETY));
    await db.query("update public.platform_admins set active = true where user_id = $1", [SAFETY]);
  });

  it("verifies a TOTP factor and returns the upgraded tokens; refuses accounts without one", async () => {
    const calls: string[] = [];
    const fake = (factors: object[]): typeof fetch => (async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      calls.push(`${init?.method ?? "GET"} ${u.replace("https://auth.test/auth/v1", "")}`);
      if (u.endsWith("/user")) return Response.json({ factors });
      if (u.endsWith("/challenge")) return Response.json({ id: "ch-1" });
      if (u.endsWith("/verify")) {
        const body = JSON.parse(String(init?.body)) as { code: string; challenge_id: string };
        if (body.code !== "123456" || body.challenge_id !== "ch-1") return new Response("{}", { status: 422 });
        return Response.json({ access_token: "aal2-token", refresh_token: "rt-2", expires_in: 3600 });
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;
    const api = (factors: object[]) => ({ url: "https://auth.test", anonKey: "anon", fetchImpl: fake(factors) });
    const totp = [{ id: "f-1", factor_type: "totp", status: "verified" }];
    expect(await verifyTotp(api(totp), "aal1-token", "123456")).toEqual({ accessToken: "aal2-token", refreshToken: "rt-2", expiresIn: 3600 });
    expect(calls).toEqual(["GET /user", "POST /factors/f-1/challenge", "POST /factors/f-1/verify"]);
    await expect(verifyTotp(api(totp), "aal1-token", "000000")).rejects.toThrow(/wrong code/);
    await denied(verifyTotp(api([{ id: "f-2", factor_type: "totp", status: "unverified" }]), "aal1-token", "123456"));
  });
});
