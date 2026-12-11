"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Flame,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Wifi,
  XCircle,
} from "lucide-react";
import { DemoCheckoutModal } from "@/components/billing/DemoCheckoutModal";
import { useAuth } from "@/lib/auth";
import { getAuthHeaders } from "@/lib/auth/client-token";
import {
  getBillingPrice,
  type BillingCycle,
  type CheckoutResponseBody,
} from "@/lib/billing";
import { PLAN_DEFINITIONS } from "@/lib/plans";
import {
  loadRazorpayScript,
  type RazorpaySubscriptionHandlerResponse,
} from "@/lib/razorpay-client";
import { getDataClient, type StarterMenuTemplate } from "@/lib/store";
import type { BillingProvider, PlanTier } from "@/lib/types";

const CURRENCIES = [
  { symbol: "₹", label: "INR (₹)" },
  { symbol: "$", label: "USD ($)" },
  { symbol: "€", label: "EUR (€)" },
  { symbol: "£", label: "GBP (£)" },
] as const;

const ACCENT_PRESETS = [
  "#F25C2A",
  "#D9381E",
  "#16A34A",
  "#2563EB",
  "#9333EA",
  "#CA8A04",
];

const MENU_TEMPLATES: Array<{
  id: StarterMenuTemplate;
  name: string;
  desc: string;
}> = [
  {
    id: "indian",
    name: "Indian",
    desc: "Paneer Makhani, Dal Makhani, Garlic Naan, Mango Lassi & more",
  },
  {
    id: "cafe",
    name: "Cafe",
    desc: "Flat White, Iced Cold Brew, Avocado Sourdough, Almond Croissant",
  },
  {
    id: "italian",
    name: "Italian",
    desc: "Margherita DOP, Cacio e Pepe, Burrata Bruschetta, Tiramisu",
  },
  {
    id: "blank",
    name: "Blank",
    desc: "Start with an empty menu and add your own dishes later",
  },
];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function OnboardingPage() {
  const router = useRouter();
  const { user, attachRestaurantToUser } = useAuth();
  const client = getDataClient();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1 — Identity & Branding
  const [name, setName] = useState("My Bistro");
  const [slug, setSlug] = useState("my-bistro");
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugStatus, setSlugStatus] = useState<"checking" | "available" | "taken" | "invalid">(
    "checking"
  );
  const [currency, setCurrency] = useState<string>("₹");
  const [brandColor, setBrandColor] = useState("#F25C2A");
  const [wifiSsid, setWifiSsid] = useState("MyBistro-Guest");
  const [wifiPassword, setWifiPassword] = useState("welcome2026");

  // Step 2 — Kitchen Stations & Floor Seed
  const [stations, setStations] = useState<string[]>(["Tandoor", "Curry", "Drinks"]);
  const [newStation, setNewStation] = useState("");
  const [tableCount, setTableCount] = useState<number>(6);
  const [menuTemplate, setMenuTemplate] = useState<StarterMenuTemplate>("indian");

  // Step 3 — Choose Plan & Activate
  const [activationMode, setActivationMode] = useState<"trial" | "subscribe">("trial");
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>("pro");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [provider, setProvider] = useState<BillingProvider>("razorpay");

  // Submission & Demo Checkout state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoCheckoutSession, setDemoCheckoutSession] =
    useState<CheckoutResponseBody | null>(null);

  // Sync default billing provider with selected currency
  useEffect(() => {
    setProvider(currency === "₹" ? "razorpay" : "stripe");
  }, [currency]);

  // Live slug availability check
  useEffect(() => {
    const normalized = slug.trim().toLowerCase();
    if (!normalized || !/^[a-z0-9-]+$/.test(normalized)) {
      setSlugStatus("invalid");
      return;
    }

    let cancelled = false;
    setSlugStatus("checking");
    const timer = setTimeout(() => {
      void client.isSlugAvailable(normalized).then((available) => {
        if (!cancelled) {
          setSlugStatus(available ? "available" : "taken");
        }
      });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug, client]);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugTouched) {
      setSlug(slugify(value));
    }
  };

  const handleAddStation = () => {
    const trimmed = newStation.trim();
    if (!trimmed) return;
    if (stations.some((s) => s.toLowerCase() === trimmed.toLowerCase())) return;
    setStations((prev) => [...prev, trimmed]);
    setNewStation("");
  };

  const handleRemoveStation = (idx: number) => {
    if (stations.length <= 1) return;
    setStations((prev) => prev.filter((_, i) => i !== idx));
  };

  const finalizeTenantCreation = async (opts: {
    planTier: PlanTier;
    subscriptionStatus: "trialing" | "active";
    billingProvider: BillingProvider | null;
    providerSubscriptionId?: string | null;
    upgradedQuery?: boolean;
  }) => {
    const periodDays =
      opts.subscriptionStatus === "trialing"
        ? 14
        : billingCycle === "annual"
          ? 365
          : 30;

    const snapshot = await client.createTenant({
      owner_id: user?.id ?? null,
      name,
      slug,
      brand_color: brandColor,
      currency,
      wifi_ssid: wifiSsid || null,
      wifi_password: wifiPassword || null,
      plan_tier: opts.planTier,
      subscription_status: opts.subscriptionStatus,
      billing_provider: opts.billingProvider,
      provider_subscription_id: opts.providerSubscriptionId ?? null,
      current_period_end: new Date(
        Date.now() + periodDays * 24 * 60 * 60_000
      ).toISOString(),
      stations,
      tableCount,
      menuTemplate,
    });

    attachRestaurantToUser(snapshot.restaurant.id, snapshot.restaurant.slug);
    const dest = opts.upgradedQuery
      ? `/${snapshot.restaurant.slug}/admin?upgraded=${opts.planTier}`
      : `/${snapshot.restaurant.slug}/admin`;
    router.push(dest);
  };

  const handleActivate = async () => {
    setError(null);
    setSubmitting(true);
    try {
      if (activationMode === "trial") {
        await finalizeTenantCreation({
          planTier: "pro",
          subscriptionStatus: "trialing",
          billingProvider: provider,
        });
        return;
      }

      // Call billing checkout API
      const pendingRestaurantId = `pending-${slug}`;
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          restaurantId: pendingRestaurantId,
          planTier: selectedPlan,
          billingCycle,
          provider,
        }),
      });

      const data = (await res.json()) as CheckoutResponseBody & { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to start checkout.");
      }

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
            description: `${PLAN_DEFINITIONS[selectedPlan].name} (${
              billingCycle === "annual" ? "Annual" : "Monthly"
            }) · ${name}`,
            prefill: {
              name: user?.name || name,
              email: user?.email || undefined,
            },
            notes: {
              restaurant_id: pendingRestaurantId,
              plan_tier: selectedPlan,
            },
            theme: { color: brandColor || "#F25C2A" },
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
                      restaurantId: pendingRestaurantId,
                      planTier: selectedPlan,
                      billingCycle,
                      razorpay_payment_id: rzpResp.razorpay_payment_id,
                      razorpay_subscription_id:
                        rzpResp.razorpay_subscription_id || data.subscriptionId,
                      razorpay_signature: rzpResp.razorpay_signature,
                    }),
                  });
                  const verifyJson = (await verifyRes.json()) as {
                    verified?: boolean;
                    error?: string;
                  };
                  if (!verifyRes.ok || !verifyJson.verified) {
                    throw new Error(
                      verifyJson.error ?? "Subscription verification failed."
                    );
                  }
                  await finalizeTenantCreation({
                    planTier: selectedPlan,
                    subscriptionStatus: "active",
                    billingProvider: "razorpay",
                    providerSubscriptionId:
                      rzpResp.razorpay_subscription_id || data.subscriptionId,
                    upgradedQuery: true,
                  });
                  resolve();
                } catch (verifyErr) {
                  reject(verifyErr);
                }
              })();
            },
            modal: {
              ondismiss: () =>
                reject(new Error("Payment was canceled. You can retry anytime.")),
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

      // 3. Open interactive Demo Checkout Modal
      setDemoCheckoutSession(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete onboarding.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoCheckoutComplete = async (session: CheckoutResponseBody) => {
    setDemoCheckoutSession(null);
    setSubmitting(true);
    try {
      await finalizeTenantCreation({
        planTier: session.planTier,
        subscriptionStatus: "active",
        billingProvider: session.provider,
        providerSubscriptionId: session.subscriptionId ?? session.sessionId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create restaurant.");
    } finally {
      setSubmitting(false);
    }
  };

  const canAdvanceStep1 = name.trim().length >= 2 && slugStatus === "available";
  const canAdvanceStep2 = stations.length >= 1 && tableCount >= 4 && tableCount <= 12;

  const billingCurrency: "INR" | "USD" = provider === "razorpay" ? "INR" : "USD";
  const previewStyle = { "--brand-accent": brandColor } as CSSProperties;

  return (
    <div style={previewStyle} className="min-h-screen bg-surface-canvas text-ink-primary">
      {/* Header */}
      <header className="border-b border-surface-border bg-surface-card">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: "var(--brand-accent)" }}
            >
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight">TableOS Onboarding</p>
              <p className="text-[11px] text-ink-secondary">
                Launch your multi-tenant dining room in 60 seconds
              </p>
            </div>
          </Link>

          {/* Stepper */}
          <div className="flex items-center gap-2 text-xs font-semibold">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`flex h-7 w-7 items-center justify-center rounded-full tabular-mono transition ${
                  step === s
                    ? "text-white"
                    : step > s
                      ? "bg-status-live/15 text-status-live"
                      : "bg-surface-muted text-ink-muted"
                }`}
                style={step === s ? { backgroundColor: "var(--brand-accent)" } : undefined}
              >
                {step > s ? <Check className="h-3.5 w-3.5" /> : s}
              </div>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10">
        <AnimatePresence mode="wait">
          {/* ================================================================= */}
          {/* STEP 1: IDENTITY & BRANDING                                       */}
          {/* ================================================================= */}
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="grid gap-6 lg:grid-cols-5"
            >
              <div className="space-y-5 rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light lg:col-span-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
                    Step 1 of 3
                  </p>
                  <h1 className="mt-1 text-2xl font-extrabold">Identity &amp; Branding</h1>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Set your restaurant&apos;s URL slug, currency, guest Wi-Fi, and signature
                    brand accent.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                      Restaurant Name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => handleNameChange(e.target.value)}
                      placeholder="e.g. Saffron Bistro"
                      className="w-full rounded-xl border border-surface-border bg-surface-canvas px-4 py-2.5 text-sm outline-none focus:border-brand-accent"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                      Unique URL Slug
                    </label>
                    <div className="flex items-center rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 focus-within:border-brand-accent">
                      <span className="tabular-mono text-xs text-ink-muted">tableos.app/</span>
                      <input
                        type="text"
                        value={slug}
                        onChange={(e) => {
                          setSlugTouched(true);
                          setSlug(slugify(e.target.value));
                        }}
                        className="w-full bg-transparent pl-0.5 tabular-mono text-sm font-semibold outline-none"
                      />
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                      {slugStatus === "available" && (
                        <span className="inline-flex items-center gap-1 font-medium text-status-live">
                          <CheckCircle2 className="h-3.5 w-3.5" /> /{slug} is available
                        </span>
                      )}
                      {slugStatus === "taken" && (
                        <span className="inline-flex items-center gap-1 font-medium text-status-alert">
                          <XCircle className="h-3.5 w-3.5" /> /{slug} is already taken
                        </span>
                      )}
                      {slugStatus === "invalid" && (
                        <span className="text-ink-muted">
                          Use lowercase letters, numbers, and hyphens.
                        </span>
                      )}
                      {slugStatus === "checking" && (
                        <span className="text-ink-muted">Checking availability...</span>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                        Currency
                      </label>
                      <select
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-sm font-medium outline-none focus:border-brand-accent"
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c.symbol} value={c.symbol}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                        Brand Accent Color
                      </label>
                      <div className="flex items-center gap-2">
                        {ACCENT_PRESETS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setBrandColor(hex)}
                            className={`h-7 w-7 rounded-full border-2 transition ${
                              brandColor.toLowerCase() === hex.toLowerCase()
                                ? "scale-110 border-ink-primary"
                                : "border-transparent"
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`Select ${hex}`}
                          />
                        ))}
                        <input
                          type="color"
                          value={brandColor}
                          onChange={(e) => setBrandColor(e.target.value)}
                          className="h-7 w-7 cursor-pointer rounded-md border border-surface-border bg-transparent"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                        Guest Wi-Fi SSID
                      </label>
                      <input
                        type="text"
                        value={wifiSsid}
                        onChange={(e) => setWifiSsid(e.target.value)}
                        placeholder="MyBistro-Guest"
                        className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-sm outline-none focus:border-brand-accent"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                        Guest Wi-Fi Password
                      </label>
                      <input
                        type="text"
                        value={wifiPassword}
                        onChange={(e) => setWifiPassword(e.target.value)}
                        placeholder="Optional"
                        className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-sm outline-none focus:border-brand-accent"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={!canAdvanceStep1}
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white transition hover:opacity-95 disabled:opacity-50"
                    style={{ backgroundColor: "var(--brand-accent)" }}
                  >
                    Continue to Kitchen &amp; Floor
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Live Brand Preview */}
              <div className="space-y-4 lg:col-span-2">
                <div className="rounded-3xl border border-surface-border bg-surface-card p-5 shadow-card-light">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Live Guest Menu Preview
                  </p>
                  <div className="mt-4 rounded-2xl border border-surface-border bg-surface-canvas p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-extrabold text-white"
                          style={{ backgroundColor: brandColor }}
                        >
                          {(name || "R").charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-bold">{name || "Your Restaurant"}</p>
                          <p className="tabular-mono text-[11px] text-ink-muted">
                            /{slug || "slug"} · Table 1
                          </p>
                        </div>
                      </div>
                      <span className="h-2.5 w-2.5 rounded-full bg-status-live" />
                    </div>

                    <div className="mt-4 rounded-xl bg-surface-card p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">Chef&apos;s Special</span>
                        <span
                          className="tabular-mono font-bold"
                          style={{ color: brandColor }}
                        >
                          {currency}
                          {currency === "₹" ? "395" : "18.00"}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="mt-3 w-full rounded-xl py-2 text-xs font-bold text-white"
                        style={{ backgroundColor: brandColor }}
                      >
                        Add to Table Order
                      </button>
                    </div>

                    {wifiSsid && (
                      <div className="mt-3 flex items-center gap-2 rounded-xl bg-surface-card px-3 py-2 text-[11px] text-ink-secondary">
                        <Wifi className="h-3.5 w-3.5" style={{ color: brandColor }} />
                        <span>Wi-Fi: {wifiSsid}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ================================================================= */}
          {/* STEP 2: KITCHEN STATIONS & FLOOR SEED                             */}
          {/* ================================================================= */}
          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="space-y-6 rounded-3xl border border-surface-border bg-surface-card p-7 shadow-card-light"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
                  Step 2 of 3
                </p>
                <h1 className="mt-1 text-2xl font-extrabold">
                  Kitchen Stations &amp; Floor Seed
                </h1>
                <p className="mt-1 text-xs text-ink-secondary">
                  Configure your KDS stations, initial floor table count, and starter menu.
                </p>
              </div>

              {/* Kitchen Stations */}
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-xs font-bold text-ink-primary">
                  <ChefHat className="h-4 w-4 text-brand-accent" />
                  Kitchen Display Stations ({stations.length})
                </label>
                <div className="flex flex-wrap gap-2">
                  {stations.map((st, idx) => (
                    <span
                      key={st}
                      className="inline-flex items-center gap-2 rounded-xl border border-surface-border bg-surface-canvas px-3 py-2 text-xs font-semibold"
                    >
                      {st}
                      {stations.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveStation(idx)}
                          className="text-ink-muted hover:text-status-alert"
                          aria-label={`Remove ${st}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newStation}
                    onChange={(e) => setNewStation(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddStation();
                      }
                    }}
                    placeholder="Add station (e.g. Wood Oven, Bar, Grill)"
                    className="flex-1 rounded-xl border border-surface-border bg-surface-canvas px-4 py-2.5 text-sm outline-none focus:border-brand-accent"
                  />
                  <button
                    type="button"
                    onClick={handleAddStation}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-surface-border bg-surface-canvas px-4 py-2.5 text-xs font-bold hover:border-brand-accent"
                  >
                    <Plus className="h-4 w-4" />
                    Add
                  </button>
                </div>
              </div>

              {/* Table Count */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs font-bold text-ink-primary">
                    <Layers className="h-4 w-4 text-brand-accent" />
                    Initial Floor Tables
                  </label>
                  <span className="tabular-mono rounded-lg bg-brand-accent-soft px-2.5 py-1 text-xs font-bold text-brand-accent">
                    {tableCount} Tables
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={12}
                  value={tableCount}
                  onChange={(e) => setTableCount(Number(e.target.value))}
                  className="w-full accent-[var(--brand-accent)]"
                />
                <div className="flex justify-between tabular-mono text-[11px] text-ink-muted">
                  <span>4 tables</span>
                  <span>8 tables</span>
                  <span>12 tables</span>
                </div>
              </div>

              {/* Menu Template */}
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-xs font-bold text-ink-primary">
                  <Sparkles className="h-4 w-4 text-brand-accent" />
                  Starter Menu Template
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  {MENU_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setMenuTemplate(tpl.id)}
                      className={`rounded-2xl border p-4 text-left transition ${
                        menuTemplate === tpl.id
                          ? "border-brand-accent bg-brand-accent-soft"
                          : "border-surface-border bg-surface-canvas hover:border-ink-muted"
                      }`}
                    >
                      <p className="text-sm font-bold">{tpl.name}</p>
                      <p className="mt-1 text-xs text-ink-secondary">{tpl.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-surface-border px-4 py-2.5 text-xs font-semibold text-ink-secondary hover:text-ink-primary"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={!canAdvanceStep2}
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white transition hover:opacity-95 disabled:opacity-50"
                  style={{ backgroundColor: "var(--brand-accent)" }}
                >
                  Continue to Plan &amp; Activate
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* ================================================================= */}
          {/* STEP 3: CHOOSE PLAN & ACTIVATE                                    */}
          {/* ================================================================= */}
          {step === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="space-y-6 rounded-3xl border border-surface-border bg-surface-card p-7 shadow-card-light"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
                  Step 3 of 3
                </p>
                <h1 className="mt-1 text-2xl font-extrabold">Choose Plan &amp; Activate</h1>
                <p className="mt-1 text-xs text-ink-secondary">
                  Start with a risk-free 14-day Pro Trial or subscribe immediately via Razorpay
                  or Stripe.
                </p>
              </div>

              {/* Activation Mode Toggle */}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setActivationMode("trial")}
                  className={`rounded-2xl border p-4 text-left transition ${
                    activationMode === "trial"
                      ? "border-brand-accent bg-brand-accent-soft"
                      : "border-surface-border bg-surface-canvas"
                  }`}
                >
                  <p className="text-sm font-bold">14-Day Growth / Pro Trial</p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    No card required today. Full access to 25 tables, unlimited stations &amp;
                    Engagement Hub.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActivationMode("subscribe")}
                  className={`rounded-2xl border p-4 text-left transition ${
                    activationMode === "subscribe"
                      ? "border-brand-accent bg-brand-accent-soft"
                      : "border-surface-border bg-surface-canvas"
                  }`}
                >
                  <p className="text-sm font-bold">Subscribe Immediately</p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Activate Pro or Enterprise via Razorpay (INR) or Stripe (USD).
                  </p>
                </button>
              </div>

              {activationMode === "subscribe" && (
                <div className="space-y-4 rounded-2xl border border-surface-border bg-surface-canvas p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex rounded-xl border border-surface-border bg-surface-card p-1">
                      <button
                        type="button"
                        onClick={() => setProvider("razorpay")}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          provider === "razorpay"
                            ? "bg-brand-accent text-white"
                            : "text-ink-secondary"
                        }`}
                      >
                        Razorpay (INR ₹)
                      </button>
                      <button
                        type="button"
                        onClick={() => setProvider("stripe")}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          provider === "stripe"
                            ? "bg-brand-accent text-white"
                            : "text-ink-secondary"
                        }`}
                      >
                        Stripe (USD $)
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

                  <div className="grid gap-3 sm:grid-cols-2">
                    {(["pro", "enterprise"] as const).map((tier) => {
                      const plan = PLAN_DEFINITIONS[tier];
                      const pricing = getBillingPrice(tier, billingCurrency, billingCycle);
                      const active = selectedPlan === tier;
                      return (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => setSelectedPlan(tier)}
                          className={`rounded-2xl border bg-surface-card p-4 text-left transition ${
                            active ? "border-brand-accent ring-1 ring-brand-accent/40" : "border-surface-border"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold">{plan.name}</span>
                            <span className="tabular-mono text-sm font-extrabold text-brand-accent">
                              {pricing.currencySymbol}
                              {pricing.monthlyEquivalent.toLocaleString(
                                billingCurrency === "INR" ? "en-IN" : "en-US"
                              )}
                              /mo
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-ink-secondary">{plan.tagline}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-status-alert/30 bg-status-alert/10 px-4 py-3 text-xs font-medium text-status-alert">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-surface-border px-4 py-2.5 text-xs font-semibold text-ink-secondary hover:text-ink-primary"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleActivate()}
                  className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-60"
                  style={{ backgroundColor: "var(--brand-accent)" }}
                >
                  {activationMode === "trial" ? (
                    <>
                      <Sparkles className="h-4 w-4" />
                      {submitting ? "Creating Workspace..." : "Launch 14-Day Pro Trial"}
                    </>
                  ) : (
                    <>
                      <CreditCard className="h-4 w-4" />
                      {submitting ? "Starting Checkout..." : "Proceed to Checkout"}
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <DemoCheckoutModal
        session={demoCheckoutSession}
        restaurantName={name}
        onClose={() => setDemoCheckoutSession(null)}
        onComplete={handleDemoCheckoutComplete}
      />
    </div>
  );
}
