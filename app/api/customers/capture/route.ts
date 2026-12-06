import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

interface CaptureCustomerBody {
  restaurantId?: string;
  name?: string;
  email?: string;
  phone?: string;
  marketingOptIn?: boolean;
  spentDelta?: number;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const rl = checkRateLimit(request, "customers-capture", 20, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const body = (await request.json()) as CaptureCustomerBody;
    const restaurantId = body.restaurantId?.trim() ?? "";
    const name = body.name?.trim() ?? "";
    const email = body.email?.trim().toLowerCase() || null;
    const phone = body.phone?.trim() || null;
    const marketingOptIn =
      typeof body.marketingOptIn === "boolean" ? body.marketingOptIn : true;
    const spentDelta = Math.max(0, Number(body.spentDelta) || 0);

    if (!restaurantId) {
      return NextResponse.json(
        { ok: false, error: "restaurantId is required." },
        { status: 400 }
      );
    }

    if (!email && !phone) {
      return NextResponse.json(
        { ok: false, error: "Please provide at least an email or phone number." },
        { status: 400 }
      );
    }

    if (email && !EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ ok: true, mode: "demo" });
    }

    // Look up existing customer by email or phone within this restaurant (never exposed to client)
    let existing: {
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      visit_count: number;
      total_spent: number;
    } | null = null;

    if (email) {
      const { data } = await admin
        .from("customers")
        .select("id, name, email, phone, visit_count, total_spent")
        .eq("restaurant_id", restaurantId)
        .ilike("email", email)
        .maybeSingle();
      if (data) existing = data;
    }

    if (!existing && phone) {
      const { data } = await admin
        .from("customers")
        .select("id, name, email, phone, visit_count, total_spent")
        .eq("restaurant_id", restaurantId)
        .eq("phone", phone)
        .maybeSingle();
      if (data) existing = data;
    }

    const nowIso = new Date().toISOString();

    if (existing) {
      const nextVisitCount =
        spentDelta > 0 ? existing.visit_count : existing.visit_count + 1;
      const nextTotalSpent = Number(
        (Number(existing.total_spent || 0) + spentDelta).toFixed(2)
      );

      const { error: updateErr } = await admin
        .from("customers")
        .update({
          name: name || existing.name,
          email: email ?? existing.email,
          phone: phone ?? existing.phone,
          marketing_opt_in: marketingOptIn,
          visit_count: nextVisitCount,
          total_spent: nextTotalSpent,
          last_visit_at: nowIso,
        })
        .eq("id", existing.id)
        .eq("restaurant_id", restaurantId);

      if (updateErr) {
        return NextResponse.json({ ok: false, error: updateErr.message }, { status: 500 });
      }
    } else {
      const { error: insertErr } = await admin.from("customers").insert({
        restaurant_id: restaurantId,
        name: name || "Guest",
        email,
        phone,
        marketing_opt_in: marketingOptIn,
        visit_count: 1,
        total_spent: spentDelta,
        last_visit_at: nowIso,
      });

      if (insertErr) {
        return NextResponse.json({ ok: false, error: insertErr.message }, { status: 500 });
      }
    }

    // Never return other customers' data
    return NextResponse.json({ ok: true, mode: "live" });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
