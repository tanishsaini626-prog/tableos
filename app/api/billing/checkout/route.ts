import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  getBillingPrice,
  type CheckoutRequestBody,
  type CheckoutResponseBody,
} from "@/lib/billing";
import { getAppUrl } from "@/lib/env";
import { PLAN_DEFINITIONS } from "@/lib/plans";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { requireRestaurantRole } from "@/lib/server-auth";

export async function POST(request: Request) {
  const rl = checkRateLimit(request, "billing-checkout", 20, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const body = (await request.json()) as Partial<CheckoutRequestBody>;
    const { restaurantId, planTier, billingCycle = "monthly", provider } = body;

    if (!restaurantId || !planTier || !provider) {
      return NextResponse.json(
        { error: "Missing required fields: restaurantId, planTier, provider." },
        { status: 400 }
      );
    }

    const auth = await requireRestaurantRole(request, restaurantId, ["owner"]);
    if (!auth.ok) return auth.response;

    if (!PLAN_DEFINITIONS[planTier]) {
      return NextResponse.json({ error: "Invalid planTier." }, { status: 400 });
    }

    if (provider !== "razorpay" && provider !== "stripe") {
      return NextResponse.json({ error: "Invalid billing provider." }, { status: 400 });
    }

    const currency: "INR" | "USD" = provider === "razorpay" ? "INR" : "USD";
    const { billedAmount } = getBillingPrice(planTier, currency, billingCycle);

    // Live Stripe Checkout Session when STRIPE_SECRET_KEY is configured
    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (provider === "stripe" && stripeKey && billedAmount > 0) {
      const baseUrl = getAppUrl(request.headers.get("origin") ?? undefined);
      const form = new URLSearchParams();
      form.set("mode", "subscription");
      form.set("success_url", body.successUrl ?? `${baseUrl}/onboarding?checkout=success`);
      form.set("cancel_url", body.cancelUrl ?? `${baseUrl}/onboarding?checkout=canceled`);
      form.set("metadata[restaurant_id]", restaurantId);
      form.set("metadata[plan_tier]", planTier);
      form.set("line_items[0][quantity]", "1");
      form.set("line_items[0][price_data][currency]", "usd");
      form.set(
        "line_items[0][price_data][unit_amount]",
        String(Math.round(billedAmount * 100))
      );
      form.set(
        "line_items[0][price_data][recurring][interval]",
        billingCycle === "annual" ? "year" : "month"
      );
      form.set(
        "line_items[0][price_data][product_data][name]",
        `TableOS ${PLAN_DEFINITIONS[planTier].name}`
      );

      const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      });

      const stripeJson = (await stripeRes.json()) as {
        id?: string;
        url?: string;
        error?: { message?: string };
      };

      if (!stripeRes.ok || !stripeJson.id) {
        return NextResponse.json(
          { error: stripeJson.error?.message ?? "Stripe checkout creation failed." },
          { status: 502 }
        );
      }

      const payload: CheckoutResponseBody = {
        mode: "live",
        provider: "stripe",
        sessionId: stripeJson.id,
        checkoutUrl: stripeJson.url,
        planTier,
        billingCycle,
        amount: billedAmount,
        currency,
      };
      return NextResponse.json(payload);
    }

    // Live Razorpay Subscription when RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET are configured
    const rzpKeyId = process.env.RAZORPAY_KEY_ID?.trim();
    const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    const rzpPlanId = process.env[`RAZORPAY_PLAN_${planTier.toUpperCase()}`]?.trim();

    if (provider === "razorpay" && rzpKeyId && rzpKeySecret && rzpPlanId && billedAmount > 0) {
      const authHeader = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString("base64");
      const rzpRes = await fetch("https://api.razorpay.com/v1/subscriptions", {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          plan_id: rzpPlanId,
          total_count: billingCycle === "annual" ? 1 : 12,
          customer_notify: 1,
          notes: {
            restaurant_id: restaurantId,
            plan_tier: planTier,
            billing_cycle: billingCycle,
          },
        }),
      });

      const rzpJson = (await rzpRes.json()) as {
        id?: string;
        short_url?: string;
        error?: { description?: string };
      };

      if (!rzpRes.ok || !rzpJson.id) {
        return NextResponse.json(
          { error: rzpJson.error?.description ?? "Razorpay subscription creation failed." },
          { status: 502 }
        );
      }

      const payload: CheckoutResponseBody = {
        mode: "live",
        provider: "razorpay",
        sessionId: rzpJson.id,
        subscriptionId: rzpJson.id,
        keyId: rzpKeyId,
        checkoutUrl: rzpJson.short_url,
        planTier,
        billingCycle,
        amount: billedAmount,
        currency,
        restaurantId,
      };
      return NextResponse.json(payload);
    }

    // Demo Mode fallback when live billing provider keys are not configured
    const demoSessionId = `demo_${provider}_${crypto.randomBytes(8).toString("hex")}`;
    const payload: CheckoutResponseBody = {
      mode: "demo",
      provider,
      sessionId: demoSessionId,
      subscriptionId: `sub_demo_${crypto.randomBytes(6).toString("hex")}`,
      planTier,
      billingCycle,
      amount: billedAmount,
      currency,
      restaurantId,
    };

    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to initialize checkout." },
      { status: 500 }
    );
  }
}
