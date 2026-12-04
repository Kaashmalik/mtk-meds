import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, normalize } from "node:path";
import { NextResponse } from "next/server";
import { addPrescription, prescriptionFile } from "@mtk/server";
import { getCustomerId, requireCustomer } from "@/lib/customer";
import { exportDir, getDb, getSessionUser } from "@/lib/server";

export const dynamic = "force-dynamic";

const rxDir = () => process.env.MTK_RX_DIR ?? join(exportDir(), "..", "rx");
const MAX = 8 * 1024 * 1024;
const KINDS = [{ ext: "jpg", type: "image/jpeg", magic: [0xff, 0xd8, 0xff] }, { ext: "png", type: "image/png", magic: [0x89, 0x50, 0x4e, 0x47] }, { ext: "pdf", type: "application/pdf", magic: [0x25, 0x50, 0x44, 0x46] }];

/** Upload a prescription: private to the customer until they share it with one pharmacy for one order. */
export async function POST(request: Request) {
  const customer = await requireCustomer();
  if (customer instanceof Response) return customer;
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "choose a photo or PDF" }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "file is over 8 MB" }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = KINDS.find((k) => k.magic.every((b, i) => bytes[i] === b));
  if (!kind) return NextResponse.json({ error: "use a JPG, PNG or PDF" }, { status: 415 });
  const rel = `rx/${randomUUID()}.${kind.ext}`;
  mkdirSync(rxDir(), { recursive: true, mode: 0o700 });
  writeFileSync(join(rxDir(), rel.slice(3)), bytes, { mode: 0o600 });
  return NextResponse.json({ id: await addPrescription(await getDb(), customer, rel) });
}

/** View a prescription: its customer, or a pharmacist of the pharmacy it was shared with (RLS decides). Never cached. */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  // Either identity may be present on a shared computer; each is checked on its own under RLS.
  const ids = (await Promise.all([getSessionUser().then((u) => u.userId, () => null), getCustomerId().catch(() => null)])).filter((x): x is string => !!x);
  if (ids.length === 0) return NextResponse.json({ error: "sign in" }, { status: 401 });
  const db = await getDb();
  let rel: string | null = null;
  for (const uid of ids) { rel ??= await prescriptionFile(db, uid, id).catch(() => null); }
  if (!rel) return NextResponse.json({ error: "not found" }, { status: 404 });
  const root = normalize(rxDir());
  const file = normalize(join(root, rel.replace(/^rx\//, "")));
  if (!file.startsWith(root) || !existsSync(file)) return NextResponse.json({ error: "file missing" }, { status: 410 });
  const kind = KINDS.find((k) => file.endsWith(`.${k.ext}`))!;
  return new Response(readFileSync(file), { headers: { "content-type": kind.type, "cache-control": "private, no-store", "content-disposition": "inline" } });
}
