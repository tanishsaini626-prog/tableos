import { PLAN_DEFINITIONS } from "./plans";
import type { BillingProvider, PlanTier, SubscriptionStatus } from "./types";

export type BillingCycle = "monthly" | "annual";

export const ANNUAL_DISCOUNT_RATE = 0.2;

export function getBillingPrice(
  tier: PlanTier,
  currency: "INR" | "USD",
  cycle: BillingCycle
): { monthlyEquivalent: number; billedAmount: number; currencySymbol: string } {
  const plan = PLAN_DEFINITIONS[tier];
  const baseMonthly = currency === "INR" ? plan.priceInrMonthly : plan.priceUsdMonthly;
  const currencySymbol = currency === "INR" ? "₹" : "$";

  if (baseMonthly === 0) {
    return { monthlyEquivalent: 0, billedAmount: 0, currencySymbol };
  }

  if (cycle === "annual") {
    const discountedMonthly = Math.round(baseMonthly * (1 - ANNUAL_DISCOUNT_RATE));
    return {
      monthlyEquivalent: discountedMonthly,
      billedAmount: discountedMonthly * 12,
      currencySymbol,
    };
  }

  return {
    monthlyEquivalent: baseMonthly,
    billedAmount: baseMonthly,
    currencySymbol,
  };
}

export interface CheckoutRequestBody {
  restaurantId: string;
  planTier: PlanTier;
  billingCycle: BillingCycle;
  provider: BillingProvider;
  successUrl?: string;
  cancelUrl?: string;
}

export interface CheckoutResponseBody {
  mode: "live" | "demo";
  provider: BillingProvider;
  sessionId: string;
  checkoutUrl?: string;
  subscriptionId?: string;
  keyId?: string;
  restaurantId?: string;
  planTier: PlanTier;
  billingCycle: BillingCycle;
  amount: number;
  currency: "INR" | "USD";
}

export type PortalAction = "upgrade" | "downgrade" | "cancel" | "reactivate";

export interface PortalRequestBody {
  restaurantId: string;
  action: PortalAction;
  targetPlanTier?: PlanTier;
  provider?: BillingProvider;
}

export interface RestaurantBillingPatch {
  plan_tier?: PlanTier;
  subscription_status?: SubscriptionStatus;
  billing_provider?: BillingProvider | null;
  provider_customer_id?: string | null;
  provider_subscription_id?: string | null;
  current_period_end?: string | null;
}
