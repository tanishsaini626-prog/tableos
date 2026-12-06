import { NextResponse } from "next/server";
import Stripe from "stripe";
import type { RestaurantBillingPatch } from "@/lib/billing";
import { updateRestaurantBillingServer } from "@/lib/supabase-admin";
import type { PlanTier, SubscriptionStatus } from "@/lib/types";

interface StripeObjectLike {
  id?: string;
  customer?: string | { id?: string } | null;
  subscription?: string | { id?: string } | null;
  status?: string;
  current_period_end?: number;
  metadata?: Record<string, string | undefined> | null;
}

function extractId(val: string | { id?: string } | null | undefined): string | null {
  if (!val) return null;
  return typeof val === "string" ? val : val.id ?? null;
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  const signatureHeader = request.headers.get("stripe-signature") ?? "";

  let eventType: string | undefined;
  let obj: StripeObjectLike | undefined;

  if (webhookSecret) {
    if (!signatureHeader) {
      return NextResponse.json(
        { error: "Missing stripe-signature header." },
        { status: 400 }
      );
    }

    try {
      // Official Stripe SDK cryptographic verification using raw request body
      const stripe = new Stripe(stripeKey || "sk_webhook_verify_only");
      const event = stripe.webhooks.constructEvent(
        rawBody,
        signatureHeader,
        webhookSecret
      );
      eventType = event.type;
      obj = event.data.object as unknown as StripeObjectLike;
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? `Invalid Stripe signature: ${err.message}`
              : "Invalid Stripe signature.",
        },
        { status: 401 }
      );
    }
  } else {
    // Demo Mode fallback when STRIPE_WEBHOOK_SECRET is not configured
    try {
      const parsed = JSON.parse(rawBody) as {
        type?: string;
        data?: { object?: StripeObjectLike };
      };
      eventType = parsed.type;
      obj = parsed.data?.object;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }
  }

  const restaurantId = obj?.metadata?.restaurant_id;
  if (!restaurantId) {
    return NextResponse.json({
      received: true,
      mode: webhookSecret ? "live" : "demo",
      ignored: true,
      reason: "No restaurant_id in Stripe event metadata.",
    });
  }

  let subscriptionStatus: SubscriptionStatus | undefined;
  switch (eventType) {
    case "checkout.session.completed":
      subscriptionStatus = "active";
      break;
    case "customer.subscription.updated":
      if (
        obj?.status === "active" ||
        obj?.status === "trialing" ||
        obj?.status === "past_due" ||
        obj?.status === "canceled"
      ) {
        subscriptionStatus = obj.status;
      }
      break;
    case "invoice.payment_failed":
      subscriptionStatus = "past_due";
      break;
    case "customer.subscription.deleted":
      subscriptionStatus = "canceled";
      break;
    default:
      return NextResponse.json({
        received: true,
        mode: webhookSecret ? "live" : "demo",
        ignored: true,
        type: eventType,
      });
  }

  const patch: RestaurantBillingPatch = {
    billing_provider: "stripe",
    subscription_status: subscriptionStatus,
    provider_customer_id: extractId(obj?.customer),
    provider_subscription_id: extractId(obj?.subscription) ?? obj?.id ?? null,
    current_period_end: obj?.current_period_end
      ? new Date(obj.current_period_end * 1000).toISOString()
      : null,
  };

  const planTier = obj?.metadata?.plan_tier;
  if (planTier === "free" || planTier === "pro" || planTier === "enterprise") {
    patch.plan_tier = planTier as PlanTier;
  }

  try {
    const persisted = await updateRestaurantBillingServer(restaurantId, patch);
    return NextResponse.json({
      received: true,
      mode: webhookSecret ? "live" : "demo",
      persisted,
      restaurantId,
      patch,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update billing record." },
      { status: 500 }
    );
  }
}
