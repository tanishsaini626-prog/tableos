import type { PlanTier, Restaurant } from "./types";

export type PlanFeature =
  | "qrMenu"
  | "staffDashboard"
  | "engagementHub"
  | "wifiShare"
  | "rewards"
  | "spiceQuizGames"
  | "splitBilling"
  | "customBranding"
  | "multiBranch"
  | "priorityAnalytics"
  | "receiptEmails";

export interface PlanLimits {
  /** null means unlimited */
  maxTables: number | null;
  /** null means unlimited */
  maxKitchenStations: number | null;
  /** null means unlimited */
  maxBranches: number | null;
}

export interface PlanDefinition {
  tier: PlanTier;
  name: string;
  tagline: string;
  priceInrMonthly: number;
  priceUsdMonthly: number;
  badge?: string;
  limits: PlanLimits;
  features: Record<PlanFeature, boolean>;
  highlights: string[];
}

export const PLAN_DEFINITIONS: Record<PlanTier, PlanDefinition> = {
  free: {
    tier: "free",
    name: "Starter",
    tagline: "Free & Trial for cafés and single-station kitchens",
    priceInrMonthly: 0,
    priceUsdMonthly: 0,
    limits: {
      maxTables: 6,
      maxKitchenStations: 1,
      maxBranches: 1,
    },
    features: {
      qrMenu: true,
      staffDashboard: true,
      engagementHub: false,
      wifiShare: false,
      rewards: false,
      spiceQuizGames: false,
      splitBilling: false,
      customBranding: false,
      multiBranch: false,
      priorityAnalytics: false,
      receiptEmails: false,
    },
    highlights: [
      "Up to 6 floor tables",
      "1 kitchen display station",
      "Basic QR menu & live staff dashboard",
      "Waiter call alerts & table status",
    ],
  },
  pro: {
    tier: "pro",
    name: "Growth / Pro",
    tagline: "Full-service dining OS with guest engagement & split billing",
    priceInrMonthly: 1999,
    priceUsdMonthly: 29,
    badge: "Most Popular",
    limits: {
      maxTables: 25,
      maxKitchenStations: null,
      maxBranches: 1,
    },
    features: {
      qrMenu: true,
      staffDashboard: true,
      engagementHub: true,
      wifiShare: true,
      rewards: true,
      spiceQuizGames: true,
      splitBilling: true,
      customBranding: true,
      multiBranch: false,
      priorityAnalytics: false,
      receiptEmails: false,
    },
    highlights: [
      "Up to 25 floor tables",
      "Unlimited kitchen stations (Tandoor, Bar, Oven, etc.)",
      "Engagement Hub: Wi-Fi, Rewards & Spice Quiz Games",
      "Guest split billing & custom brand accent",
    ],
  },
  enterprise: {
    tier: "enterprise",
    name: "Enterprise",
    tagline: "Multi-branch restaurant groups with priority analytics",
    priceInrMonthly: 4999,
    priceUsdMonthly: 79,
    limits: {
      maxTables: null,
      maxKitchenStations: null,
      maxBranches: null,
    },
    features: {
      qrMenu: true,
      staffDashboard: true,
      engagementHub: true,
      wifiShare: true,
      rewards: true,
      spiceQuizGames: true,
      splitBilling: true,
      customBranding: true,
      multiBranch: true,
      priorityAnalytics: true,
      receiptEmails: true,
    },
    highlights: [
      "Unlimited tables & kitchen stations",
      "Multi-branch ready architecture",
      "Priority revenue & kitchen SLA analytics",
      "Automated digital receipt emails",
    ],
  },
};

export const PLAN_ORDER: PlanTier[] = ["free", "pro", "enterprise"];

export function getPlanConfig(tier: PlanTier): PlanDefinition {
  return PLAN_DEFINITIONS[tier];
}

export function isSubscriptionActive(
  restaurant: Pick<Restaurant, "subscription_status" | "current_period_end">
): boolean {
  if (
    restaurant.subscription_status === "active" ||
    restaurant.subscription_status === "trialing"
  ) {
    if (!restaurant.current_period_end) return true;
    return new Date(restaurant.current_period_end).getTime() >= Date.now();
  }
  return false;
}

/**
 * If a paid subscription is canceled or past due, gracefully downgrade
 * enforceable capabilities to the Starter ('free') tier.
 */
export function getEffectivePlanTier(
  restaurant: Pick<Restaurant, "plan_tier" | "subscription_status" | "current_period_end">
): PlanTier {
  if (restaurant.plan_tier === "free") return "free";
  return isSubscriptionActive(restaurant) ? restaurant.plan_tier : "free";
}

export function hasFeature(
  restaurant: Pick<
    Restaurant,
    "plan_tier" | "subscription_status" | "current_period_end" | "enabled_features_json"
  >,
  feature: PlanFeature
): boolean {
  const effectiveTier = getEffectivePlanTier(restaurant);
  const planAllows = PLAN_DEFINITIONS[effectiveTier].features[feature];
  if (!planAllows) return false;

  // Allow tenant-level feature toggle overrides for optional engagement features
  const featureOverrideMap: Partial<Record<PlanFeature, string>> = {
    wifiShare: "wifi_share",
    rewards: "rewards",
    spiceQuizGames: "spice_quiz_games",
    splitBilling: "split_billing",
    customBranding: "custom_branding",
    receiptEmails: "receipt_emails",
  };

  const overrideKey = featureOverrideMap[feature];
  if (overrideKey && restaurant.enabled_features_json) {
    const explicit = restaurant.enabled_features_json[overrideKey];
    if (typeof explicit === "boolean") {
      return explicit;
    }
  }

  return true;
}

export interface LimitCheckResult {
  allowed: boolean;
  current: number;
  limit: number | null;
  requiredTier?: PlanTier;
  reason?: string;
}

export function canAddTable(
  restaurant: Pick<Restaurant, "plan_tier" | "subscription_status" | "current_period_end">,
  currentTableCount: number
): LimitCheckResult {
  const tier = getEffectivePlanTier(restaurant);
  const limit = PLAN_DEFINITIONS[tier].limits.maxTables;

  if (limit === null || currentTableCount < limit) {
    return { allowed: true, current: currentTableCount, limit };
  }

  const nextTier: PlanTier = tier === "free" ? "pro" : "enterprise";
  return {
    allowed: false,
    current: currentTableCount,
    limit,
    requiredTier: nextTier,
    reason: `Your ${PLAN_DEFINITIONS[tier].name} plan supports up to ${limit} tables. Upgrade to ${PLAN_DEFINITIONS[nextTier].name} to add more.`,
  };
}

export function canAddKitchenStation(
  restaurant: Pick<Restaurant, "plan_tier" | "subscription_status" | "current_period_end">,
  currentStationCount: number
): LimitCheckResult {
  const tier = getEffectivePlanTier(restaurant);
  const limit = PLAN_DEFINITIONS[tier].limits.maxKitchenStations;

  if (limit === null || currentStationCount < limit) {
    return { allowed: true, current: currentStationCount, limit };
  }

  return {
    allowed: false,
    current: currentStationCount,
    limit,
    requiredTier: "pro",
    reason: `Your ${PLAN_DEFINITIONS[tier].name} plan includes ${limit} kitchen station. Upgrade to Growth / Pro for unlimited stations.`,
  };
}

export function getMinimumTierForFeature(feature: PlanFeature): PlanTier {
  for (const tier of PLAN_ORDER) {
    if (PLAN_DEFINITIONS[tier].features[feature]) {
      return tier;
    }
  }
  return "enterprise";
}

export function formatPlanPrice(tier: PlanTier, currency: string): string {
  const plan = PLAN_DEFINITIONS[tier];
  if (plan.priceInrMonthly === 0 && plan.priceUsdMonthly === 0) {
    return "Free";
  }
  if (currency === "₹" || currency.toUpperCase() === "INR") {
    return `₹${plan.priceInrMonthly.toLocaleString("en-IN")}/mo`;
  }
  return `$${plan.priceUsdMonthly}/mo`;
}
