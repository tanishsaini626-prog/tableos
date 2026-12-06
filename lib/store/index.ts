import type { DataMode } from "../types";
import { LocalDemoAdapter } from "./local-adapter";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";
import { SupabaseAdapter } from "./supabase-adapter";
import type { RestaurantDataClient } from "./types";

let cachedClient: RestaurantDataClient | null = null;

export function getDataMode(): DataMode {
  return isSupabaseConfigured() ? "supabase" : "local-demo";
}

export function getDataClient(): RestaurantDataClient {
  if (cachedClient) return cachedClient;

  const supabase = getSupabaseClient();
  if (supabase) {
    cachedClient = new SupabaseAdapter(supabase);
  } else {
    cachedClient = new LocalDemoAdapter();
  }

  return cachedClient;
}

export function formatMoney(amount: number, currency: string): string {
  if (currency === "₹") {
    return `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${currency}${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export * from "./types";
export { SEED_IDS, createSeedTenants } from "./seed";
export { isSupabaseConfigured } from "./supabase";
