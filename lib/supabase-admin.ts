import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { RestaurantBillingPatch } from "./billing";

/**
 * Server-only Supabase Service Role client.
 * NEVER import this module from any "use client" component.
 */

let cachedAdmin: SupabaseClient | null = null;

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (typeof window !== "undefined") {
    throw new Error("getSupabaseAdminClient() must only be called on the server.");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;

  if (!cachedAdmin) {
    cachedAdmin = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedAdmin;
}

/**
 * Idempotently updates a restaurant's subscription billing columns using the
 * Supabase service-role client. Returns true if persisted to Supabase, false in Demo Mode.
 */
export async function updateRestaurantBillingServer(
  restaurantId: string,
  patch: RestaurantBillingPatch
): Promise<boolean> {
  const admin = getSupabaseAdminClient();
  if (!admin) return false;

  const { error } = await admin
    .from("restaurants")
    .update(patch)
    .eq("id", restaurantId);

  if (error) throw error;
  return true;
}
