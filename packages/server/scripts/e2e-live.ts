// End-to-end test against the REAL Supabase project, through a running production app:
//   pnpm e2e:live                         (app at http://localhost:3101)
//   E2E_APP=https://pos.mtkmeds.com pnpm e2e:live
// Creates throwaway accounts and a test pharmacy, checks onboarding, sign-in (incl. a real
// authenticator code), roles, limits, jobs and the public REST surface, then deletes them
// (admin audit-log entries are append-only and stay). Exit code 1 on any failure.
// Note: the authenticated alerts job needs ALERT_WEBHOOK_URL on the app.
import { createHmac, randomBytes } from "node:crypto";
import { grantPlatformAdmin } from "../src/admins.ts";
import { connect, loadEnvFiles } from "./connect.ts";

loadEnvFiles();
const APP = process.env.E2E_APP ?? "http://localhost:3101";
const SB = process.env.SUPABASE_URL!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const ANON = process.env.SUPABASE_ANON_KEY!;
const tag = `e2e${Date.now().toString(36)}`;
const pw = `E2e-${randomBytes(12).toString("base64url")}7`;
const emails = { admin: `${tag}-admin@example.com`, owner: `${tag}-owner@example.com`, cashier: `${tag}-cashier@example.com`, billing: `${tag}-billing@example.com` };
const uploaded: string[] = [];

let failures = 0;
const check = (name: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`); if (!ok) failures++; };

// ---- tiny cookie-aware client
class Client {
  jar = new Map<string, string>();
  async call(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
    const res = await fetch(APP + path, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: { "content-type": "application/json", cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "), ...init.headers },
      body: init.body ? JSON.stringify(init.body) : undefined,
      redirect: "manual",
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...attrs] = c.split(";");
      const [k, ...v] = pair!.split("=");
      const expired = attrs.some((a) => /max-age=0/i.test(a) || /expires=thu, 01 jan 1970/i.test(a));
      if (expired) this.jar.delete(k!.trim()); else this.jar.set(k!.trim(), v.join("="));
    }
    const text = await res.text();
    let json: any = null; try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, json, text };
  }
}

// ---- RFC 6238 TOTP
function totp(secret: string, offset = 0): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = ""; for (const ch of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset));
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, "0");
}

const adminApi = (path: string, init: RequestInit = {}) => fetch(`${SB}/auth/v1/admin${path}`, {
  ...init, headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json", ...(init.headers ?? {}) },
});
const created: string[] = [];
async function makeUser(email: string) {
  const r = await adminApi("/users", { method: "POST", body: JSON.stringify({ email, password: pw, email_confirm: true }) });
  const j = (await r.json()) as { id?: string };
  if (!j.id) throw new Error(`could not create ${email}: ${r.status}`);
  created.push(j.id);
  return j.id;
}

const { db, close } = connect({ as: "app" });
let tenantId: string | null = null;
try {
  // ------------------------------------------------------------ 0. infrastructure
  const h = await new Client().call("/api/health");
  check("health: app reaches Supabase database (TLS verified, mtk_app role)", h.status === 200 && h.json?.ok === true, JSON.stringify(h.json));

  // ------------------------------------------------------------ 1. admin onboarding + MFA enrolment
  await makeUser(emails.admin); await makeUser(emails.owner); await makeUser(emails.cashier);
  await grantPlatformAdmin(db, emails.admin, "super_admin");
  const admin = new Client();
  const l1 = await admin.call("/api/admin/auth/login", { body: { email: emails.admin, password: pw } });
  const enrol = l1.json?.enrol as { factorId: string; qrCode: string; secret: string } | null;
  check("admin password step → authenticator setup offered (first sign-in)", l1.status === 200 && !!enrol?.secret && enrol.qrCode.startsWith("data:image/"), `HTTP ${l1.status}`);
  const bad = await admin.call("/api/admin/auth/mfa", { body: { code: "000000", factorId: enrol?.factorId } });
  check("wrong authenticator code refused", bad.status === 401 || bad.status === 400, `HTTP ${bad.status} ${bad.json?.error ?? ""}`);
  const m1 = await admin.call("/api/admin/auth/mfa", { body: { code: totp(enrol!.secret), factorId: enrol!.factorId } });
  check("first code confirms authenticator and signs in at AAL2", m1.status === 200, `HTTP ${m1.status} ${m1.json?.error ?? ""}`);
  const a = await admin.call("/api/admin");
  check("admin console loads as super_admin with plans", a.status === 200 && a.json?.me?.role === "super_admin" && a.json?.plans?.length === 3, `HTTP ${a.status}`);

  // Private file storage through the app: a billing admin uploads a payment proof.
  await makeUser(emails.billing);
  await grantPlatformAdmin(db, emails.billing, "billing");
  const billing = new Client();
  const bl = await billing.call("/api/admin/auth/login", { body: { email: emails.billing, password: pw } });
  const be = bl.json?.enrol as { factorId: string; secret: string } | undefined;
  await billing.call("/api/admin/auth/mfa", { body: { code: totp(be!.secret), factorId: be!.factorId } });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const fd = new FormData(); fd.append("file", new Blob([png], { type: "image/png" }), "proof.png");
  const up = await fetch(APP + "/api/admin/proof", { method: "POST", body: fd, headers: { cookie: [...billing.jar].map(([k, v]) => `${k}=${v}`).join("; ") } });
  const upj = (await up.json().catch(() => ({}))) as { path?: string; error?: string };
  check("payment proof stored in private file storage", up.status === 200 && /^proofs\/[0-9a-f-]{36}\.png$/.test(upj.path ?? ""), `HTTP ${up.status} ${upj.error ?? ""}`);
  if (upj.path) {
    const pub = await fetch(`${SB}/storage/v1/object/public/${process.env.MTK_STORAGE_BUCKET ?? "mtk-private"}/${upj.path}`);
    check("stored file is not publicly reachable", pub.status >= 400, `HTTP ${pub.status}`);
    uploaded.push(upj.path);
  }

  const anonAdmin = await new Client().call("/api/admin");
  check("admin console refuses a visitor without a session", anonAdmin.status === 401, `HTTP ${anonAdmin.status}`);

  // ------------------------------------------------------------ 2. create pharmacy
  const ct = await admin.call("/api/admin", { body: { action: "createTenant", name: `E2E Test Pharmacy ${tag}`, ownerEmail: emails.owner, branch: "Main", city: "Lahore", planId: "core", tillName: "E2E till", reason: "end-to-end test on real Supabase" } });
  tenantId = ct.json?.result?.tenantId ?? null;
  const deviceId = ct.json?.result?.deviceId as string;
  check("admin creates pharmacy with owner + trial + first till", ct.status === 200 && !!deviceId && ct.json.result.ownerInvited === false, `HTTP ${ct.status} ${ct.json?.error ?? ""}`);

  // ------------------------------------------------------------ 3. owner on the till
  const owner = new Client();
  const ol = await owner.call("/api/auth/login", { body: { email: emails.owner, password: pw, deviceId } });
  check("owner signs in on the first till with the Till ID", ol.status === 200 && ol.json?.role === "owner", `HTTP ${ol.status} ${ol.json?.error ?? ""}`);
  const ses = await owner.call("/api/session");
  check("owner session resolves under RLS", ses.status === 200, `HTTP ${ses.status}`);
  const ent = await owner.call("/api/entitlement");
  check("signed till entitlement issued (trial)", ent.status === 200 && typeof ent.json?.token === "string" && JSON.stringify(ent.json.payload ?? {}).includes("trial"),
    `HTTP ${ent.status} ${JSON.stringify(ent.json?.payload ?? ent.json).slice(0, 120)}`);
  const pub = JSON.parse(process.env.NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK!);
  check("entitlement signed with the key baked into the till build", JSON.stringify(ent.json?.publicKey) === JSON.stringify(pub));
  const cat = await owner.call("/api/catalog");
  check("catalogue endpoint works (empty new pharmacy)", cat.status === 200, `HTTP ${cat.status}`);

  // ------------------------------------------------------------ 4. staff
  const inv = await owner.call("/api/manage", { body: { action: "inviteStaff", email: emails.cashier, role: "cashier" } });
  check("owner adds a cashier (existing account, no e-mail needed)", inv.status === 200, `HTTP ${inv.status} ${inv.json?.error ?? ""}`);
  const mg = await owner.call("/api/manage");
  check("owner sees staff list with e-mails", mg.status === 200 && mg.json?.staff?.length === 2 && mg.json.staff[0].role === "owner", JSON.stringify(mg.json?.staff?.map((s: any) => s.role)));
  const self = await owner.call("/api/manage", { body: { action: "setStaff", id: ol.json ? mg.json.staff[0].userId : "", role: "cashier", approve: true } });
  check("owner cannot demote themselves", self.status >= 400, `HTTP ${self.status} ${self.json?.error ?? ""}`);
  const till2 = await owner.call("/api/manage", { body: { action: "enrolTill", name: "Second till" } });
  check("Core plan limit blocks a second till", till2.status >= 400 && /plan allows 1/.test(till2.json?.error ?? ""), till2.json?.error ?? `HTTP ${till2.status}`);

  const cashier = new Client();
  const cl = await cashier.call("/api/auth/login", { body: { email: emails.cashier, password: pw, deviceId } });
  check("cashier signs in on the same till", cl.status === 200 && cl.json?.role === "cashier", `HTTP ${cl.status} ${cl.json?.error ?? ""}`);
  const ci = await cashier.call("/api/manage", { body: { action: "inviteStaff", email: "x@example.com", role: "owner" } });
  check("cashier cannot add staff", ci.status === 403, `HTTP ${ci.status}`);
  const ca = await cashier.call("/api/admin");
  check("cashier cannot open the admin console", ca.status === 401 || ca.status === 403, `HTTP ${ca.status}`);
  const sy = await cashier.call("/api/sync", { body: { ops: [] } });
  check("till sync endpoint accepts a batch", sy.status === 200 && Array.isArray(sy.json?.results), `HTTP ${sy.status}`);
  const hb = await cashier.call("/api/heartbeat", { body: { appVersion: "0.3.0", pendingCount: 0, rejectedCount: 0, storageFreeMb: 1000 } });
  check("till heartbeat recorded", hb.status === 200, `HTTP ${hb.status} ${hb.json?.error ?? ""}`);

  // ------------------------------------------------------------ 5. jobs
  const job = (p: string, auth?: string) => new Client().call(p, { method: "POST", headers: auth ? { authorization: auth } : {} });
  for (const p of ["/api/jobs/subscriptions", "/api/jobs/alerts", "/api/jobs/market"]) {
    const r = await job(p, `Bearer ${process.env.MTK_JOB_SECRET}`);
    check(`job ${p} runs with the secret`, r.status === 200, `HTTP ${r.status} ${r.text.slice(0, 120)}`);
  }
  check("job refused without the secret", (await job("/api/jobs/market")).status === 401);

  // ------------------------------------------------------------ 6. Supabase REST surface (anon key)
  const rest = (path: string, body?: unknown) => fetch(`${SB}/rest/v1${path}`, { method: body ? "POST" : "GET", headers: { apikey: ANON, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const r1 = await rest("/rpc/admin_create_tenant", { p_name: "x", p_branch: "x", p_city: "x", p_plan: "core", p_owner: created[1], p_till: "x", p_reason: "xxx" });
  check("anonymous REST call to privileged RPC refused", r1.status === 401 || r1.status === 403 || r1.status === 404, `HTTP ${r1.status}`);
  const r2 = await rest("/tenants?select=id");
  const r2j = await r2.json().catch(() => null);
  check("anonymous REST read of tenants returns nothing (RLS)", Array.isArray(r2j) ? r2j.length === 0 : r2.status >= 400, `HTTP ${r2.status} ${JSON.stringify(r2j).slice(0, 80)}`);
  const r3 = await rest("/rpc/market_search", { p_query: "para", p_lat: 31.5, p_lng: 74.3, p_limit: 5 });
  check("public marketplace search still works anonymously", r3.status === 200, `HTTP ${r3.status}`);

  // ------------------------------------------------------------ 7. e-mail flows (Supabase mailer)
  const rec = await new Client().call("/api/auth/recover", { body: { email: emails.owner } });
  check("password reset request accepted", rec.status === 200, `HTTP ${rec.status} ${rec.json?.error ?? rec.json?.message ?? ""}`);
  const newInv = await owner.call("/api/manage", { body: { action: "inviteStaff", email: `${tag}-new@example.com`, role: "pharmacist" } });
  console.log(`INFO  invitation e-mail to a brand-new address → HTTP ${newInv.status} ${newInv.json?.error ?? (newInv.json?.invited ? "invited" : "")}`);
} catch (err) {
  failures++;
  console.log(`FAIL  unexpected error: ${err instanceof Error ? err.stack : String(err)}`);
} finally {
  // ------------------------------------------------------------ cleanup: e2e accounts (memberships/admin rows cascade)
  const { rows } = await db.query<{ id: string }>("select id from auth.users where email like $1", [`${tag}-%`]);
  for (const id of new Set([...created, ...rows.map((r) => r.id)])) await adminApi(`/users/${id}`, { method: "DELETE" });
  console.log(`cleanup: deleted ${new Set([...created, ...rows.map((r) => r.id)]).size} e2e auth account(s)`);
  if (uploaded.length) {
    const r = await fetch(`${SB}/storage/v1/object/${process.env.MTK_STORAGE_BUCKET ?? "mtk-private"}`, {
      method: "DELETE", headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json" }, body: JSON.stringify({ prefixes: uploaded }),
    });
    console.log(`cleanup: removed ${uploaded.length} test file(s) from storage (HTTP ${r.status})`);
  }
  if (tenantId && /^[0-9a-f-]{36}$/.test(tenantId)) {
    const tables = ["notification_log", "operation_conflicts", "operations", "memberships", "devices", "subscriptions", "branches"];
    const deletes = tables.map((t) => `delete from public.${t} where tenant_id = '${tenantId}';`).join("\n");
    await db.exec(`begin;\n${deletes}\ndelete from public.tenants where id = '${tenantId}' and name like 'E2E Test Pharmacy %';\ncommit;`)
      .then(() => console.log(`cleanup: removed test pharmacy ${tenantId}`))
      .catch((e: unknown) => console.log(`cleanup: test pharmacy ${tenantId} left in place (${e instanceof Error ? e.message.slice(0, 120) : e})`));
  }
  await close();
  console.log(failures ? `\n${failures} FAILED` : "\nALL E2E CHECKS PASSED");
  process.exitCode = failures ? 1 : 0;
}
