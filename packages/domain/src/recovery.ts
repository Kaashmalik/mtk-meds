import { canonicalJson, fromBase64Url, sha256Hex, toBase64Url } from "./canonical";
import type { Operation } from "./outbox";

/**
 * Encrypted recovery export (Master §3, §4).
 * Cloud backups only cover what reached the server. If a till is lost before it
 * syncs, the only copy of those bills is on the device. This export preserves the
 * ORIGINAL operation identities so replaying it is idempotent (no duplicates).
 * AES-GCM-256 with a key derived from a passphrase (PBKDF2-SHA-256).
 * A CSV report is NOT a replayable backup.
 */
export interface RecoveryFile {
  format: "mtk-recovery";
  version: 1;
  tenantId: string;
  deviceId: string;
  createdAt: string;
  operationCount: number;
  /** SHA-256 of the canonical plaintext, checked after decryption. */
  checksum: string;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  cipher: { name: "AES-GCM"; iv: string; data: string };
}

const ITERATIONS = 310_000; // OWASP 2023+ guidance for PBKDF2-SHA-256
const MIN_PASSPHRASE = 10;

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const subtle = globalThis.crypto.subtle;
  const base = await subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function createRecoveryFile(
  ops: readonly Operation[],
  meta: { tenantId: string; deviceId: string },
  passphrase: string,
  now = new Date(),
): Promise<RecoveryFile> {
  if (passphrase.length < MIN_PASSPHRASE) throw new Error(`passphrase must be at least ${MIN_PASSPHRASE} characters`);
  const plaintext = canonicalJson({ ops });
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const aad = new TextEncoder().encode(`${meta.tenantId}:${meta.deviceId}`);
  const data = new Uint8Array(
    await globalThis.crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, key, new TextEncoder().encode(plaintext)),
  );
  return {
    format: "mtk-recovery",
    version: 1,
    tenantId: meta.tenantId,
    deviceId: meta.deviceId,
    createdAt: now.toISOString(),
    operationCount: ops.length,
    checksum: await sha256Hex(plaintext),
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations: ITERATIONS, salt: toBase64Url(salt) },
    cipher: { name: "AES-GCM", iv: toBase64Url(iv), data: toBase64Url(data) },
  };
}

export class RecoveryError extends Error {
  override name = "RecoveryError";
}

/** Decrypt and verify. Wrong passphrase, tampering or a mismatched header all fail closed. */
export async function openRecoveryFile(file: RecoveryFile, passphrase: string): Promise<Operation[]> {
  if (file.format !== "mtk-recovery" || file.version !== 1) throw new RecoveryError("not an MTK Meds recovery file");
  const key = await deriveKey(passphrase, fromBase64Url(file.kdf.salt), file.kdf.iterations);
  const aad = new TextEncoder().encode(`${file.tenantId}:${file.deviceId}`);
  let plaintext: string;
  try {
    const buf = await globalThis.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64Url(file.cipher.iv), additionalData: aad },
      key,
      fromBase64Url(file.cipher.data),
    );
    plaintext = new TextDecoder().decode(buf);
  } catch {
    throw new RecoveryError("wrong passphrase or the file was altered");
  }
  if ((await sha256Hex(plaintext)) !== file.checksum) throw new RecoveryError("checksum mismatch");
  const { ops } = JSON.parse(plaintext) as { ops: Operation[] };
  if (ops.length !== file.operationCount) throw new RecoveryError("operation count mismatch");
  if (ops.some((o) => o.tenantId !== file.tenantId || o.deviceId !== file.deviceId)) {
    throw new RecoveryError("file contains operations from another pharmacy or device");
  }
  return ops;
}
