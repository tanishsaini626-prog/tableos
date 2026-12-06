"use client";

import { useState, type CSSProperties } from "react";
import { motion } from "framer-motion";
import {
  BellRing,
  CheckCircle2,
  ChefHat,
  Database,
  Flame,
  Layers,
  Moon,
  Radio,
  RotateCcw,
  Sparkles,
  Sun,
  UtensilsCrossed,
  Wifi,
} from "lucide-react";
import {
  PLAN_DEFINITIONS,
  PLAN_ORDER,
  canAddKitchenStation,
  canAddTable,
  formatPlanPrice,
  hasFeature,
} from "@/lib/plans";
import { formatMoney } from "@/lib/store";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";

const DEMO_SLUGS = ["zaika", "bella-napoli"] as const;

export function PhaseOneWorkbench() {
  const [activeSlug, setActiveSlug] = useState<(typeof DEMO_SLUGS)[number]>("zaika");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const { snapshot, loading, mode, lastEvent, client } = useTenantSnapshot(activeSlug);

  const brandColor = snapshot?.restaurant.brand_color ?? "#F25C2A";
  const themeStyle = {
    "--brand-accent": brandColor,
  } as CSSProperties;

  const activeOrders = snapshot?.orders.filter((o) => o.status !== "paid") ?? [];
  const totalRevenue =
    snapshot?.orders.reduce((sum, o) => sum + o.total_amount, 0) ?? 0;

  const handleToggleWaiter = async (tableId: string, current: boolean) => {
    if (!snapshot) return;
    await client.callWaiter(snapshot.restaurant.id, tableId, !current);
  };

  return (
    <div
      data-theme={theme}
      style={themeStyle}
      className="min-h-screen bg-surface-canvas text-ink-primary transition-colors duration-300"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-surface-border bg-surface-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-glow-orange"
              style={{ backgroundColor: "var(--brand-accent)" }}
            >
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight">TableOS</h1>
              <p className="text-xs text-ink-secondary">
                Multi-Tenant Restaurant OS · Phase 1 Foundation
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Tenant Switcher */}
            <div className="flex rounded-xl border border-surface-border bg-surface-muted p-1">
              {DEMO_SLUGS.map((slug) => {
                const active = slug === activeSlug;
                return (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => setActiveSlug(slug)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-surface-card text-ink-primary shadow-sm"
                        : "text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    {slug === "zaika" ? "Zaika (₹)" : "Bella Napoli ($)"}
                  </button>
                );
              })}
            </div>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              className="inline-flex items-center gap-2 rounded-xl border border-surface-border bg-surface-card px-3 py-2 text-xs font-semibold text-ink-primary hover:opacity-90"
            >
              {theme === "light" ? (
                <>
                  <Moon className="h-3.5 w-3.5 text-brand-accent" />
                  Ops Dark Theme
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5 text-brand-accent" />
                  Guest Light Theme
                </>
              )}
            </button>

            {mode === "local-demo" && client.resetDemoData && (
              <button
                type="button"
                onClick={() => client.resetDemoData?.()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-surface-border bg-surface-card px-3 py-2 text-xs font-medium text-ink-secondary hover:text-ink-primary"
                title="Reset seeded localStorage demo data"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Seed
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        {/* Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-surface-border bg-surface-card px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-2 font-semibold">
              <span className="h-2 w-2 rounded-full bg-status-live animate-pulse-live" />
              <Database className="h-3.5 w-3.5 text-ink-secondary" />
              Data Engine:{" "}
              <span className="tabular-mono text-status-live">
                {mode === "supabase" ? "Supabase Realtime" : "Local Demo + BroadcastChannel"}
              </span>
            </span>
            {snapshot && (
              <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                <Wifi className="h-3.5 w-3.5" />
                Wi-Fi:{" "}
                <span className="tabular-mono text-ink-primary">
                  {snapshot.restaurant.wifi_ssid}
                </span>
              </span>
            )}
          </div>
          {lastEvent && (
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
              <Radio className="h-3.5 w-3.5 text-status-live" />
              Last sync:{" "}
              <span className="tabular-mono text-ink-primary">
                {lastEvent.entity} ({lastEvent.eventType})
              </span>
            </span>
          )}
        </div>

        {loading || !snapshot ? (
          <div className="rounded-2xl border border-surface-border bg-surface-card p-12 text-center text-sm text-ink-secondary">
            Loading tenant workspace...
          </div>
        ) : (
          <>
            {/* Tenant KPI Overview */}
            <motion.section
              key={snapshot.restaurant.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="rounded-2xl border border-surface-border bg-surface-card p-5">
                <div className="flex items-center justify-between text-xs text-ink-secondary">
                  <span>Active Tenant</span>
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: "var(--brand-accent)" }}
                  />
                </div>
                <p className="mt-2 text-2xl font-bold">{snapshot.restaurant.name}</p>
                <p className="mt-1 tabular-mono text-xs text-ink-muted">
                  /{snapshot.restaurant.slug} · {snapshot.restaurant.plan_tier.toUpperCase()}
                </p>
              </div>

              <div className="rounded-2xl border border-surface-border bg-surface-card p-5">
                <div className="flex items-center justify-between text-xs text-ink-secondary">
                  <span>Kitchen Stations</span>
                  <ChefHat className="h-4 w-4 text-brand-accent" />
                </div>
                <p className="mt-2 tabular-mono text-2xl font-bold">
                  {snapshot.stations.length}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  {snapshot.stations.map((s) => s.name).join(" · ")}
                </p>
              </div>

              <div className="rounded-2xl border border-surface-border bg-surface-card p-5">
                <div className="flex items-center justify-between text-xs text-ink-secondary">
                  <span>Floor Tables</span>
                  <Layers className="h-4 w-4 text-brand-accent" />
                </div>
                <p className="mt-2 tabular-mono text-2xl font-bold">
                  {snapshot.tables.length} /{" "}
                  {canAddTable(snapshot.restaurant, snapshot.tables.length).limit ?? "∞"}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  {snapshot.tables.filter((t) => t.needs_waiter).length} waiter alert(s) active
                </p>
              </div>

              <div className="rounded-2xl border border-surface-border bg-surface-card p-5">
                <div className="flex items-center justify-between text-xs text-ink-secondary">
                  <span>Live Order Volume</span>
                  <UtensilsCrossed className="h-4 w-4 text-status-live" />
                </div>
                <p className="mt-2 tabular-mono text-2xl font-bold">
                  {formatMoney(totalRevenue, snapshot.restaurant.currency)}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  {activeOrders.length} active ticket(s) · {snapshot.menuItems.length} dishes
                </p>
              </div>
            </motion.section>

            {/* Live Floor Tables (Tests Cross-Tab BroadcastChannel Sync) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold">Live Floor Tables</h2>
                  <p className="text-xs text-ink-secondary">
                    Click any table to toggle a waiter alert — open a second browser tab to watch
                    real-time sync across tabs.
                  </p>
                </div>
                <span className="tabular-mono text-xs text-ink-muted">
                  Station Limit:{" "}
                  {canAddKitchenStation(snapshot.restaurant, snapshot.stations.length).limit ??
                    "Unlimited"}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {snapshot.tables.map((table) => (
                  <button
                    key={table.id}
                    type="button"
                    onClick={() => void handleToggleWaiter(table.id, table.needs_waiter)}
                    className={`flex items-center justify-between rounded-2xl border bg-surface-card p-4 text-left transition ${
                      table.needs_waiter
                        ? "ops-alert-ring"
                        : "border-surface-border hover:border-brand-accent"
                    }`}
                  >
                    <div>
                      <p className="font-semibold">{table.label}</p>
                      <p className="mt-0.5 tabular-mono text-xs text-ink-secondary">
                        Seats {table.capacity} · {table.shape} · {table.status}
                      </p>
                    </div>
                    {table.needs_waiter ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-status-alert/15 px-2.5 py-1 text-xs font-semibold text-status-alert">
                        <BellRing className="h-3.5 w-3.5" />
                        Waiter
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-status-live/15 px-2.5 py-1 text-xs font-semibold text-status-live">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Synced
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </section>

            {/* Seeded Menu Sample */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">
                  Seeded Menu ({snapshot.menuItems.length} items)
                </h2>
                <span className="inline-flex items-center gap-1 text-xs text-ink-secondary">
                  <Sparkles className="h-3.5 w-3.5 text-brand-accent" />
                  Engagement Hub:{" "}
                  {hasFeature(snapshot.restaurant, "engagementHub") ? "Unlocked" : "Locked"}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {snapshot.menuItems.slice(0, 6).map((item) => {
                  const station = snapshot.stations.find((s) => s.id === item.station_id);
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-surface-border bg-surface-card p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold">{item.name}</h3>
                        <span className="tabular-mono text-sm font-bold text-brand-accent">
                          {formatMoney(item.price_full, snapshot.restaurant.currency)}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
                        {item.description}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {station && (
                          <span className="rounded-md bg-surface-muted px-2 py-0.5 font-medium text-ink-secondary">
                            {station.name}
                          </span>
                        )}
                        {item.price_half !== null && (
                          <span className="tabular-mono rounded-md bg-surface-muted px-2 py-0.5 text-ink-secondary">
                            Half: {formatMoney(item.price_half, snapshot.restaurant.currency)}
                          </span>
                        )}
                        {item.is_deal && (
                          <span className="rounded-md bg-brand-accent-soft px-2 py-0.5 font-semibold text-brand-accent">
                            Chef Deal
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Plan Tiers Overview */}
            <section className="space-y-3">
              <h2 className="text-lg font-bold">SaaS Plan Feature Gating</h2>
              <div className="grid gap-4 md:grid-cols-3">
                {PLAN_ORDER.map((tier) => {
                  const plan = PLAN_DEFINITIONS[tier];
                  const isCurrent = snapshot.restaurant.plan_tier === tier;
                  return (
                    <div
                      key={tier}
                      className={`rounded-2xl border bg-surface-card p-5 ${
                        isCurrent ? "border-brand-accent" : "border-surface-border"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold">{plan.name}</h3>
                        {isCurrent && (
                          <span className="rounded-full bg-brand-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand-accent">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="mt-2 tabular-mono text-xl font-bold">
                        {formatPlanPrice(tier, snapshot.restaurant.currency)}
                      </p>
                      <p className="mt-1 text-xs text-ink-secondary">{plan.tagline}</p>
                      <ul className="mt-4 space-y-1.5 text-xs text-ink-secondary">
                        {plan.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-live" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
