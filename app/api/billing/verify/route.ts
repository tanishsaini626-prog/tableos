import crypto from "crypto";
import { NextResponse } from "next/server";
import type { BillingCycle, RestaurantBillingPatch } from "@/lib/billing";
import { PLAN_DEFINITIONS } from "@/lib/plans";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { requireRestaurantRole } from "@/lib/server-auth";
import { updateRestaurantBillingServer } from "@/lib/supabase-admin";
import type { PlanTier } from "@/lib/types";

interface VerifyBillingSubscriptionRequest {
  restaurantId: string;
  planTier: PlanTier;
  billingCycle?: BillingCycle;
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
}

function verifyRazorpaySubscriptionSignature(
  paymentId: string,
  subscriptionId: string,
  signature: string,
  secret: string
): boolean {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${paymentId}|${subscriptionId}`)
    .digest("hex");

  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function POST(request: Request) {
  const rl = checkRateLimit(request, "billing-verify", 20, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const body = (await request.json()) as Partial<VerifyBillingSubscriptionRequest>;
    const {
      restaurantId,
      planTier,
      billingCycle = "monthly",
      razorpay_payment_id,
      razorpay_subscription_id,
      razorpay_signature,
    } = body;

    if (!restaurantId || !planTier) {
      return NextResponse.json(
        { error: "Missing required fields: restaurantId, planTier." },
        { status: 400 }
      );
    }

    if (!PLAN_DEFINITIONS[planTier]) {
      return NextResponse.json({ error: "Invalid planTier." }, { status: 400 });
    }

    const auth = await requireRestaurantRole(request, restaurantId, ["owner"]);
    if (!auth.ok) return auth.response;

    const rzpSecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (rzpSecret) {
      if (
        !razorpay_payment_id ||
        !razorpay_subscription_id ||
        !razorpay_signature
      ) {
        return NextResponse.json(
          { error: "Missing Razorpay subscription verification parameters." },
          { status: 400 }
        );
      }

      const valid = verifyRazorpaySubscriptionSignature(
        razorpay_payment_id,
        razorpay_subscription_id,
        razorpay_signature,
        rzpSecret
      );

      if (!valid) {
        return NextResponse.json(
          { error: "Invalid Razorpay subscription signature." },
          { status: 401 }
        );
      }
    }

    const periodDays = billingCycle === "annual" ? 365 : 30;
    const patch: RestaurantBillingPatch = {
      plan_tier: planTier,
      subscription_status: "active",
      billing_provider: "razorpay",
      provider_subscription_id: razorpay_subscription_id ?? null,
      current_period_end: new Date(
        Date.now() + periodDays * 24 * 60 * 60_000
      ).toISOString(),
    };

    // During /onboarding pre-creation flow, restaurantId is `pending-<slug>`,
    // so skip updating an existing row and let onboarding create the tenant row.
    const persisted = restaurantId.startsWith("pending-")
      ? false
      : await updateRestaurantBillingServer(restaurantId, patch);

    return NextResponse.json({
      verified: true,
      persisted,
      restaurantId,
      planTier,
      subscriptionId: razorpay_subscription_id ?? null,
      patch,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Subscription verification failed.",
      },
      { status: 500 }
    );
  }
}
