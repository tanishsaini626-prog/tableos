import crypto from "crypto";

/**
 * Server-only AES-256-GCM encryption helper for per-restaurant payment credentials.
 * Never import this module into client components.
 */

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const PAYLOAD_VERSION = "v1";

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("lib/crypto.ts is strictly server-only.");
  }
}

function deriveEncryptionKey(): Buffer {
  assertServerOnly();
  const explicitKey = process.env.PAYMENT_CONFIG_ENCRYPTION_KEY?.trim();
  if (explicitKey) {
    return crypto.createHash("sha256").update(explicitKey, "utf8").digest();
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceRoleKey) {
    return crypto
      .createHash("sha256")
      .update(`tableos:payment-config:v1:${serviceRoleKey}`, "utf8")
      .digest();
  }

  // Local Demo Mode fallback when neither env var is configured
  return crypto
    .createHash("sha256")
    .update("tableos:payment-config:local-demo-fallback", "utf8")
    .digest();
}

export function encryptSecret(plaintext: string): string {
  const key = deriveEncryptionKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    PAYLOAD_VERSION,
    iv.toString("base64"),
    authTag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

export function decryptSecret(payload: string): string {
  const key = deriveEncryptionKey();
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== PAYLOAD_VERSION) {
    throw new Error("Invalid encrypted secret payload format.");
  }

  const iv = Buffer.from(parts[1], "base64");
  const authTag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function maskSecret(secret: string | null | undefined): string | null {
  const trimmed = secret?.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 4) return "••••••••";
  return `••••••••${trimmed.slice(-4)}`;
}

export type RazorpayKeyMode = "test" | "live" | null;

export function detectRazorpayKeyMode(
  keyId: string | null | undefined
): RazorpayKeyMode {
  const trimmed = keyId?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("rzp_test_")) return "test";
  if (trimmed.startsWith("rzp_live_")) return "live";
  return null;
}

export function isValidRazorpayKeyId(keyId: string | null | undefined): boolean {
  const trimmed = keyId?.trim();
  if (!trimmed) return false;
  return /^rzp_(test|live)_[A-Za-z0-9]+$/.test(trimmed);
}
