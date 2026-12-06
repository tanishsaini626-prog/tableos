"use client";

import { getSupabaseClient } from "../store/supabase";

/**
 * Returns Authorization header with the active Supabase session access token
 * when running in Supabase Production Mode, or an empty object in Local Demo Mode.
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  const supabase = getSupabaseClient();
  if (!supabase) return {};

  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}
