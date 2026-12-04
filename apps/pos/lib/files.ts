import "server-only";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

/**
 * Private file storage for prescriptions, payment proofs and pharmacy exports.
 * - Production (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY): a PRIVATE Supabase Storage bucket
 *   (MTK_STORAGE_BUCKET, default `mtk-private`), reached only with the server-side service key.
 *   Serverless hosts (Vercel) have no lasting disk, so files must not live on the server.
 * - Development, or MTK_FILE_STORE=disk: a local folder (MTK_DATA_DIR, default <repo>/.data/files).
 * Keys look like `rx/<uuid>.jpg`, `proofs/<uuid>.pdf`, `exports/<tenant>/<id>.json`.
 */
const KEY = /^(rx|proofs|exports)\/[0-9a-f-]{36}(\/[0-9a-f-]{36})?\.(jpg|png|pdf|json)$/;

function supabase(): { url: string; key: string; bucket: string } | null {
  if (process.env.MTK_FILE_STORE === "disk") return null;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    if (process.env.NODE_ENV === "production" && process.env.MTK_FILE_STORE !== "disk") {
      throw new Error("file storage needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or MTK_FILE_STORE=disk with a lasting volume)");
    }
    return null;
  }
  return { url: url.replace(/\/$/, ""), key, bucket: process.env.MTK_STORAGE_BUCKET ?? "mtk-private" };
}

const diskRoot = () => normalize(process.env.MTK_DATA_DIR ?? join(process.cwd(), "../../.data/files"));
function diskPath(key: string): string {
  const root = diskRoot();
  const file = normalize(join(root, key));
  if (!file.startsWith(root)) throw new Error("bad file key");
  return file;
}
function checkKey(key: string): void {
  if (!KEY.test(key)) throw new Error("bad file key");
}
const objectPath = (key: string) => key.split("/").map(encodeURIComponent).join("/");

/** Store a new file. Never overwrites (keys are random). */
export async function putFile(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
  checkKey(key);
  const s = supabase();
  if (!s) {
    const file = diskPath(key);
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(file, bytes, { mode: 0o600 });
    return;
  }
  const res = await fetch(`${s.url}/storage/v1/object/${s.bucket}/${objectPath(key)}`, {
    method: "POST",
    headers: { apikey: s.key, authorization: `Bearer ${s.key}`, "content-type": contentType, "x-upsert": "false", "cache-control": "no-store" },
    body: bytes as unknown as BodyInit,
  });
  if (!res.ok) throw new Error(`file storage answered ${res.status} to an upload`);
}

/** Read a stored file, or null when it does not exist. */
export async function getFile(key: string): Promise<Uint8Array | null> {
  checkKey(key);
  const s = supabase();
  if (!s) {
    const file = diskPath(key);
    return existsSync(file) ? new Uint8Array(readFileSync(file)) : null;
  }
  const res = await fetch(`${s.url}/storage/v1/object/authenticated/${s.bucket}/${objectPath(key)}`, {
    headers: { apikey: s.key, authorization: `Bearer ${s.key}` }, cache: "no-store",
  });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`file storage answered ${res.status} to a download`);
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * A short-lived (60 s) download link for a large file, so it does not pass through the
 * app (serverless responses are size-limited). null = serve the bytes directly (disk mode).
 */
export async function signedDownload(key: string, filename: string): Promise<string | null> {
  checkKey(key);
  const s = supabase();
  if (!s) return null;
  const res = await fetch(`${s.url}/storage/v1/object/sign/${s.bucket}/${objectPath(key)}`, {
    method: "POST",
    headers: { apikey: s.key, authorization: `Bearer ${s.key}`, "content-type": "application/json" },
    body: JSON.stringify({ expiresIn: 60 }),
  });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`file storage answered ${res.status} to a download link`);
  const { signedURL } = (await res.json()) as { signedURL?: string };
  if (!signedURL) throw new Error("file storage returned no download link");
  return `${s.url}/storage/v1${signedURL}&download=${encodeURIComponent(filename)}`;
}

/** True when files live in Supabase Storage (download through signed links). */
export const usesObjectStorage = () => supabase() !== null;
