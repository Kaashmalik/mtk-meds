import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { exportDir } from "@/lib/server";

export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;
/** File signatures, so a renamed executable is not accepted as "proof". */
const KINDS: { ext: string; magic: number[] }[] = [
  { ext: "jpg", magic: [0xff, 0xd8, 0xff] },
  { ext: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
  { ext: "pdf", magic: [0x25, 0x50, 0x44, 0x46] },
];

/** Payment proof upload (billing admins). Stored privately next to exports; never public. */
export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  if (admin.role !== "billing") return NextResponse.json({ error: "billing admins only" }, { status: 403 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "choose a file" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "file is over 5 MB" }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = KINDS.find((k) => k.magic.every((b, i) => bytes[i] === b));
  if (!kind) return NextResponse.json({ error: "proof must be a JPG, PNG or PDF" }, { status: 415 });
  const rel = `proofs/${randomUUID()}.${kind.ext}`;
  const dir = join(exportDir(), "..", "proofs");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, rel.slice("proofs/".length)), bytes, { mode: 0o600 });
  return NextResponse.json({ path: rel });
}
