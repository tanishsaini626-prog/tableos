import {
  decryptSecret,
  detectRazorpayKeyMode,
  encryptSecret,
  maskSecret,
  type RazorpayKeyMode,
} from "./crypto";
import { getSupabaseAdminClient } from "./supabase-admin";

/**
 * Server-only helper for per-restaurant BYOK Razorpay credentials.
 * In Supabase Production Mode, reads/writes encrypted keys in `restaurant_payment_configs`
 * via `service_role`. In Local Demo Mode, keeps a lightweight in-memory store.
 */

export interface PaymentConfigRow {
  restaurant_id: string;
  razorpay_key_id: string | null;
  razorpay_key_secret_enc: string | null;
  online_payments_enabled: boolean;
  updated_at: string;
}

export interface PublicOwnerPaymentConfig {
  configured: boolean;
  onlinePaymentsEnabled: boolean;
  razorpayKeyId: string | null;
  maskedSecret: string | null;
  keyMode: RazorpayKeyMode;
  updatedAt: string | null;
  mode: "live" | "demo";
}

export type ResolvedGuestRazorpayConfig =
  | {
      status: "ready";
      source: "restaurant" | "platform_fallback";
      keyId: string;
      keySecret: string;
      keyMode: RazorpayKeyMode;
    }
  | {
      status: "demo";
      source: "demo";
    }
  | {
      status: "unconfigured";
      source: "unconfigured";
    };

// Persist demo configs across hot reloads in dev mode
const globalDemoStore = globalThis as typeof globalThis & {
  __tableosDemoPaymentConfigs?: Map<string, PaymentConfigRow>;
};

function getDemoStore(): Map<string, PaymentConfigRow> {
  if (!globalDemoStore.__tableosDemoPaymentConfigs) {
    globalDemoStore.__tableosDemoPaymentConfigs = new Map();
  }
  return globalDemoStore.__tableosDemoPaymentConfigs;
}

export function isPlatformGuestPaymentFallbackAllowed(): boolean {
  return process.env.ALLOW_PLATFORM_GUEST_PAYMENT_FALLBACK?.trim().toLowerCase() === "true";
}

function formatMaskedConfig(
  row: PaymentConfigRow | null,
  mode: "live" | "demo"
): PublicOwnerPaymentConfig {
  if (!row || !row.razorpay_key_id || !row.razorpay_key_secret_enc) {
    return {
      configured: false,
      onlinePaymentsEnabled: false,
      razorpayKeyId: row?.razorpay_key_id ?? null,
      maskedSecret: null,
      keyMode: detectRazorpayKeyMode(row?.razorpay_key_id),
      updatedAt: row?.updated_at ?? null,
      mode,
    };
  }

  let maskedSecret: string | null = "••••••••";
  try {
    const plain = decryptSecret(row.razorpay_key_secret_enc);
    maskedSecret = maskSecret(plain);
  } catch {
    maskedSecret = "••••••••";
  }

  return {
    configured: true,
    onlinePaymentsEnabled: Boolean(row.online_payments_enabled),
    razorpayKeyId: row.razorpay_key_id,
    maskedSecret,
    keyMode: detectRazorpayKeyMode(row.razorpay_key_id),
    updatedAt: row.updated_at,
    mode,
  };
}

export async function getOwnerPaymentConfig(
  restaurantId: string
): Promise<PublicOwnerPaymentConfig> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    const row = getDemoStore().get(restaurantId) ?? null;
    return formatMaskedConfig(row, "demo");
  }

  const { data, error } = await admin
    .from("restaurant_payment_configs")
    .select(
      "restaurant_id, razorpay_key_id, razorpay_key_secret_enc, online_payments_enabled, updated_at"
    )
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (error) {
    // Gracefully handle fresh DBs where schema migration hasn't run yet
    if (error.code === "42P01" || error.code === "PGRST205") {
      return formatMaskedConfig(null, "live");
    }
    throw error;
  }

  return formatMaskedConfig((data as PaymentConfigRow | null) ?? null, "live");
}

export async function upsertOwnerPaymentConfig(input: {
  restaurantId: string;
  razorpayKeyId?: string | null;
  razorpayKeySecret?: string | null;
  onlinePaymentsEnabled?: boolean;
}): Promise<PublicOwnerPaymentConfig> {
  const admin = getSupabaseAdminClient();
  const now = new Date().toISOString();

  if (!admin) {
    const store = getDemoStore();
    const existing = store.get(input.restaurantId) ?? null;
    const nextKeyId = input.razorpayKeyId?.trim() || existing?.razorpay_key_id || null;
    const nextSecretEnc = input.razorpayKeySecret?.trim()
      ? encryptSecret(input.razorpayKeySecret.trim())
      : existing?.razorpay_key_secret_enc ?? null;

    if (!nextKeyId || !nextSecretEnc) {
      throw new Error(
        "Please provide both a valid Razorpay Key ID and Razorpay Key Secret."
      );
    }

    const row: PaymentConfigRow = {
      restaurant_id: input.restaurantId,
      razorpay_key_id: nextKeyId,
      razorpay_key_secret_enc: nextSecretEnc,
      online_payments_enabled:
        typeof input.onlinePaymentsEnabled === "boolean"
          ? input.onlinePaymentsEnabled
          : existing?.online_payments_enabled ?? true,
      updated_at: now,
    };
    store.set(input.restaurantId, row);
    return formatMaskedConfig(row, "demo");
  }

  const { data: existingRow, error: fetchErr } = await admin
    .from("restaurant_payment_configs")
    .select(
      "restaurant_id, razorpay_key_id, razorpay_key_secret_enc, online_payments_enabled, updated_at"
    )
    .eq("restaurant_id", input.restaurantId)
    .maybeSingle();

  if (fetchErr) {
    if (fetchErr.code === "42P01" || fetchErr.code === "PGRST205") {
      throw new Error(
        "Payment config table not found. Please run the latest supabase/schema.sql migration."
      );
    }
    throw fetchErr;
  }

  const existing = (existingRow as PaymentConfigRow | null) ?? null;
  const nextKeyId = input.razorpayKeyId?.trim() || existing?.razorpay_key_id || null;
  const nextSecretEnc = input.razorpayKeySecret?.trim()
    ? encryptSecret(input.razorpayKeySecret.trim())
    : existing?.razorpay_key_secret_enc ?? null;

  if (!nextKeyId) {
    throw new Error("Please enter a valid Razorpay Key ID (rzp_test_... or rzp_live_...).");
  }
  if (!nextSecretEnc) {
    throw new Error("Please enter your Razorpay Key Secret.");
  }

  const payload = {
    restaurant_id: input.restaurantId,
    razorpay_key_id: nextKeyId,
    razorpay_key_secret_enc: nextSecretEnc,
    online_payments_enabled:
      typeof input.onlinePaymentsEnabled === "boolean"
        ? input.onlinePaymentsEnabled
        : existing?.online_payments_enabled ?? true,
    updated_at: now,
  };

  const { data: upserted, error: upsertErr } = await admin
    .from("restaurant_payment_configs")
    .upsert(payload, { onConflict: "restaurant_id" })
    .select(
      "restaurant_id, razorpay_key_id, razorpay_key_secret_enc, online_payments_enabled, updated_at"
    )
    .single();

  if (upsertErr) throw upsertErr;

  return formatMaskedConfig(upserted as PaymentConfigRow, "live");
}

export async function clearOwnerPaymentConfig(
  restaurantId: string
): Promise<PublicOwnerPaymentConfig> {
  const admin = getSupabaseAdminClient();
  const now = new Date().toISOString();

  if (!admin) {
    // Keep a disabled record in demo store so guest view reflects disconnected Cash-only state if tested
    const row: PaymentConfigRow = {
      restaurant_id: restaurantId,
      razorpay_key_id: null,
      razorpay_key_secret_enc: null,
      online_payments_enabled: false,
      updated_at: now,
    };
    getDemoStore().set(restaurantId, row);
    return formatMaskedConfig(null, "demo");
  }

  const { error } = await admin
    .from("restaurant_payment_configs")
    .upsert(
      {
        restaurant_id: restaurantId,
        razorpay_key_id: null,
        razorpay_key_secret_enc: null,
        online_payments_enabled: false,
        updated_at: now,
      },
      { onConflict: "restaurant_id" }
    );

  if (error && error.code !== "42P01" && error.code !== "PGRST205") {
    throw error;
  }

  return formatMaskedConfig(null, "live");
}

/**
 * Resolves the Razorpay credentials for guest table payments.
 * Compliance Safeguard: In Supabase Production Mode, NEVER silently fall back
 * to TableOS platform RAZORPAY_KEY_ID/SECRET unless
 * ALLOW_PLATFORM_GUEST_PAYMENT_FALLBACK === "true".
 */
export async function resolveGuestRazorpayCredentials(
  restaurantId: string
): Promise<ResolvedGuestRazorpayConfig> {
  const admin = getSupabaseAdminClient();

  if (!admin) {
    // Local Demo Mode: if owner explicitly disabled/disconnected in settings, reflect unconfigured;
    // otherwise keep demo checkout working seamlessly out of the box.
    const demoRow = getDemoStore().get(restaurantId);
    if (demoRow && !demoRow.online_payments_enabled) {
      return { status: "unconfigured", source: "unconfigured" };
    }
    return { status: "demo", source: "demo" };
  }

  const { data, error } = await admin
    .from("restaurant_payment_configs")
    .select(
      "restaurant_id, razorpay_key_id, razorpay_key_secret_enc, online_payments_enabled, updated_at"
    )
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (!error && data) {
    const row = data as PaymentConfigRow;
    if (row.online_payments_enabled && row.razorpay_key_id && row.razorpay_key_secret_enc) {
      try {
        const keySecret = decryptSecret(row.razorpay_key_secret_enc);
        if (keySecret) {
          return {
            status: "ready",
            source: "restaurant",
            keyId: row.razorpay_key_id,
            keySecret,
            keyMode: detectRazorpayKeyMode(row.razorpay_key_id),
          };
        }
      } catch {
        // Decryption failed (e.g., encryption key rotated); fall through to safeguard check
      }
    }
  }

  if (isPlatformGuestPaymentFallbackAllowed()) {
    const platformKeyId = process.env.RAZORPAY_KEY_ID?.trim();
    const platformKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (platformKeyId && platformKeySecret) {
      return {
        status: "ready",
        source: "platform_fallback",
        keyId: platformKeyId,
        keySecret: platformKeySecret,
        keyMode: detectRazorpayKeyMode(platformKeyId),
      };
    }
  }

  return { status: "unconfigured", source: "unconfigured" };
}
