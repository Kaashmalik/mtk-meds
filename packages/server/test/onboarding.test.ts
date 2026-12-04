import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AuthError, DEMO, applyMigrations, asUser, createTenant, enrolTill, enrolTotp, findOrInviteUser, grantPlatformAdmin, hasVerifiedTotp,
  listStaff, migrationFiles, normaliseEmail, openPglite, openPostgres, passwordProblem, qrImage, requestPasswordReset, resolveStaffSession,
  seedDemo, setStaff, updatePassword, verifyTotp, type Database,
} from "../src/index";

const repoRoot = join(import.meta.dirname, "../../..");
const API = { url: "https://proj.supabase.co", anonKey: "anon" };

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };
function fakeFetch(handler: (c: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    const c = { url, method: init.method ?? "GET", headers: (init.headers ?? {}) as Record<string, string>, body: init.body ? JSON.parse(init.body as string) : null };
    calls.push(c);
    return handler(c);
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

// ------------------------------------------------------------------ production adapter
describe("hosted PostgreSQL adapter (pg driver over a real wire connection)", () => {
  let pglite: PGlite;
  let server: PGLiteSocketServer;
  let db: Database & { close(): Promise<void> };

  beforeAll(async () => {
    pglite = await PGlite.create();
    server = new PGLiteSocketServer({ db: pglite, port: 0, host: "127.0.0.1" });
    await server.start();
    const port = (server as unknown as { server: { address(): { port: number } } }).server.address().port;
    // PGlite serves one session: one pooled connection, as a migration runner would use.
    db = openPostgres({ connectionString: `postgres://postgres:postgres@127.0.0.1:${port}/postgres`, max: 1 });
  }, 60_000);
  afterAll(async () => { await db?.close(); await server?.stop(); await pglite?.close(); });

  it("refuses to migrate a non-Supabase database without the shim", async () => {
    await expect(applyMigrations(db, repoRoot, { shim: false })).rejects.toThrow(/auth\.uid\(\) is missing/);
  });

  it("applies every migration once, then nothing on the next deploy", async () => {
    const first = await applyMigrations(db, repoRoot, { shim: true });
    expect(first).toEqual(migrationFiles(repoRoot, true));
    expect(await applyMigrations(db, repoRoot, { shim: true })).toEqual([]);
  }, 120_000);

  it("runs as the end user under RLS inside a transaction, and the role does not leak", async () => {
    await seedDemo(db);
    const stranger = "00000000-0000-4000-8000-0000000000ff";
    await db.query("insert into auth.users (id) values ($1) on conflict do nothing", [stranger]);
    const seen = await asUser(db, stranger, async (tx) => (await tx.query("select id from public.tenants")).rows.length);
    expect(seen).toBe(0);
    const owner = await asUser(db, DEMO.ownerId, async (tx) => (await tx.query("select id from public.tenants")).rows.length);
    expect(owner).toBe(1);
    // Back on the pooled connection the server's own role is restored.
    expect((await db.query<{ r: string }>("select current_user as r")).rows[0]!.r).toBe("postgres");
  }, 60_000);

  it("rolls back a failed transaction and a failed script, leaving the connection usable", async () => {
    await db.exec("create table if not exists public._t (n int)");
    await expect(db.transaction(async (tx) => { await tx.query("insert into public._t values (1)"); throw new Error("boom"); })).rejects.toThrow("boom");
    await expect(db.exec("begin; insert into public._t values (2); select 1/0; commit;")).rejects.toThrow();
    expect((await db.query("select * from public._t")).rows).toEqual([]);
  });
});

// ------------------------------------------------------------------ onboarding
describe("onboarding a pharmacy in production", () => {
  let db: Database;
  beforeAll(async () => { db = await openPglite(repoRoot); await seedDemo(db); }, 60_000);

  const newTenant = async (ownerEmail: string, planId = "core") => {
    const { userId } = await findOrInviteUser(db, null, ownerEmail, "http://x/account/password");
    const t = await createTenant(db, DEMO.verificationId, {
      name: "Shifa Pharmacy", branch: "Gulberg", city: "Lahore", planId, ownerId: userId, tillName: "Counter 1", reason: "pilot store signed",
    });
    return { ...t, ownerId: userId };
  };

  it("validates e-mail addresses", () => {
    expect(normaliseEmail("  Owner@Example.PK ")).toBe("owner@example.pk");
    expect(normaliseEmail("not-an-email")).toBeNull();
    expect(normaliseEmail(42)).toBeNull();
  });

  it("creates pharmacy, branch, trial, owner and first till so the owner can sign in on day one", async () => {
    const t = await newTenant("owner1@example.pk");
    const session = await resolveStaffSession(db, t.ownerId, t.deviceId);
    expect(session).toMatchObject({ tenantId: t.tenantId, branchId: t.branchId, role: "owner" });
    const sub = (await db.query<{ state: string; is_trial: boolean; plan_id: string }>(
      "select state, is_trial, plan_id from public.subscriptions where tenant_id = $1", [t.tenantId])).rows[0];
    expect(sub).toMatchObject({ state: "trial", is_trial: true, plan_id: "core" });
    const audit = (await db.query<{ action: string; actor: string }>(
      "select action, actor from public.admin_audit_log where tenant_id = $1", [t.tenantId])).rows;
    expect(audit).toEqual([{ action: "tenant.created", actor: DEMO.verificationId }]);
    // The owner can now enrol more tills (within the plan) from their own session.
    await expect(enrolTill(db, t.ownerId, t.tenantId, t.branchId, "Counter 2")).rejects.toThrow(/plan allows 1 tills/);
  });

  it("only verification or super admins create pharmacies; admin accounts cannot own one", async () => {
    const { userId } = await findOrInviteUser(db, null, "owner2@example.pk", "x");
    const input = { name: "Xyz Pharmacy", branch: "", city: "", planId: "core", ownerId: userId, tillName: "", reason: "test" };
    await expect(createTenant(db, DEMO.billingId, input)).rejects.toMatchObject({ code: "42501" });
    await expect(createTenant(db, DEMO.superAdminId, { ...input, ownerId: DEMO.billingId })).rejects.toThrow(/admin account cannot own/);
    await expect(createTenant(db, DEMO.superAdminId, { ...input, planId: "nope" })).rejects.toThrow(/active plan/);
    await expect(createTenant(db, DEMO.ownerId, input)).rejects.toMatchObject({ code: "42501" });
  });

  it("owner adds, lists, changes and deactivates staff; plan limits and self-protection hold", async () => {
    const t = await newTenant("owner3@example.pk");
    const { userId: cashier } = await findOrInviteUser(db, null, "cashier3@example.pk", "x");
    await setStaff(db, t.ownerId, t.tenantId, cashier, "cashier", true);
    expect((await resolveStaffSession(db, cashier, t.deviceId)).role).toBe("cashier");
    const staff = await listStaff(db, t.ownerId, t.tenantId);
    expect(staff.map((s) => [s.email, s.role, s.active])).toEqual([["owner3@example.pk", "owner", true], ["cashier3@example.pk", "cashier", true]]);

    await expect(setStaff(db, cashier, t.tenantId, cashier, "owner", true)).rejects.toThrow(/only the owner/);
    await expect(listStaff(db, cashier, t.tenantId)).rejects.toThrow(/only the owner/);
    await expect(setStaff(db, t.ownerId, t.tenantId, t.ownerId, "cashier", true)).rejects.toThrow(/cannot demote or deactivate yourself/);
    await expect(setStaff(db, t.ownerId, t.tenantId, DEMO.superAdminId, "cashier", true)).rejects.toThrow(/admin account cannot be pharmacy staff/);
    // Another pharmacy's owner cannot touch this one.
    await expect(setStaff(db, DEMO.ownerId, t.tenantId, cashier, "owner", true)).rejects.toThrow(/only the owner/);

    await setStaff(db, t.ownerId, t.tenantId, cashier, "cashier", false);
    await expect(resolveStaffSession(db, cashier, t.deviceId)).rejects.toBeInstanceOf(AuthError);

    // Core plan: 5 active staff accounts (owner + 4).
    for (let i = 0; i < 4; i++) {
      const { userId } = await findOrInviteUser(db, null, `extra${i}@example.pk`, "x");
      await setStaff(db, t.ownerId, t.tenantId, userId, "cashier", true);
    }
    await expect(setStaff(db, t.ownerId, t.tenantId, cashier, "cashier", true)).rejects.toThrow(/plan allows 5 staff/);
  });

  it("reuses existing accounts and invites new ones through the auth server with the service key", async () => {
    const existing = await findOrInviteUser(db, null, "owner1@example.pk", "x");
    expect(existing.invited).toBe(false);
    const newId = "00000000-0000-4000-8000-0000000000ab";
    const f = fakeFetch(async () => {
      await db.query("insert into auth.users (id, email) values ($1, 'new@example.pk')", [newId]);
      return Response.json({ id: newId });
    });
    const r = await findOrInviteUser(db, { url: API.url, serviceKey: "service", fetchImpl: f.fetchImpl }, "new@example.pk", "https://pos.mtkmeds.com/account/password");
    expect(r).toEqual({ userId: newId, invited: true });
    expect(f.calls[0]!.url).toBe("https://proj.supabase.co/auth/v1/invite?redirect_to=https%3A%2F%2Fpos.mtkmeds.com%2Faccount%2Fpassword");
    expect(f.calls[0]!.headers.authorization).toBe("Bearer service");
    expect(f.calls[0]!.body).toEqual({ email: "new@example.pk" });
  });

  it("grants the first platform admin only to a separate, existing account", async () => {
    await expect(grantPlatformAdmin(db, "nobody@example.pk", "super_admin")).rejects.toThrow(/create it in Supabase Auth first/);
    await expect(grantPlatformAdmin(db, "owner1@example.pk", "super_admin")).rejects.toThrow(/separate account/);
    const { userId } = await findOrInviteUser(db, null, "ops@mtkmeds.com", "x");
    expect(await grantPlatformAdmin(db, "ops@mtkmeds.com", "super_admin")).toBe(userId);
    const audit = (await db.query<{ n: number }>("select count(*)::int as n from public.admin_audit_log where action = 'admin.granted'")).rows[0]!.n;
    expect(audit).toBe(1);
  });
});

// ------------------------------------------------------------------ passwords and authenticator
describe("password and authenticator flows (auth server REST)", () => {
  it("sets a password with the link's token and enforces a minimum", async () => {
    expect(passwordProblem("short")).toMatch(/10 characters/);
    expect(passwordProblem("alllowercaseletters")).toMatch(/mix/);
    expect(passwordProblem("Counter-2026")).toBeNull();
    const f = fakeFetch(() => Response.json({ id: "u" }));
    await updatePassword({ ...API, fetchImpl: f.fetchImpl }, "tok", "Counter-2026");
    expect(f.calls[0]).toMatchObject({ url: "https://proj.supabase.co/auth/v1/user", method: "PUT", body: { password: "Counter-2026" } });
    expect(f.calls[0]!.headers.authorization).toBe("Bearer tok");
    const expired = fakeFetch(() => new Response("", { status: 401 }));
    await expect(updatePassword({ ...API, fetchImpl: expired.fetchImpl }, "old", "Counter-2026")).rejects.toThrow(/expired/);
    await expect(updatePassword({ ...API, fetchImpl: f.fetchImpl }, "tok", "weak")).rejects.toBeInstanceOf(AuthError);
  });

  it("asks for a reset e-mail without revealing whether the account exists", async () => {
    const f = fakeFetch(() => new Response("{}", { status: 200 }));
    await requestPasswordReset({ ...API, fetchImpl: f.fetchImpl }, "a@b.pk", "https://pos.mtkmeds.com/account/password");
    expect(f.calls[0]!.url).toContain("/auth/v1/recover?redirect_to=");
    const missing = fakeFetch(() => new Response("{}", { status: 404 }));
    await expect(requestPasswordReset({ ...API, fetchImpl: missing.fetchImpl }, "a@b.pk", "x")).resolves.toBeUndefined();
  });

  it("enrols an authenticator once, clearing abandoned attempts, then verifies the first code", async () => {
    let factors = [{ id: "stale", factor_type: "totp", status: "unverified" }];
    const f = fakeFetch((c) => {
      if (c.url.endsWith("/auth/v1/user")) return Response.json({ factors });
      if (c.method === "DELETE") { factors = factors.filter((x) => !c.url.endsWith(x.id)); return new Response(null, { status: 204 }); }
      if (c.url.endsWith("/auth/v1/factors")) {
        factors = [...factors, { id: "f1", factor_type: "totp", status: "unverified" }];
        return Response.json({ id: "f1", totp: { qr_code: "data:image/svg+xml;utf-8,<svg/>", secret: "ABC" } });
      }
      if (c.url.endsWith("/factors/f1/challenge")) return Response.json({ id: "ch1" });
      if (c.url.endsWith("/factors/f1/verify")) return Response.json({ access_token: "aal2", refresh_token: "r", expires_in: 3600 });
      return new Response("", { status: 404 });
    });
    const o = { ...API, fetchImpl: f.fetchImpl };
    expect(await hasVerifiedTotp(o, "t")).toBe(false);
    expect(await enrolTotp(o, "t")).toEqual({ factorId: "f1", qrCode: "data:image/svg+xml;utf-8,<svg/>", secret: "ABC" });
    expect(f.calls.some((c) => c.method === "DELETE" && c.url.endsWith("/factors/stale"))).toBe(true);
    // Without naming the enrolling factor, an unverified one is never used.
    await expect(verifyTotp(o, "t", "123456")).rejects.toThrow(/set up an authenticator/);
    expect((await verifyTotp(o, "t", "123456", "f1")).accessToken).toBe("aal2");
    factors = [{ id: "f1", factor_type: "totp", status: "verified" }];
    await expect(enrolTotp(o, "t")).rejects.toThrow(/already set up/);
  });

  it("turns Supabase's raw SVG QR markup into an inline image", () => {
    const raw = '<?xml version="1.0"?>\n<!-- Generated by SVGo -->\n<svg width="100" height="100"></svg>';
    const img = qrImage(raw);
    expect(img.startsWith("data:image/svg+xml;base64,")).toBe(true);
    expect(Buffer.from(img.split(",")[1]!, "base64").toString()).toBe(raw);
    expect(qrImage("data:image/png;base64,AAA")).toBe("data:image/png;base64,AAA");
    expect(() => qrImage("<html><script>alert(1)</script></html>")).toThrow(/QR format/);
  });

  it("refuses a QR code that is not an inline image", async () => {
    const f = fakeFetch((c) => c.url.endsWith("/user") ? Response.json({ factors: [] })
      : Response.json({ id: "f", totp: { qr_code: "https://evil.example/qr.png", secret: "S" } }));
    await expect(enrolTotp({ ...API, fetchImpl: f.fetchImpl }, "t")).rejects.toThrow(/QR format/);
  });
});
