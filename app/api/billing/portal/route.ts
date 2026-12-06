import { NextResponse } from "next/server";
import type { PortalRequestBody, RestaurantBillingPatch } from "@/lib/billing";
import { PLAN_DEFINITIONS } from "@/lib/plans";
import { requireRestaurantRole } from "@/lib/server-auth";
import { updateRestaurantBillingServer } from "@/lib/supabase-admin";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<PortalRequestBody>;
    const { restaurantId, action, targetPlanTier, provider } = body;

    if (!restaurantId || !action) {
      return NextResponse.json(
        { error: "Missing required fields: restaurantId, action." },
        { status: 400 }
      );
    }

    const auth = await requireRestaurantRole(request, restaurantId, ["owner"]);
    if (!auth.ok) return auth.response;

    const nextPeriodEnd = new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString();
    let patch: RestaurantBillingPatch;

    switch (action) {
      case "upgrade":
      case "downgrade": {
        if (!targetPlanTier || !PLAN_DEFINITIONS[targetPlanTier]) {
          return NextResponse.json(
            { error: "Valid targetPlanTier is required for upgrade/downgrade." },
            { status: 400 }
          );
        }
        patch = {
          plan_tier: targetPlanTier,
          subscription_status: targetPlanTier === "free" ? "active" : "active",
          billing_provider: provider ?? null,
          current_period_end: nextPeriodEnd,
        };
        break;
      }
      case "cancel": {
        patch = {
          subscription_status: "canceled",
        };
        break;
      }
      case "reactivate": {
        patch = {
          subscription_status: "active",
          current_period_end: nextPeriodEnd,
        };
        break;
      }
      default:
        return NextResponse.json({ error: "Unsupported portal action." }, { status: 400 });
    }

    const persisted = await updateRestaurantBillingServer(restaurantId, patch);

    return NextResponse.json({
      mode: persisted ? "live" : "demo",
      persisted,
      restaurantId,
      patch,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Billing portal request failed." },
      { status: 500 }
    );
  }
}
