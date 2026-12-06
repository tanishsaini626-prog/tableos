import crypto from "crypto";
import { NextResponse } from "next/server";
import type { RestaurantBillingPatch } from "@/lib/billing";
import { updateRestaurantBillingServer } from "@/lib/supabase-admin";
import type { PlanTier, SubscriptionStatus } from "@/lib/types";

function verifyRazorpaySignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    subscription?: {
      entity?: {
        id?: string;
        customer_id?: string;
        current_end?: number;
        notes?: {
          restaurant_id?: string;
          plan_tier?: PlanTier;
        };
      };
    };
  };
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  const signature = request.headers.get("x-razorpay-signature") ?? "";

  if (webhookSecret) {
    if (!signature) {
      return NextResponse.json(
        { error: "Missing x-razorpay-signature header." },
        { status: 400 }
      );
    }
    if (!verifyRazorpaySignature(rawBody, signature, webhookSecret)) {
      return NextResponse.json({ error: "Invalid Razorpay signature." }, { status: 401 });
    }
  }

  let body: RazorpayWebhookPayload;
  try {
    body = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const event = body.event ?? "";
  const sub = body.payload?.subscription?.entity;
  const restaurantId = sub?.notes?.restaurant_id;

  if (!restaurantId) {
    return NextResponse.json({
      received: true,
      mode: webhookSecret ? "live" : "demo",
      ignored: true,
      reason: "No restaurant_id in subscription notes.",
    });
  }

  const statusMap: Record<string, SubscriptionStatus> = {
    "subscription.activated": "active",
    "subscription.charged": "active",
    "subscription.pending": "past_due",
    "subscription.halted": "past_due",
    "subscription.cancelled": "canceled",
  };

  const subscriptionStatus = statusMap[event];
  if (!subscriptionStatus) {
    return NextResponse.json({
      received: true,
      mode: webhookSecret ? "live" : "demo",
      ignored: true,
      event,
    });
  }

  const patch: RestaurantBillingPatch = {
    subscription_status: subscriptionStatus,
    billing_provider: "razorpay",
    provider_customer_id: sub?.customer_id ?? null,
    provider_subscription_id: sub?.id ?? null,
    current_period_end: sub?.current_end
      ? new Date(sub.current_end * 1000).toISOString()
      : null,
  };

  if (sub?.notes?.plan_tier) {
    patch.plan_tier = sub.notes.plan_tier;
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
