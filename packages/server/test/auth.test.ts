import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  AuthError, DEMO, createJwtVerifier, enrolTill, openPglite, refreshSession, resolveStaffSession, revokeTill, seedDemo, signInWithPassword, type Database,
} from "../src/index";

const ISS = "https://proj.supabase.co/auth/v1";
const NOW = 1_796_000_000_000;
const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

type Signer = { kid: string; alg: "ES256" | "RS256"; pair: CryptoKeyPair };
async function signer(kid: string, alg: "ES256" | "RS256"): Promise<Signer> {
  const params = alg === "ES256" ? { name: "ECDSA", namedCurve: "P-256" }
    : { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
  return { kid, alg, pair: (await crypto.subtle.generateKey(params, true, ["sign", "verify"])) as CryptoKeyPair };
}
async function jwks(...s: Signer[]) {
  return { keys: await Promise.all(s.map(async (x) => ({ ...(await crypto.subtle.exportKey("jwk", x.pair.publicKey)), kid: x.kid, use: "sig" }))) };
}
async function token(s: Signer, claims: Record<string, unknown>, header: Record<string, unknown> = {}) {
  const h = enc({ alg: s.alg, kid: s.kid, typ: "JWT", ...header });
  const p = enc({ iss: ISS, aud: "authenticated", role: "authenticated", sub: DEMO.ownerId, exp: NOW / 1000 + 3600, ...claims });
  const algo = s.alg === "ES256" ? { name: "ECDSA", hash: "SHA-256" } : { name: "RSASSA-PKCS1-v1_5" };
  const sig = Buffer.from(await crypto.subtle.sign(algo, s.pair.privateKey, new TextEncoder().encode(`${h}.${p}`))).toString("base64url");
  return `${h}.${p}.${sig}`;
}

let ec: Signer, rsa: Signer, other: Signer;
beforeAll(async () => { [ec, rsa, other] = await Promise.all([signer("k-ec", "ES256"), signer("k-rsa", "RS256"), signer("k-other", "ES256")]); });

function verifierWith(keySets: () => Promise<unknown>, clock = { t: NOW }) {
  let fetches = 0;
  const verify = createJwtVerifier({
    issuer: ISS, now: () => clock.t,
    fetchImpl: (async () => { fetches++; return Response.json(await keySets()); }) as unknown as typeof fetch,
  });
  return { verify, fetches: () => fetches, clock };
}

describe("access token verification", () => {
  it("accepts valid ES256 and RS256 tokens and caches the keys", async () => {
    const v = verifierWith(() => jwks(ec, rsa));
    expect((await v.verify(await token(ec, {}))).sub).toBe(DEMO.ownerId);
    expect((await v.verify(await token(rsa, { aal: "aal2" }))).aal).toBe("aal2");
    expect(v.fetches()).toBe(1);
  });

  it.each([
    ["expired", { exp: NOW / 1000 - 120 }, /expired/],
    ["not yet valid", { nbf: NOW / 1000 + 600 }, /not yet valid/],
    ["other project", { iss: "https://evil.supabase.co/auth/v1" }, /issuer/],
    ["wrong audience", { aud: "service" }, /audience/],
    ["anonymous/service role", { role: "anon" }, /signed-in/],
    ["no user", { sub: "not-a-uuid" }, /no user/],
  ])("refuses a token that is %s", async (_label, claims, msg) => {
    const v = verifierWith(() => jwks(ec));
    await expect(v.verify(await token(ec, claims))).rejects.toThrow(msg);
  });

  it("refuses tampered, unsigned, shared-secret and unknown-key tokens", async () => {
    const v = verifierWith(() => jwks(ec));
    const good = await token(ec, {});
    const [h, , s] = good.split(".");
    await expect(v.verify(`${h}.${enc({ iss: ISS, aud: "authenticated", role: "authenticated", sub: DEMO.cashierId, exp: NOW / 1000 + 3600 })}.${s}`)).rejects.toThrow(/signature/);
    await expect(v.verify(`${enc({ alg: "none", kid: "k-ec" })}.${good.split(".")[1]}.`)).rejects.toThrow(/algorithm/);
    await expect(v.verify(`${enc({ alg: "HS256", kid: "k-ec" })}.${good.split(".")[1]}.${s}`)).rejects.toThrow(/algorithm/);
    await expect(v.verify(await token(other, {}))).rejects.toThrow(/unknown signing key/);
    await expect(v.verify("garbage")).rejects.toThrow(AuthError);
    // An RS256 header pointing at an EC key is refused (no algorithm confusion).
    await expect(v.verify(await token({ ...ec, alg: "ES256" }, {}, { alg: "RS256" }))).rejects.toThrow(/unknown signing key|signature/);
  });

  it("picks up a rotated key, but refetches at most once a minute", async () => {
    let set: Signer[] = [ec];
    const v = verifierWith(() => jwks(...set));
    await v.verify(await token(ec, {}));
    set = [ec, other]; // project rotates in a new key
    await expect(v.verify(await token(other, {}))).rejects.toThrow(/unknown/); // within the minute: no refetch storm
    expect(v.fetches()).toBe(1);
    v.clock.t += 61_000;
    expect((await v.verify(await token(other, { exp: v.clock.t / 1000 + 3600 }))).sub).toBe(DEMO.ownerId);
    expect(v.fetches()).toBe(2);
  });

  it("a signing-key outage is a server error, not a sign-in failure", async () => {
    const verify = createJwtVerifier({ issuer: ISS, now: () => NOW, fetchImpl: (async () => new Response(null, { status: 503 })) as unknown as typeof fetch });
    const err = await verify(await token(ec, {})).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(AuthError);
  });
});

describe("staff session on a till", () => {
  let db: Database;
  beforeAll(async () => { db = await openPglite(join(import.meta.dirname, "../../..")); await seedDemo(db); }, 60_000);

  it("resolves pharmacy, branch and role from the till", async () => {
    expect(await resolveStaffSession(db, DEMO.pharmacistId, DEMO.deviceId)).toEqual({
      userId: DEMO.pharmacistId, tenantId: DEMO.tenantId, branchId: DEMO.branchId, deviceId: DEMO.deviceId, role: "pharmacist" });
  });

  it("refuses strangers, revoked tills, inactive staff and closed pharmacies", async () => {
    const stranger = crypto.randomUUID();
    await db.query("insert into auth.users (id) values ($1)", [stranger]);
    await expect(resolveStaffSession(db, stranger, DEMO.deviceId)).rejects.toMatchObject({ status: 403 });
    await expect(resolveStaffSession(db, DEMO.ownerId, crypto.randomUUID())).rejects.toMatchObject({ status: 403 });

    const revoked = crypto.randomUUID();
    await db.query("insert into public.devices (id, tenant_id, branch_id, name, revoked_at) values ($1, $2, $3, 'old till', now())", [revoked, DEMO.tenantId, DEMO.branchId]);
    await expect(resolveStaffSession(db, DEMO.ownerId, revoked)).rejects.toMatchObject({ status: 403 });

    await db.query("update public.memberships set active = false where user_id = $1", [DEMO.cashierId]);
    await expect(resolveStaffSession(db, DEMO.cashierId, DEMO.deviceId)).rejects.toMatchObject({ status: 403 });
    await db.query("update public.memberships set active = true where user_id = $1", [DEMO.cashierId]);

    await db.query("update public.tenants set lifecycle = 'archived' where id = $1", [DEMO.tenantId]);
    await expect(resolveStaffSession(db, DEMO.ownerId, DEMO.deviceId)).rejects.toThrow(/closed/);
    await db.query("update public.tenants set lifecycle = 'pilot' where id = $1", [DEMO.tenantId]);
  });
});

describe("password sign-in calls", () => {
  it("posts to the token endpoint with the public key and maps errors to plain messages", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    let status = 200;
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return status === 200 ? Response.json({ access_token: "a", refresh_token: "r", expires_in: 3600 }) : new Response("{}", { status });
    }) as unknown as typeof fetch;
    const o = { url: "https://proj.supabase.co/", anonKey: "anon", fetchImpl };
    expect(await signInWithPassword(o, "o@x.pk", "pw")).toEqual({ accessToken: "a", refreshToken: "r", expiresIn: 3600 });
    expect(calls[0]!.url).toBe("https://proj.supabase.co/auth/v1/token?grant_type=password");
    expect((calls[0]!.init.headers as Record<string, string>).apikey).toBe("anon");
    status = 400;
    await expect(signInWithPassword(o, "o@x.pk", "bad")).rejects.toThrow("wrong email or password");
    await expect(refreshSession(o, "r")).rejects.toThrow(/sign in again/);
    status = 429;
    await expect(signInWithPassword(o, "o@x.pk", "pw")).rejects.toThrow(/too many attempts/);
  });
});

describe("till enrolment and revocation", () => {
  let db: Database;
  beforeAll(async () => { db = await openPglite(join(import.meta.dirname, "../../..")); await seedDemo(db); }, 60_000);

  it("owner enrols a till that staff can then sign in on; owner revokes it and sign-in stops", async () => {

    const till = await enrolTill(db, DEMO.ownerId, DEMO.tenantId, DEMO.branchId, "Counter 2");
    expect((await resolveStaffSession(db, DEMO.cashierId, till)).role).toBe("cashier");
    await expect(revokeTill(db, DEMO.cashierId, DEMO.tenantId, till)).rejects.toMatchObject({ status: 403 });
    await revokeTill(db, DEMO.ownerId, DEMO.tenantId, till);
    await expect(resolveStaffSession(db, DEMO.cashierId, till)).rejects.toMatchObject({ status: 403 });
  });

  it("staff cannot enrol tills, and nobody can enrol into another pharmacy's branch", async () => {

    await expect(enrolTill(db, DEMO.cashierId, DEMO.tenantId, DEMO.branchId, "rogue")).rejects.toMatchObject({ status: 403 });
    await expect(enrolTill(db, DEMO.ownerId, crypto.randomUUID(), DEMO.branchId, "x")).rejects.toMatchObject({ status: 403 });
  });
});
