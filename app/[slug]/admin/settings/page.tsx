"use client";

import { use, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Edit3,
  KeyRound,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unplug,
  Wifi,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { getAuthHeaders } from "@/lib/auth/client-token";
import { canAddKitchenStation, hasFeature, PLAN_DEFINITIONS } from "@/lib/plans";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { EnabledFeatures } from "@/lib/types";

const ACCENT_PRESETS = [
  "#F25C2A",
  "#D9381E",
  "#16A34A",
  "#2563EB",
  "#9333EA",
  "#CA8A04",
];

export default function AdminSettingsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { snapshot, loading, client, refresh } = useTenantSnapshot(slug);
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [brandColor, setBrandColor] = useState("#F25C2A");
  const [currency, setCurrency] = useState("₹");
  const [taxPercent, setTaxPercent] = useState("5");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [features, setFeatures] = useState<EnabledFeatures>({});
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [newStationName, setNewStationName] = useState("");
  const [stationError, setStationError] = useState<string | null>(null);
  const [editingStationId, setEditingStationId] = useState<string | null>(null);
  const [editingStationName, setEditingStationName] = useState("");

  // Per-restaurant BYOK Razorpay payment config state
  const [paymentConfigLoading, setPaymentConfigLoading] = useState(false);
  const [paymentConfigured, setPaymentConfigured] = useState(false);
  const [onlinePaymentsEnabled, setOnlinePaymentsEnabled] = useState(false);
  const [razorpayKeyId, setRazorpayKeyId] = useState("");
  const [razorpayKeySecret, setRazorpayKeySecret] = useState("");
  const [maskedSecret, setMaskedSecret] = useState<string | null>(null);
  const [keyMode, setKeyMode] = useState<"test" | "live" | null>(null);
  const [savingPaymentConfig, setSavingPaymentConfig] = useState(false);
  const [disconnectingPayment, setDisconnectingPayment] = useState(false);
  const [paymentConfigError, setPaymentConfigError] = useState<string | null>(null);
  const [paymentConfigNotice, setPaymentConfigNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!snapshot) return;
    const r = snapshot.restaurant;
    setName(r.name);
    setLogoUrl(r.logo_url ?? "");
    setBrandColor(r.brand_color);
    setCurrency(r.currency);
    setTaxPercent(String(Number((r.tax_rate * 100).toFixed(2))));
    setWifiSsid(r.wifi_ssid ?? "");
    setWifiPassword(r.wifi_password ?? "");
    setFeatures(r.enabled_features_json ?? {});
  }, [snapshot]);

  const restaurantId = snapshot?.restaurant.id ?? null;

  useEffect(() => {
    if (!restaurantId) return;
    let active = true;
    setPaymentConfigLoading(true);
    setPaymentConfigError(null);

    void (async () => {
      try {
        const authHeaders = await getAuthHeaders();
        const res = await fetch(
          `/api/admin/payment-config?restaurantId=${encodeURIComponent(restaurantId)}`,
          {
            headers: authHeaders,
            cache: "no-store",
          }
        );
        const data = (await res.json()) as {
          configured?: boolean;
          onlinePaymentsEnabled?: boolean;
          razorpayKeyId?: string | null;
          maskedSecret?: string | null;
          keyMode?: "test" | "live" | null;
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setPaymentConfigError(data.error ?? "Unable to load payment configuration.");
          return;
        }
        setPaymentConfigured(Boolean(data.configured));
        setOnlinePaymentsEnabled(Boolean(data.onlinePaymentsEnabled));
        setRazorpayKeyId(data.razorpayKeyId ?? "");
        setMaskedSecret(data.maskedSecret ?? null);
        setKeyMode(data.keyMode ?? null);
      } catch {
        if (active) {
          setPaymentConfigError("Unable to load payment configuration.");
        }
      } finally {
        if (active) setPaymentConfigLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [restaurantId]);

  if (loading || !snapshot) {
    return (
      <div className="rounded-2xl border border-surface-border bg-surface-card p-12 text-center text-sm text-ink-secondary">
        Loading Settings...
      </div>
    );
  }

  const { restaurant, stations } = snapshot;
  const stationLimit = canAddKitchenStation(restaurant, stations.length);

  // Plan-level check (ignoring tenant toggle override so we know if the plan itself supports it)
  const planAllowsEngagement =
    PLAN_DEFINITIONS[restaurant.plan_tier].features.engagementHub &&
    (restaurant.subscription_status === "active" ||
      restaurant.subscription_status === "trialing");

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await client.updateRestaurant(restaurant.id, {
        name: name.trim() || restaurant.name,
        logo_url: logoUrl.trim() || null,
        brand_color: brandColor,
        currency,
        tax_rate: Math.max(0, Number(taxPercent) || 0) / 100,
        wifi_ssid: wifiSsid.trim() || null,
        wifi_password: wifiPassword.trim() || null,
        enabled_features_json: features,
      });
      await refresh();
      setSavedNotice(true);
      toast("Restaurant settings saved & synced live");
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleAddStation = async (e: FormEvent) => {
    e.preventDefault();
    setStationError(null);
    if (!newStationName.trim()) return;
    if (!stationLimit.allowed) {
      setStationError(stationLimit.reason ?? "Station limit reached.");
      return;
    }
    const stationLabel = newStationName.trim();
    await client.createKitchenStation({
      restaurant_id: restaurant.id,
      name: stationLabel,
      sort_order: stations.length + 1,
    });
    setNewStationName("");
    await refresh();
    toast(`Kitchen station "${stationLabel}" added`);
  };

  const handleRenameStation = async (stationId: string) => {
    if (!editingStationName.trim()) return;
    await client.updateKitchenStation(restaurant.id, stationId, {
      name: editingStationName.trim(),
    });
    setEditingStationId(null);
    await refresh();
    toast("Kitchen station renamed");
  };

  const handleDeleteStation = async (stationId: string) => {
    if (stations.length <= 1) return;
    await client.deleteKitchenStation(restaurant.id, stationId);
    await refresh();
    toast("Kitchen station removed", "info");
  };

  const toggleFeatureFlag = (key: keyof EnabledFeatures) => {
    if (!planAllowsEngagement) return;
    setFeatures((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSavePaymentConfig = async (e: FormEvent) => {
    e.preventDefault();
    setPaymentConfigError(null);
    setPaymentConfigNotice(null);

    const trimmedKeyId = razorpayKeyId.trim();
    const trimmedSecret = razorpayKeySecret.trim();

    if (!trimmedKeyId) {
      setPaymentConfigError(
        "Please enter your Razorpay Key ID (starting with rzp_test_ or rzp_live_)."
      );
      return;
    }
    if (!/^rzp_(test|live)_[A-Za-z0-9]+$/.test(trimmedKeyId)) {
      setPaymentConfigError(
        "Invalid Razorpay Key ID format. It must start with rzp_test_ or rzp_live_."
      );
      return;
    }
    if (!paymentConfigured && !trimmedSecret) {
      setPaymentConfigError("Please enter your Razorpay Key Secret.");
      return;
    }

    setSavingPaymentConfig(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/admin/payment-config", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          razorpayKeyId: trimmedKeyId,
          razorpayKeySecret: trimmedSecret || undefined,
          onlinePaymentsEnabled: paymentConfigured ? onlinePaymentsEnabled : true,
        }),
      });
      const data = (await res.json()) as {
        configured?: boolean;
        onlinePaymentsEnabled?: boolean;
        razorpayKeyId?: string | null;
        maskedSecret?: string | null;
        keyMode?: "test" | "live" | null;
        error?: string;
      };
      if (!res.ok) {
        setPaymentConfigError(data.error ?? "Failed to save Razorpay keys.");
        return;
      }

      setPaymentConfigured(Boolean(data.configured));
      setOnlinePaymentsEnabled(Boolean(data.onlinePaymentsEnabled));
      setRazorpayKeyId(data.razorpayKeyId ?? trimmedKeyId);
      setMaskedSecret(data.maskedSecret ?? null);
      setKeyMode(data.keyMode ?? null);
      setRazorpayKeySecret("");
      setPaymentConfigNotice("Razorpay keys encrypted & saved securely.");
      toast("Guest online payment settings saved");
      setTimeout(() => setPaymentConfigNotice(null), 3000);
    } catch {
      setPaymentConfigError("Network error while saving Razorpay keys.");
    } finally {
      setSavingPaymentConfig(false);
    }
  };

  const handleDisconnectPayment = async () => {
    setPaymentConfigError(null);
    setPaymentConfigNotice(null);
    setDisconnectingPayment(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(
        `/api/admin/payment-config?restaurantId=${encodeURIComponent(restaurant.id)}`,
        {
          method: "DELETE",
          headers: authHeaders,
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setPaymentConfigError(data.error ?? "Failed to disconnect Razorpay.");
        return;
      }

      setPaymentConfigured(false);
      setOnlinePaymentsEnabled(false);
      setRazorpayKeyId("");
      setRazorpayKeySecret("");
      setMaskedSecret(null);
      setKeyMode(null);
      toast("Razorpay disconnected — guest bills set to Cash Only", "info");
    } catch {
      setPaymentConfigError("Network error while disconnecting Razorpay.");
    } finally {
      setDisconnectingPayment(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
          Restaurant Settings
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
          Branding, Stations &amp; Engagement Hub
        </h1>
        <p className="mt-1 text-xs text-ink-secondary">
          Customize your guest experience, tax rules, Wi-Fi card, and kitchen routing.
        </p>
      </div>

      {/* Main Restaurant Settings Form */}
      <form
        onSubmit={(e) => void handleSaveSettings(e)}
        className="space-y-6 rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light"
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Restaurant Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-sm outline-none focus:border-brand-accent"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Logo URL (Optional)
            </label>
            <input
              type="url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-sm outline-none focus:border-brand-accent"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Brand Accent Color (Live Preview)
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
                />
              ))}
              <input
                type="color"
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                className="h-7 w-7 cursor-pointer rounded border border-surface-border"
              />
              <span className="tabular-mono text-xs text-ink-muted">{brandColor}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3 py-2.5 text-sm outline-none focus:border-brand-accent"
              >
                <option value="₹">INR (₹)</option>
                <option value="$">USD ($)</option>
                <option value="€">EUR (€)</option>
                <option value="£">GBP (£)</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                Tax Rate (%)
              </label>
              <input
                type="number"
                min="0"
                max="30"
                step="0.1"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3 py-2.5 tabular-mono text-sm outline-none focus:border-brand-accent"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <Wifi className="h-3.5 w-3.5 text-brand-accent" />
              Guest Wi-Fi SSID
            </label>
            <input
              type="text"
              value={wifiSsid}
              onChange={(e) => setWifiSsid(e.target.value)}
              placeholder="Restaurant-Guest"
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

        {/* Engagement Hub Feature Toggles */}
        <div className="border-t border-surface-border pt-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-extrabold">
                <Sparkles className="h-4 w-4 text-brand-accent" />
                Engagement Hub Features
              </h2>
              <p className="text-xs text-ink-secondary">
                Boost dwell time and repeat visits right from the guest QR menu.
              </p>
            </div>
            {!planAllowsEngagement && (
              <Link
                href={`/${slug}/admin/billing`}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand-accent-soft px-3 py-1 text-[11px] font-bold text-brand-accent"
              >
                <Lock className="h-3 w-3" />
                Pro Feature · Upgrade
              </Link>
            )}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              {
                key: "wifi_share" as const,
                planFeature: "wifiShare" as const,
                label: "Wi-Fi Card",
                desc: "1-tap copy & connect guest Wi-Fi card",
              },
              {
                key: "rewards" as const,
                planFeature: "rewards" as const,
                label: "Loyalty Rewards",
                desc: "Table check-in points & repeat offers",
              },
              {
                key: "spice_quiz_games" as const,
                planFeature: "spiceQuizGames" as const,
                label: "Spice Quiz Games",
                desc: "Interactive table-vs-table trivia while waiting",
              },
            ].map((item) => {
              const unlocked = hasFeature(
                { ...restaurant, enabled_features_json: features },
                item.planFeature
              );
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={!planAllowsEngagement}
                  onClick={() => toggleFeatureFlag(item.key)}
                  className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                    !planAllowsEngagement
                      ? "cursor-not-allowed border-surface-border bg-surface-muted opacity-65"
                      : unlocked
                        ? "border-brand-accent bg-brand-accent-soft/40"
                        : "border-surface-border bg-surface-canvas"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-xs font-bold">{item.label}</span>
                    {!planAllowsEngagement ? (
                      <Lock className="h-3.5 w-3.5 text-ink-muted" />
                    ) : (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          unlocked
                            ? "bg-status-live/15 text-status-live"
                            : "bg-surface-muted text-ink-muted"
                        }`}
                      >
                        {unlocked ? "ON" : "OFF"}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-ink-secondary">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-live">
              <CheckCircle2 className="h-4 w-4" />
              Settings saved &amp; synced live!
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-50"
            style={{ backgroundColor: brandColor }}
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>

      {/* Guest Online Payments (BYOK Razorpay) */}
      <section className="space-y-5 rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold">
              <CreditCard className="h-4 w-4 text-brand-accent" />
              Guest Online Payments (Razorpay)
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Connect your restaurant&apos;s own Razorpay merchant account for QR table UPI &amp; card payments.
            </p>
          </div>

          {paymentConfigLoading ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 text-[11px] font-bold text-ink-muted">
              Checking status...
            </span>
          ) : paymentConfigured && onlinePaymentsEnabled && keyMode === "live" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-status-live/15 px-3 py-1 text-[11px] font-bold text-status-live">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Connected · Live Mode
            </span>
          ) : paymentConfigured && onlinePaymentsEnabled && keyMode === "test" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-600">
              <ShieldCheck className="h-3.5 w-3.5" />
              Connected · Test Mode
            </span>
          ) : paymentConfigured && !onlinePaymentsEnabled ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 text-[11px] font-bold text-ink-secondary">
              Paused · Cash Only
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 text-[11px] font-bold text-ink-muted">
              Not Connected — Cash Only
            </span>
          )}
        </div>

        <div className="flex items-start gap-2.5 rounded-2xl border border-surface-border bg-surface-canvas px-4 py-3 text-xs text-ink-secondary">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" />
          <p>
            Guest table bills settle{" "}
            <span className="font-bold text-ink-primary">
              directly into your restaurant&apos;s own Razorpay bank account
            </span>
            . Your Razorpay Key Secret is encrypted at rest with AES-256-GCM and is never
            exposed to browsers or guests.
          </p>
        </div>

        {paymentConfigError && (
          <div className="flex items-center gap-2 rounded-2xl border border-status-alert/30 bg-status-alert/10 px-4 py-3 text-xs font-medium text-status-alert">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{paymentConfigError}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSavePaymentConfig(e)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                <KeyRound className="h-3.5 w-3.5 text-brand-accent" />
                Razorpay Key ID
              </label>
              <input
                type="text"
                value={razorpayKeyId}
                onChange={(e) => setRazorpayKeyId(e.target.value)}
                placeholder="rzp_test_... or rzp_live_..."
                className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 tabular-mono text-sm outline-none focus:border-brand-accent"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                <Lock className="h-3.5 w-3.5 text-brand-accent" />
                Razorpay Key Secret
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={razorpayKeySecret}
                onChange={(e) => setRazorpayKeySecret(e.target.value)}
                placeholder={
                  maskedSecret
                    ? `${maskedSecret} (leave blank to keep saved)`
                    : "Enter Razorpay Key Secret"
                }
                className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 tabular-mono text-sm outline-none focus:border-brand-accent"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-surface-border bg-surface-canvas px-4 py-3">
            <div>
              <p className="text-xs font-bold text-ink-primary">
                Enable Online Table Payments
              </p>
              <p className="text-[11px] text-ink-secondary">
                When turned off, guests will only see Cash at Table on their QR bill.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={onlinePaymentsEnabled}
              onClick={() => setOnlinePaymentsEnabled((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                onlinePaymentsEnabled ? "bg-status-live" : "bg-surface-border"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                  onlinePaymentsEnabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {paymentConfigNotice ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-live">
                <CheckCircle2 className="h-4 w-4" />
                {paymentConfigNotice}
              </span>
            ) : (
              <span />
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {paymentConfigured && (
                <button
                  type="button"
                  disabled={disconnectingPayment || savingPaymentConfig}
                  onClick={() => void handleDisconnectPayment()}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-status-alert/30 bg-status-alert/10 px-4 py-2.5 text-xs font-bold text-status-alert transition hover:bg-status-alert/15 disabled:opacity-50"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  {disconnectingPayment ? "Disconnecting..." : "Disconnect"}
                </button>
              )}
              <button
                type="submit"
                disabled={savingPaymentConfig || disconnectingPayment}
                className="inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-50"
                style={{ backgroundColor: brandColor }}
              >
                <Save className="h-4 w-4" />
                {savingPaymentConfig ? "Saving Keys..." : "Save Payment Keys"}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Kitchen Stations Management */}
      <section className="space-y-4 rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold">
              <ChefHat className="h-4 w-4 text-brand-accent" />
              Kitchen Stations ({stations.length} / {stationLimit.limit ?? "∞"})
            </h2>
            <p className="text-xs text-ink-secondary">
              Route incoming dishes to dedicated KDS screens (e.g., Tandoor, Curry, Bar).
            </p>
          </div>
        </div>

        {stationError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-accent/40 bg-brand-accent-soft p-3.5 text-xs">
            <span className="inline-flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 text-brand-accent" />
              {stationError}
            </span>
            <Link
              href={`/${slug}/admin/billing`}
              className="rounded-lg bg-brand-accent px-3 py-1 font-bold text-white"
            >
              Upgrade Plan →
            </Link>
          </div>
        )}

        <form onSubmit={(e) => void handleAddStation(e)} className="flex gap-2">
          <input
            type="text"
            value={newStationName}
            onChange={(e) => setNewStationName(e.target.value)}
            placeholder="New station name (e.g. Wood Oven, Grill, Pastry)"
            className="flex-1 rounded-xl border border-surface-border bg-surface-canvas px-4 py-2.5 text-sm outline-none focus:border-brand-accent"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-accent px-4 py-2.5 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            Add Station
          </button>
        </form>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {stations.map((station) => {
            const isEditing = editingStationId === station.id;
            return (
              <div
                key={station.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-surface-border bg-surface-canvas px-4 py-3"
              >
                {isEditing ? (
                  <div className="flex flex-1 items-center gap-1.5">
                    <input
                      type="text"
                      value={editingStationName}
                      onChange={(e) => setEditingStationName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void handleRenameStation(station.id);
                      }}
                      className="w-full rounded-lg border border-brand-accent bg-surface-card px-2 py-1 text-xs outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => void handleRenameStation(station.id)}
                      className="rounded-lg bg-status-live/15 px-2 py-1 text-[11px] font-bold text-status-live"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <span className="text-sm font-bold">{station.name}</span>
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingStationId(station.id);
                      setEditingStationName(station.name);
                    }}
                    className="rounded-lg p-1.5 text-ink-muted hover:text-ink-primary"
                    title="Rename station"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={stations.length <= 1}
                    onClick={() => void handleDeleteStation(station.id)}
                    className="rounded-lg p-1.5 text-ink-muted hover:text-status-alert disabled:opacity-30"
                    title="Delete station"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
