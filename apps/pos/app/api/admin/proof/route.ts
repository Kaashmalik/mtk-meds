import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { putFile } from "@/lib/files";

export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024; // serverless request bodies are capped at ~4.5 MB
/** File signatures, so a renamed executable is not accepted as "proof". */
const KINDS: { ext: string; type: string; magic: number[] }[] = [
  { ext: "jpg", type: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  { ext: "png", type: "image/png", magic: [0x89, 0x50, 0x4e, 0x47] },
  { ext: "pdf", type: "application/pdf", magic: [0x25, 0x50, 0x44, 0x46] },
];

/** Payment proof upload (billing admins). Stored in private file storage; never public. */
export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  if (admin.role !== "billing") return NextResponse.json({ error: "billing admins only" }, { status: 403 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "choose a file" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "file is over 4 MB" }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = KINDS.find((k) => k.magic.every((b, i) => bytes[i] === b));
  if (!kind) return NextResponse.json({ error: "proof must be a JPG, PNG or PDF" }, { status: 415 });
  const rel = `proofs/${randomUUID()}.${kind.ext}`;
  await putFile(rel, bytes, kind.type);
  return NextResponse.json({ path: rel });
}
