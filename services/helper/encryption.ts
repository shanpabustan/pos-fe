// app/core/utils/encryption.ts
import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const IV_LEN = 12;
const TAG_LEN = 16;

let cachedKey: Buffer | null = null;
function getKey(): Buffer {
  if (cachedKey) return cachedKey;
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) throw new Error("ENCRYPTION_KEY is not set");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error("ENCRYPTION_KEY must be 32 random bytes, base64-encoded");
  }
  cachedKey = key;
  return key;
}

export function encryptData(plaintext: string): string {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64url");
}

export function decryptData(payload: string): string | null {
  try {
    const buf = Buffer.from(payload, "base64url");
    if (buf.length <= IV_LEN + TAG_LEN) return null;

    const decipher = createDecipheriv(
      "aes-256-gcm",
      getKey(),
      buf.subarray(0, IV_LEN),
    );
    decipher.setAuthTag(buf.subarray(IV_LEN, IV_LEN + TAG_LEN));

    const pt = Buffer.concat([
      decipher.update(buf.subarray(IV_LEN + TAG_LEN)),
      decipher.final(),
    ]);
    return pt.toString("utf8");
  } catch {
    return null; // tampered, wrong key, or malformed
  }
}