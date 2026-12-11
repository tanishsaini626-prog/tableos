"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Layers,
} from "lucide-react";
import { DemoCheckoutModal } from "@/components/billing/DemoCheckoutModal";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/lib/auth";
import { getAuthHeaders } from "@/lib/auth/client-token";
import {
  getBillingPrice,
  type BillingCycle,
  type CheckoutResponseBody,
  type RestaurantBillingPatch,
} from "@/lib/billing";
import {
  PLAN_DEFINITIONS,
  PLAN_ORDER,
  canAddKitchenStation,
  canAddTable,
} from "@/lib/plans";
import {
  loadRazorpayScript,
  type RazorpaySubscriptionHandlerResponse,
} from "@/lib/razorpay-client";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { BillingProvider, PlanTier } from "@/lib/types";

export default function AdminBillingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const { snapshot, loading, client, refresh } = useTenantSnapshot(slug);

  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [demoCheckout, setDemoCheckout] = useState<CheckoutResponseBody | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const upgraded = new URLSearchParams(window.location.search).get("upgraded");
    if (upgraded && upgraded in PLAN_DEFINITIONS) {
      const tier = upgraded as PlanTier;
      setMessage(`Upgraded to ${PLAN_DEFINITIONS[tier].name} plan!`);
    }
  }, []);

  if (loading || !snapshot) {
    return (
      <div className="rounded-2xl border border-surface-border bg-surface-card p-12 text-center text-sm text-ink-secondary">
        Loading Billing &amp; Usage...
      </div>
    );
  }

  const { restaurant, tables, stations } = snapshot;
  const currentPlan = PLAN_DEFINITIONS[restaurant.plan_tier];
  const tableUsage = canAddTable(restaurant, tables.length);
  const stationUsage = canAddKitchenStation(restaurant, stations.length);
  const provider: BillingProvider = currency === "INR" ? "razorpay" : "stripe";

  const tablePct =
    tableUsage.limit === null
      ? 25
      : Math.min(100, Math.round((tableUsage.current / tableUsage.limit) * 100));
  const stationPct =
    stationUsage.limit === null
      ? 25
      : Math.min(100, Math.round((stationUsage.current / stationUsage.limit) * 100));

  const handleSelectPlan = async (targetTier: PlanTier) => {
    setBusy(true);
    setMessage(null);
    setErrorMessage(null);
    try {
      const authHeaders = await getAuthHeaders();
      if (targetTier !== "free") {
        const res = await fetch("/api/billing/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders },
          body: JSON.stringify({
            restaurantId: restaurant.id,
            planTier: targetTier,
            billingCycle,
            provider,
            successUrl:
              typeof window !== "undefined"
                ? `${window.location.origin}/${slug}/admin?upgraded=${targetTier}`
                : undefined,
            cancelUrl:
              typeof window !== "undefined"
                ? `${window.location.origin}/${slug}/admin/billing`
                : undefined,
          }),
        });
        const data = (await res.json()) as CheckoutResponseBody & { error?: string };
        if (!res.ok) throw new Error(data.error ?? "Checkout initialization failed.");

        // 1. Live Razorpay Standard Checkout JS (inline subscription modal + auto redirect)
        if (
          data.mode === "live" &&
          data.provider === "razorpay" &&
          data.subscriptionId &&
          data.keyId
        ) {
          const loaded = await loadRazorpayScript();
          if (!loaded || !window.Razorpay) {
            if (data.checkoutUrl) {
              window.location.href = data.checkoutUrl;
              return;
            }
            throw new Error("Could not load Razorpay Checkout script. Please retry.");
          }

          await new Promise<void>((resolve, reject) => {
            const rzp = new window.Razorpay!({
              key: data.keyId!,
              subscription_id: data.subscriptionId!,
              name: "TableOS",
              description: `${PLAN_DEFINITIONS[targetTier].name} (${
                billingCycle === "annual" ? "Annual" : "Monthly"
              }) · ${restaurant.name}`,
              prefill: {
                name: user?.name || restaurant.name,
                email: user?.email || undefined,
              },
              notes: {
                restaurant_id: restaurant.id,
                plan_tier: targetTier,
              },
              theme: { color: restaurant.brand_color || "#F25C2A" },
              handler: (response) => {
                const rzpResp = response as RazorpaySubscriptionHandlerResponse;
                void (async () => {
                  try {
                    const verifyHeaders = await getAuthHeaders();
                    const verifyRes = await fetch("/api/billing/verify", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        ...verifyHeaders,
                      },
                      body: JSON.stringify({
                        restaurantId: restaurant.id,
                        planTier: targetTier,
                        billingCycle,
                        razorpay_payment_id: rzpResp.razorpay_payment_id,
                        razorpay_subscription_id:
                          rzpResp.razorpay_subscription_id || data.subscriptionId,
                        razorpay_signature: rzpResp.razorpay_signature,
                      }),
                    });
                    const verifyJson = (await verifyRes.json()) as {
                      verified?: boolean;
                      persisted?: boolean;
                      patch?: RestaurantBillingPatch;
                      error?: string;
                    };
                    if (!verifyRes.ok || !verifyJson.verified) {
                      throw new Error(
                        verifyJson.error ?? "Subscription payment verification failed."
                      );
                    }
                    if (!verifyJson.persisted && verifyJson.patch) {
                      await client.updateRestaurant(restaurant.id, verifyJson.patch);
                    }
                    await refresh();
                    const planName = PLAN_DEFINITIONS[targetTier].name;
                    toast(`Upgraded to ${planName}! Redirecting to dashboard...`);
                    setMessage(`Activated ${planName} plan!`);
                    router.push(`/${slug}/admin?upgraded=${targetTier}`);
                    resolve();
                  } catch (verifyErr) {
                    reject(verifyErr);
                  }
                })();
              },
              modal: {
                ondismiss: () =>
                  reject(new Error("Subscription checkout was canceled. You can retry anytime.")),
              },
            });
            rzp.open();
          });
          return;
        }

        // 2. Live Stripe Checkout redirect (or hosted URL fallback)
        if (data.mode === "live" && data.checkoutUrl) {
          window.location.href = data.checkoutUrl;
          return;
        }

        // 3. Local Demo Mode interactive checkout modal
        setDemoCheckout(data);
        return;
      }

      const res = await fetch("/api/billing/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          action: "downgrade",
          targetPlanTier: "free",
          provider,
        }),
      });
      const data = (await res.json()) as { patch?: RestaurantBillingPatch; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Downgrade failed.");
      if (data.patch) {
        await client.updateRestaurant(restaurant.id, data.patch);
        await refresh();
      }
      setMessage("Switched to Starter (Free) plan.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Billing request failed.");
    } finally {
      setBusy(false);
    }
  };

  const handlePortalAction = async (action: "cancel" | "reactivate") => {
    setBusy(true);
    setMessage(null);
    setErrorMessage(null);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/billing/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ restaurantId: restaurant.id, action }),
      });
      const data = (await res.json()) as { patch?: RestaurantBillingPatch; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Portal update failed.");
      if (data.patch) {
        await client.updateRestaurant(restaurant.id, data.patch);
        await refresh();
      }
      setMessage(
        action === "cancel"
          ? "Subscription marked as canceled."
          : "Subscription reactivated!"
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Portal request failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleDemoComplete = async (session: CheckoutResponseBody) => {
    setDemoCheckout(null);
    const periodDays = session.billingCycle === "annual" ? 365 : 30;
    await client.updateRestaurant(restaurant.id, {
      plan_tier: session.planTier,
      subscription_status: "active",
      billing_provider: session.provider,
      provider_subscription_id: session.subscriptionId ?? session.sessionId,
      current_period_end: new Date(
        Date.now() + periodDays * 24 * 60 * 60_000
      ).toISOString(),
    });
    await refresh();
    setMessage(`Activated ${PLAN_DEFINITIONS[session.planTier].name} plan!`);
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
          Billing &amp; Subscription
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
          Plan Usage &amp; Upgrades
        </h1>
        <p className="mt-1 text-xs text-ink-secondary">
          Manage your TableOS subscription via Razorpay (INR) or Stripe (USD).
        </p>
      </div>

      {/* Current Plan & Usage Meters */}
      <section className="rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-brand-accent" />
              <span className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                Current Subscription
              </span>
            </div>
            <h2 className="mt-1 text-2xl font-extrabold">
              {currentPlan.name}{" "}
              <span className="ml-2 rounded-full bg-status-live/15 px-3 py-0.5 text-xs font-bold uppercase text-status-live">
                {restaurant.subscription_status}
              </span>
            </h2>
            {restaurant.current_period_end && (
              <p className="mt-1 tabular-mono text-xs text-ink-secondary">
                Current period ends:{" "}
                {new Date(restaurant.current_period_end).toLocaleDateString()}
              </p>
            )}
          </div>

          {restaurant.plan_tier !== "free" && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void handlePortalAction(
                  restaurant.subscription_status === "canceled" ? "reactivate" : "cancel"
                )
              }
              className="rounded-xl border border-surface-border px-4 py-2 text-xs font-semibold text-ink-secondary hover:border-status-alert hover:text-status-alert"
            >
              {restaurant.subscription_status === "canceled"
                ? "Reactivate Subscription"
                : "Cancel Subscription"}
            </button>
          )}
        </div>

        {/* Usage Meters */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-surface-border bg-surface-canvas p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Layers className="h-3.5 w-3.5 text-brand-accent" />
                Floor Tables
              </span>
              <span className="tabular-mono font-bold">
                {tableUsage.current} / {tableUsage.limit ?? "Unlimited"}
              </span>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-surface-muted">
              <div
                className="h-full rounded-full bg-brand-accent transition-all"
                style={{ width: `${tablePct}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-surface-border bg-surface-canvas p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <ChefHat className="h-3.5 w-3.5 text-brand-accent" />
                Kitchen Stations
              </span>
              <span className="tabular-mono font-bold">
                {stationUsage.current} / {stationUsage.limit ?? "Unlimited"}
              </span>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-surface-muted">
              <div
                className="h-full rounded-full bg-status-live transition-all"
                style={{ width: `${stationPct}%` }}
              />
            </div>
          </div>
        </div>

        {message && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-status-live/10 px-4 py-2.5 text-xs font-semibold text-status-live">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {message}
          </div>
        )}
        {errorMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-status-alert/30 bg-status-alert/10 px-4 py-2.5 text-xs font-semibold text-status-alert">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {errorMessage}
          </div>
        )}
      </section>

      {/* Plan Switcher */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">Available Plans</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-surface-border bg-surface-card p-1">
              <button
                type="button"
                onClick={() => setCurrency("INR")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  currency === "INR" ? "bg-brand-accent text-white" : "text-ink-secondary"
                }`}
              >
                INR ₹ · Razorpay
              </button>
              <button
                type="button"
                onClick={() => setCurrency("USD")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  currency === "USD" ? "bg-brand-accent text-white" : "text-ink-secondary"
                }`}
              >
                USD $ · Stripe
              </button>
            </div>

            <div className="inline-flex rounded-xl border border-surface-border bg-surface-card p-1">
              <button
                type="button"
                onClick={() => setBillingCycle("monthly")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  billingCycle === "monthly"
                    ? "bg-surface-muted text-ink-primary"
                    : "text-ink-secondary"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle("annual")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  billingCycle === "annual"
                    ? "bg-surface-muted text-ink-primary"
                    : "text-ink-secondary"
                }`}
              >
                Annual (-20%)
              </button>
            </div>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {PLAN_ORDER.map((tier) => {
            const plan = PLAN_DEFINITIONS[tier];
            const pricing = getBillingPrice(tier, currency, billingCycle);
            const isCurrent = restaurant.plan_tier === tier;

            return (
              <div
                key={tier}
                className={`flex flex-col justify-between rounded-3xl border bg-surface-card p-6 shadow-card-light ${
                  isCurrent ? "border-brand-accent ring-1 ring-brand-accent/30" : "border-surface-border"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold">{plan.name}</h3>
                    {isCurrent && (
                      <span className="rounded-full bg-brand-accent-soft px-2.5 py-0.5 text-[10px] font-bold text-brand-accent">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="mt-2 tabular-mono text-3xl font-extrabold">
                    {pricing.monthlyEquivalent === 0
                      ? "Free"
                      : `${pricing.currencySymbol}${pricing.monthlyEquivalent.toLocaleString(
                          currency === "INR" ? "en-IN" : "en-US"
                        )}`}
                    {pricing.monthlyEquivalent > 0 && (
                      <span className="ml-1 text-xs font-normal text-ink-secondary">/mo</span>
                    )}
                  </p>
                  <p className="mt-1 text-xs text-ink-secondary">{plan.tagline}</p>

                  <ul className="mt-5 space-y-2 text-xs text-ink-secondary">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-live" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || busy}
                  onClick={() => void handleSelectPlan(tier)}
                  className={`mt-6 w-full rounded-2xl py-2.5 text-xs font-bold transition ${
                    isCurrent
                      ? "bg-surface-muted text-ink-muted"
                      : "bg-brand-accent text-white shadow-glow-orange hover:opacity-95"
                  }`}
                >
                  {isCurrent
                    ? "Active Plan"
                    : tier === "free"
                      ? "Downgrade to Starter"
                      : `Switch to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <DemoCheckoutModal
        session={demoCheckout}
        restaurantName={restaurant.name}
        onClose={() => setDemoCheckout(null)}
        onComplete={handleDemoComplete}
      />
    </div>
  );
}
