import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { requireRestaurantRole } from "@/lib/server-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

interface CreateAccountBody {
  restaurantId?: string;
  name?: string;
  email?: string;
  password?: string;
  role?: "staff" | "kitchen";
  pinCode?: string | null;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const rl = checkRateLimit(request, "team-create-account", 15, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const body = (await request.json()) as CreateAccountBody;
    const restaurantId = body.restaurantId?.trim() ?? "";
    const name = body.name?.trim() ?? "";
    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";
    const role = body.role;
    const pinCode = body.pinCode?.trim() || null;

    if (!restaurantId || !name || !email || !password) {
      return NextResponse.json(
        { error: "Missing required fields: restaurantId, name, email, password." },
        { status: 400 }
      );
    }

    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Temporary password must be at least 6 characters." },
        { status: 400 }
      );
    }

    if (role !== "staff" && role !== "kitchen") {
      return NextResponse.json(
        { error: 'Role must be "staff" or "kitchen".' },
        { status: 400 }
      );
    }

    if (pinCode && !/^\d{4}$/.test(pinCode)) {
      return NextResponse.json(
        { error: "Tablet PIN must be exactly 4 digits." },
        { status: 400 }
      );
    }

    // Enforce owner role in Supabase Production Mode
    const auth = await requireRestaurantRole(request, restaurantId, ["owner"]);
    if (!auth.ok) return auth.response;

    const admin = getSupabaseAdminClient();
    if (!admin) {
      // Local Demo Mode: client registers demo credentials & member record locally
      return NextResponse.json({
        ok: true,
        mode: "demo",
      });
    }

    // Look up restaurant slug for auth user metadata
    const { data: restaurant, error: restErr } = await admin
      .from("restaurants")
      .select("id, slug")
      .eq("id", restaurantId)
      .maybeSingle();

    if (restErr || !restaurant) {
      return NextResponse.json(
        { error: "Restaurant not found." },
        { status: 404 }
      );
    }

    // Create confirmed Supabase Auth user without signing out the owner
    const { data: createdUser, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: name,
        name,
        role,
        restaurant_id: restaurantId,
        restaurant_slug: restaurant.slug,
      },
    });

    if (createErr || !createdUser.user) {
      const msg = createErr?.message ?? "Could not create employee auth account.";
      const isConflict = /already registered|already exists|duplicate/i.test(msg);
      return NextResponse.json(
        {
          error: isConflict
            ? "An account with this email already exists. Use a unique email for this staff member."
            : msg,
        },
        { status: isConflict ? 409 : 400 }
      );
    }

    // Upsert/insert matching restaurant_members row
    const { data: existingMember } = await admin
      .from("restaurant_members")
      .select("id")
      .eq("restaurant_id", restaurantId)
      .eq("email", email)
      .maybeSingle();

    const memberPayload = {
      restaurant_id: restaurantId,
      user_id: createdUser.user.id,
      name,
      email,
      role,
      pin_code: pinCode,
      is_active: true,
    };

    const memberRes = existingMember
      ? await admin
          .from("restaurant_members")
          .update(memberPayload)
          .eq("id", existingMember.id)
          .select("*")
          .single()
      : await admin
          .from("restaurant_members")
          .insert(memberPayload)
          .select("*")
          .single();

    if (memberRes.error) {
      return NextResponse.json(
        { error: memberRes.error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      mode: "live",
      member: memberRes.data,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create team account." },
      { status: 500 }
    );
  }
}
