import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/env";
import { isSupabaseConfigured } from "@/lib/store/supabase";
import { isSupabaseAdminConfigured } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const supabase = isSupabaseConfigured();
  const supabaseServiceRole = isSupabaseAdminConfigured();
  const razorpay = Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
  );
  const razorpayWebhook = Boolean(process.env.RAZORPAY_WEBHOOK_SECRET?.trim());
  const stripe = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  const stripeWebhook = Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
  const resend = Boolean(process.env.RESEND_API_KEY?.trim());

  return NextResponse.json({
    status: "ok",
    mode: supabase ? "supabase" : "local-demo",
    appUrl: getAppUrl(request.headers.get("origin") ?? undefined),
    timestamp: new Date().toISOString(),
    services: {
      supabase,
      supabaseServiceRole,
      razorpay,
      razorpayWebhook,
      stripe,
      stripeWebhook,
      resend,
    },
  });
}
