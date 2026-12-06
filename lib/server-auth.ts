import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "./supabase-admin";
import type { MemberRole } from "./types";

/**
 * Server-only authentication & tenant RBAC helper for Next.js API Route Handlers.
 * In Local Demo Mode (when Supabase service role is not configured), gracefully
 * allows demo execution so /demo/[slug] and local workflows keep working.
 */

export function extractAccessToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  // Fallback: check Supabase auth cookie if present
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;

  const cookies = cookieHeader.split(";").map((c) => c.trim());
  for (const part of cookies) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const name = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!name.includes("auth-token")) continue;

    try {
      const decoded = decodeURIComponent(rawVal);
      const parsed = JSON.parse(decoded) as
        | { access_token?: string }
        | [string, ...unknown[]];
      if (Array.isArray(parsed) && typeof parsed[0] === "string") {
        return parsed[0];
      }
      if (!Array.isArray(parsed) && typeof parsed.access_token === "string") {
        return parsed.access_token;
      }
    } catch {
      // Ignore malformed cookie values
    }
  }

  return null;
}

export type AuthCheckResult =
  | {
      ok: true;
      mode: "demo" | "live";
      userId: string | null;
      role: MemberRole;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export async function requireRestaurantRole(
  request: Request,
  restaurantId: string,
  allowedRoles: MemberRole[]
): Promise<AuthCheckResult> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return { ok: true, mode: "demo", userId: null, role: "owner" };
  }

  const token = extractAccessToken(request);
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required. Missing Bearer token." },
        { status: 401 }
      ),
    };
  }

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid or expired authentication token." },
        { status: 401 }
      ),
    };
  }

  const userId = userData.user.id;

  // Onboarding pre-creation checkout: caller just needs a valid authenticated session
  if (restaurantId.startsWith("pending-")) {
    return { ok: true, mode: "live", userId, role: "owner" };
  }

  // 1. Check direct restaurant ownership
  if (allowedRoles.includes("owner")) {
    const { data: rest } = await admin
      .from("restaurants")
      .select("owner_id")
      .eq("id", restaurantId)
      .maybeSingle();

    if (rest && rest.owner_id === userId) {
      return { ok: true, mode: "live", userId, role: "owner" };
    }
  }

  // 2. Check active restaurant_members row
  const { data: member } = await admin
    .from("restaurant_members")
    .select("role, is_active")
    .eq("restaurant_id", restaurantId)
    .eq("user_id", userId)
    .eq("is_active", true)
    .in("role", allowedRoles)
    .maybeSingle();

  if (member) {
    return {
      ok: true,
      mode: "live",
      userId,
      role: member.role as MemberRole,
    };
  }

  return {
    ok: false,
    response: NextResponse.json(
      { error: "Forbidden: insufficient role for this restaurant." },
      { status: 403 }
    ),
  };
}

export async function getOptionalStaffOrOwner(
  request: Request,
  restaurantId: string
): Promise<{ userId: string; role: MemberRole } | null> {
  const admin = getSupabaseAdminClient();
  if (!admin) return null;

  const token = extractAccessToken(request);
  if (!token) return null;

  const { data: userData, error } = await admin.auth.getUser(token);
  if (error || !userData.user) return null;

  const userId = userData.user.id;
  const { data: rest } = await admin
    .from("restaurants")
    .select("owner_id")
    .eq("id", restaurantId)
    .maybeSingle();
  if (rest && rest.owner_id === userId) {
    return { userId, role: "owner" };
  }

  const { data: member } = await admin
    .from("restaurant_members")
    .select("role")
    .eq("restaurant_id", restaurantId)
    .eq("user_id", userId)
    .eq("is_active", true)
    .in("role", ["owner", "staff"])
    .maybeSingle();

  return member ? { userId, role: member.role as MemberRole } : null;
}
