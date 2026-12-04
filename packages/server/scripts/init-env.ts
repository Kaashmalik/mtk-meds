// Create or complete the git-ignored .env.production.local for a deploy:
//   pnpm env:init
// - generates the till-entitlement signing key pair (P-256) and the job secret, once;
// - fetches SUPABASE_URL / anon / service-role keys through the Management API token.
// Existing values are never overwritten, so the key pair stays stable (tills trust it).
// Secrets are written only to the file (mode 600), never printed.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadEnvFiles, repoRoot } from "./connect.ts";

loadEnvFiles();
const file = join(repoRoot, ".env.production.local");
const current = new Map<string, string>();
if (existsSync(file)) {
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) current.set(m[1]!, m[2]!);
  }
}
const added: string[] = [];
const put = (k: string, v: string) => { if (!current.get(k)) { current.set(k, v); added.push(k); } };

if (!current.get("MTK_ENTITLEMENT_PRIVATE_JWK")) {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  put("MTK_ENTITLEMENT_PRIVATE_JWK", JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }));
  put("NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK", JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }));
}
put("MTK_JOB_SECRET", randomBytes(32).toString("base64url"));
put("MTK_AUTH_MODE", "supabase");
put("NODE_ENV", "production");

const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF;
if (token && ref) {
  put("SUPABASE_URL", `https://${ref}.supabase.co`);
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/api-keys?reveal=true`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`could not read API keys (${res.status})`);
  const keys = (await res.json()) as { name: string; api_key?: string | null; type?: string }[];
  const anon = keys.find((k) => k.name === "anon")?.api_key;
  const service = keys.find((k) => k.name === "service_role")?.api_key;
  if (anon) put("SUPABASE_ANON_KEY", anon);
  if (service) put("SUPABASE_SERVICE_ROLE_KEY", service);
}

const order = ["NODE_ENV", "MTK_AUTH_MODE", "MTK_PUBLIC_URL", "DATABASE_URL", "DATABASE_CA_CERT", "SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY",
  "MTK_ENTITLEMENT_PRIVATE_JWK", "NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK", "MTK_JOB_SECRET"];
const keysSorted = [...order.filter((k) => current.has(k)), ...[...current.keys()].filter((k) => !order.includes(k))];
writeFileSync(file, `# MTK Meds production environment — SECRET. Git-ignored. Generated/kept by \`pnpm env:init\`.\n${keysSorted.map((k) => `${k}=${current.get(k)}`).join("\n")}\n`, { mode: 0o600 });
const missing = ["MTK_PUBLIC_URL", "DATABASE_URL"].filter((k) => !current.get(k));
console.log(`${file}\nadded: ${added.length ? added.join(", ") : "nothing (all present)"}`);
if (missing.length) console.log(`still to fill in by hand: ${missing.join(", ")} (see docs/runbooks/deploy.md)`);
