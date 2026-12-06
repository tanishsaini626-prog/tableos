import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import type { MemberRole } from "@/lib/types";

interface VerifyPinRequest {
  restaurantId?: string;
  pin?: string;
  allowedRoles?: MemberRole[];
}

export async function POST(request: Request) {
  // Strict rate limit: 10 attempts per 5 minutes per IP to stop 4-digit PIN brute-forcing
  const rl = checkRateLimit(request, "ops-verify-pin", 10, 5 * 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const body = (await request.json()) as VerifyPinRequest;
    const restaurantId = body.restaurantId?.trim() ?? "";
    const pin = body.pin?.trim() ?? "";
    const allowedRoles =
      Array.isArray(body.allowedRoles) && body.allowedRoles.length > 0
        ? body.allowedRoles
        : (["owner", "staff", "kitchen"] as MemberRole[]);

    if (!restaurantId || !/^\d{4}$/.test(pin)) {
      return NextResponse.json(
        { ok: false, error: "Valid restaurantId and 4-digit PIN are required." },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { ok: false, mode: "demo", error: "Supabase service role not configured." },
        { status: 503 }
      );
    }

    const { data, error } = await admin
      .from("restaurant_members")
      .select("id, restaurant_id, name, role, is_active")
      .eq("restaurant_id", restaurantId)
      .eq("pin_code", pin)
      .eq("is_active", true)
      .in("role", allowedRoles)
      .limit(1)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { ok: false, error: "PIN verification failed." },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        { ok: false, error: "Invalid or disabled PIN." },
        { status: 401 }
      );
    }

    // Never return pin_code, email, or other sensitive fields
    return NextResponse.json({
      ok: true,
      member: {
        id: data.id as string,
        restaurant_id: data.restaurant_id as string,
        name: data.name as string,
        role: data.role as MemberRole,
        is_active: Boolean(data.is_active),
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
