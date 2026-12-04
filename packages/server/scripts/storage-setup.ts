// Create (or check) the PRIVATE Supabase Storage bucket for prescriptions, payment proofs and exports.
//   pnpm storage:setup
// Uses SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env.production.local. Safe to re-run.
import { loadEnvFiles } from "./connect.ts";

loadEnvFiles();
const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const bucket = process.env.MTK_STORAGE_BUCKET ?? "mtk-private";
if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (pnpm env:init)");

const headers = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };
const settings = {
  public: false,
  file_size_limit: 50 * 1024 * 1024, // exports; uploads are limited to 4 MB by the app
  allowed_mime_types: ["image/jpeg", "image/png", "application/pdf", "application/json"],
};

const existing = await fetch(`${url}/storage/v1/bucket/${bucket}`, { headers });
if (existing.ok) {
  const b = (await existing.json()) as { public?: boolean };
  const res = await fetch(`${url}/storage/v1/bucket/${bucket}`, { method: "PUT", headers, body: JSON.stringify(settings) });
  if (!res.ok) throw new Error(`could not update bucket: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  console.log(`bucket ${bucket} exists${b.public ? " (WAS PUBLIC — now made private)" : ""}; settings checked`);
} else {
  const res = await fetch(`${url}/storage/v1/bucket`, { method: "POST", headers, body: JSON.stringify({ id: bucket, name: bucket, ...settings }) });
  if (!res.ok) throw new Error(`could not create bucket: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  console.log(`bucket ${bucket} created (private)`);
}

// The bucket must not be readable without the service key.
const anon = process.env.SUPABASE_ANON_KEY;
if (anon) {
  const probe = await fetch(`${url}/storage/v1/object/list/${bucket}`, {
    method: "POST", headers: { apikey: anon, authorization: `Bearer ${anon}`, "content-type": "application/json" }, body: JSON.stringify({ prefix: "" }),
  });
  const list = probe.ok ? ((await probe.json()) as unknown[]) : [];
  console.log(`anonymous listing: ${probe.ok && list.length > 0 ? "VISIBLE — check storage policies!" : "nothing visible (ok)"}`);
}
