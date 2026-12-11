"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Banknote,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Download,
  Flame,
  Lock,
  Receipt,
  Star,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { hasFeature, PLAN_DEFINITIONS } from "@/lib/plans";
import { formatMoney } from "@/lib/store";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { PlanTier } from "@/lib/types";

export default function AdminOverviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { snapshot, loading, error, refresh } = useTenantSnapshot(slug);
  const [upgradedPlan, setUpgradedPlan] = useState<PlanTier | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const upgraded = new URLSearchParams(window.location.search).get("upgraded");
    if (upgraded && upgraded in PLAN_DEFINITIONS) {
      setUpgradedPlan(upgraded as PlanTier);
      void refresh();
    }
  }, [refresh]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-surface-border bg-surface-card p-12 text-center text-sm text-ink-secondary">
        Loading live analytics...
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="rounded-2xl border border-surface-border bg-surface-card p-10 text-center">
        <p className="text-base font-bold">Restaurant not found</p>
        <p className="mt-1 text-xs text-ink-secondary">{error}</p>
        <Link
          href="/onboarding"
          className="mt-4 inline-block rounded-xl bg-brand-accent px-4 py-2 text-xs font-bold text-white"
        >
          Launch Onboarding Wizard
        </Link>
      </div>
    );
  }

  const { restaurant, orders, orderItems, menuItems, tables, stations, reviews } = snapshot;

  // KPI calculations
  const todaysRevenue = orders.reduce((sum, o) => sum + o.total_amount, 0);
  const totalOrders = orders.length;
  const avgTicket = totalOrders > 0 ? todaysRevenue / totalOrders : 0;
  const avgRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  // Top-selling dishes leaderboard
  const dishStats = new Map<
    string,
    { name: string; count: number; revenue: number; stationName: string }
  >();
  for (const oi of orderItems) {
    const item = menuItems.find((m) => m.id === oi.menu_item_id);
    if (!item) continue;
    const station = stations.find((s) => s.id === (oi.station_id ?? item.station_id));
    const prev = dishStats.get(item.id) ?? {
      name: item.name,
      count: 0,
      revenue: 0,
      stationName: station?.name ?? "Kitchen",
    };
    prev.count += oi.quantity;
    prev.revenue += oi.unit_price * oi.quantity;
    dishStats.set(item.id, prev);
  }
  const topDishes = Array.from(dishStats.values())
    .sort((a, b) => b.count - a.count || b.revenue - a.revenue)
    .slice(0, 5);

  // Active table & kitchen load summary
  const occupiedTables = tables.filter((t) => t.status !== "available" && t.status !== "idle");
  const waiterAlerts = tables.filter((t) => t.needs_waiter);
  const activeKitchenItems = orderItems.filter((oi) => oi.status !== "ready");

  // Kitchen Prep-Time & SLA Analytics
  const canPriorityAnalytics = hasFeature(restaurant, "priorityAnalytics");
  const nowMs = Date.now();
  const kitchenOrders = orders.filter((o) => Boolean(o.sent_to_kitchen_at));

  const prepDurationsMin = kitchenOrders.map((o) => {
    const startMs = new Date(o.sent_to_kitchen_at!).getTime();
    const endMs = o.ready_at
      ? new Date(o.ready_at).getTime()
      : o.served_at
        ? new Date(o.served_at).getTime()
        : nowMs;
    return Math.max(0.5, (endMs - startMs) / 60_000);
  });

  const avgPrepMin =
    prepDurationsMin.length > 0
      ? prepDurationsMin.reduce((s, m) => s + m, 0) / prepDurationsMin.length
      : 0;
  const slaBreachCount = prepDurationsMin.filter((m) => m > 15).length;
  const slaBreachPct =
    prepDurationsMin.length > 0
      ? Math.round((slaBreachCount / prepDurationsMin.length) * 100)
      : 0;

  // Per-station prep & SLA metrics (Enterprise)
  const stationMetrics = stations.map((st) => {
    const stOrderIds = new Set(
      orderItems.filter((oi) => oi.station_id === st.id).map((oi) => oi.order_id)
    );
    const stOrders = kitchenOrders.filter((o) => stOrderIds.has(o.id));
    const durations = stOrders.map((o) => {
      const startMs = new Date(o.sent_to_kitchen_at!).getTime();
      const endMs = o.ready_at
        ? new Date(o.ready_at).getTime()
        : o.served_at
          ? new Date(o.served_at).getTime()
          : nowMs;
      return Math.max(0.5, (endMs - startMs) / 60_000);
    });
    const avg =
      durations.length > 0
        ? durations.reduce((a, b) => a + b, 0) / durations.length
        : 0;
    const breaches = durations.filter((m) => m > 15).length;
    return {
      stationName: st.name,
      ticketCount: stOrders.length,
      avgMin: avg,
      breachPct: durations.length > 0 ? Math.round((breaches / durations.length) * 100) : 0,
    };
  });

  // Payment Method Breakdown (Online vs Cash)
  const cashOrders = orders.filter((o) =>
    (o.payment_method ?? "").toLowerCase().includes("cash")
  );
  const onlineOrders = orders.filter(
    (o) => o.payment_method && !o.payment_method.toLowerCase().includes("cash")
  );
  const cashRevenue = cashOrders.reduce((s, o) => s + o.total_amount, 0);
  const onlineRevenue = onlineOrders.reduce((s, o) => s + o.total_amount, 0);

  // Hourly Activity (last 8 hours bucketed)
  const currentHour = new Date(nowMs).getHours();
  const hourlyBuckets = Array.from({ length: 8 }, (_, idx) => {
    const hr = (currentHour - 7 + idx + 24) % 24;
    const count = orders.filter((o) => new Date(o.created_at).getHours() === hr).length;
    return {
      label: `${String(hr).padStart(2, "0")}:00`,
      count,
    };
  });
  const maxHourly = Math.max(1, ...hourlyBuckets.map((b) => b.count));

  const handleExportCsv = () => {
    const header = "Order ID,Status,Subtotal,Tax,Tip,Total,Payment Method,Created At,Sent To Kitchen,Ready At\n";
    const rows = orders
      .map((o) =>
        [
          o.id,
          o.status,
          o.subtotal,
          o.tax_amount,
          o.tip_amount,
          o.total_amount,
          o.payment_method ?? "Unpaid",
          o.created_at,
          o.sent_to_kitchen_at ?? "",
          o.ready_at ?? "",
        ].join(",")
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${restaurant.slug}-analytics-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {upgradedPlan && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-status-live/30 bg-status-live/10 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 font-semibold text-status-live">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Welcome to{" "}
              <strong className="font-extrabold">
                TableOS {PLAN_DEFINITIONS[upgradedPlan].name}
              </strong>
              ! Your subscription is active and all plan features are unlocked.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setUpgradedPlan(null);
              if (typeof window !== "undefined") {
                window.history.replaceState({}, "", `/${slug}/admin`);
              }
            }}
            className="rounded-lg p-1 text-status-live/80 hover:bg-status-live/15 hover:text-status-live"
            aria-label="Dismiss upgrade notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
            Owner Overview
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
            {restaurant.name} Live Performance
          </h1>
          <p className="mt-1 text-xs text-ink-secondary">
            Real-time metrics across dining tables, kitchen stations, and guest feedback.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/${slug}/admin/menu`}
            className="rounded-xl border border-surface-border bg-surface-card px-3.5 py-2 text-xs font-semibold hover:border-brand-accent"
          >
            Edit Menu
          </Link>
          <Link
            href={`/${slug}/admin/floor`}
            className="rounded-xl bg-brand-accent px-3.5 py-2 text-xs font-bold text-white"
          >
            Floor &amp; QR Codes
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-surface-border bg-surface-card p-5 shadow-card-light">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span>Today&apos;s Revenue</span>
            <TrendingUp className="h-4 w-4 text-status-live" />
          </div>
          <p className="mt-2 tabular-mono text-2xl font-extrabold">
            {formatMoney(todaysRevenue, restaurant.currency)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            Includes tax ({(restaurant.tax_rate * 100).toFixed(1)}%) &amp; tips
          </p>
        </div>

        <div className="rounded-2xl border border-surface-border bg-surface-card p-5 shadow-card-light">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span>Total Orders</span>
            <Receipt className="h-4 w-4 text-brand-accent" />
          </div>
          <p className="mt-2 tabular-mono text-2xl font-extrabold">{totalOrders}</p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {orders.filter((o) => o.status !== "paid").length} currently open
          </p>
        </div>

        <div className="rounded-2xl border border-surface-border bg-surface-card p-5 shadow-card-light">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span>Average Ticket Value</span>
            <Flame className="h-4 w-4 text-brand-accent" />
          </div>
          <p className="mt-2 tabular-mono text-2xl font-extrabold">
            {formatMoney(avgTicket, restaurant.currency)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {orderItems.reduce((sum, i) => sum + i.quantity, 0)} items ordered
          </p>
        </div>

        <div className="rounded-2xl border border-surface-border bg-surface-card p-5 shadow-card-light">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span>Average Star Rating</span>
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
          </div>
          <p className="mt-2 tabular-mono text-2xl font-extrabold">
            {reviews.length > 0 ? avgRating.toFixed(1) : "—"}
            <span className="ml-1 text-sm font-normal text-ink-muted">/ 5.0</span>
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            Based on {reviews.length} guest review{reviews.length === 1 ? "" : "s"}
          </p>
        </div>
      </motion.section>

      {/* Floor & Kitchen Live Load Strip */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-card p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-accent-soft text-brand-accent">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Active Floor Tables</p>
              <p className="tabular-mono text-lg font-extrabold">
                {occupiedTables.length} / {tables.length}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-status-live/15 px-2.5 py-1 text-[11px] font-semibold text-status-live">
            Live
          </span>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-card p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-muted text-ink-primary">
              <ChefHat className="h-5 w-5 text-brand-accent" />
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Live Kitchen Load</p>
              <p className="tabular-mono text-lg font-extrabold">
                {activeKitchenItems.length} tickets
              </p>
            </div>
          </div>
          <span className="text-xs text-ink-secondary">{stations.length} stations</span>
        </div>

        <div
          className={`flex items-center justify-between rounded-2xl border bg-surface-card p-4 ${
            waiterAlerts.length > 0 ? "ops-alert-ring" : "border-surface-border"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                waiterAlerts.length > 0
                  ? "bg-status-alert/15 text-status-alert"
                  : "bg-surface-muted text-ink-muted"
              }`}
            >
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Waiter Alerts</p>
              <p className="tabular-mono text-lg font-extrabold">
                {waiterAlerts.length} active
              </p>
            </div>
          </div>
          {waiterAlerts.length > 0 && (
            <span className="text-xs font-semibold text-status-alert">
              {waiterAlerts.map((t) => `T${t.table_number}`).join(", ")}
            </span>
          )}
        </div>
      </section>

      {/* Kitchen Prep-Time, Payment Breakdown & Peak-Hour Analytics */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Payment Breakdown + Hourly Activity */}
        <div className="space-y-5 rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold">
                Kitchen Speed &amp; Peak-Hour Activity
              </h2>
              <p className="text-xs text-ink-secondary">
                Prep velocity, SLA compliance, and hourly order volume
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-lg bg-surface-muted px-2.5 py-1 tabular-mono font-bold">
                <Clock className="h-3.5 w-3.5 text-brand-accent" />
                {avgPrepMin > 0 ? `${avgPrepMin.toFixed(1)}m avg` : "—"}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 tabular-mono font-bold ${
                  slaBreachPct > 15
                    ? "bg-status-alert/15 text-status-alert"
                    : "bg-status-live/15 text-status-live"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {slaBreachPct}% &gt;15m SLA
              </span>
            </div>
          </div>

          {/* Online vs Cash Breakdown */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-canvas p-4">
              <div className="flex items-center gap-2.5">
                <CreditCard className="h-4 w-4 text-brand-accent" />
                <div>
                  <p className="text-[11px] font-semibold text-ink-secondary">
                    Online / Digital
                  </p>
                  <p className="tabular-mono text-base font-extrabold">
                    {formatMoney(onlineRevenue, restaurant.currency)}
                  </p>
                </div>
              </div>
              <span className="tabular-mono text-xs text-ink-muted">
                {onlineOrders.length} orders
              </span>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-canvas p-4">
              <div className="flex items-center gap-2.5">
                <Banknote className="h-4 w-4 text-status-live" />
                <div>
                  <p className="text-[11px] font-semibold text-ink-secondary">
                    Cash Payments
                  </p>
                  <p className="tabular-mono text-base font-extrabold">
                    {formatMoney(cashRevenue, restaurant.currency)}
                  </p>
                </div>
              </div>
              <span className="tabular-mono text-xs text-ink-muted">
                {cashOrders.length} orders
              </span>
            </div>
          </div>

          {/* Hourly Activity Bars */}
          <div>
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Hourly Order Volume (Last 8 Hours)
            </p>
            <div className="flex h-28 items-end gap-2">
              {hourlyBuckets.map((bucket) => {
                const heightPct = Math.max(
                  10,
                  Math.round((bucket.count / maxHourly) * 100)
                );
                return (
                  <div
                    key={bucket.label}
                    className="flex flex-1 flex-col items-center gap-1.5"
                  >
                    <span className="tabular-mono text-[10px] font-bold text-ink-secondary">
                      {bucket.count > 0 ? bucket.count : ""}
                    </span>
                    <div
                      className="w-full rounded-t-lg transition-all"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor:
                          bucket.count > 0 ? "var(--brand-accent)" : "var(--surface-muted)",
                      }}
                    />
                    <span className="tabular-mono text-[10px] text-ink-muted">
                      {bucket.label.slice(0, 2)}h
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Enterprise Per-Station SLA & CSV Export */}
        <div className="flex flex-col justify-between rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold">Per-Station SLA Report</h2>
              {canPriorityAnalytics ? (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-surface-border bg-surface-canvas px-3 py-1.5 text-xs font-bold hover:border-brand-accent"
                >
                  <Download className="h-3.5 w-3.5 text-brand-accent" />
                  Export CSV
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-accent-soft px-2.5 py-0.5 text-[10px] font-bold text-brand-accent">
                  <Lock className="h-3 w-3" />
                  Enterprise
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Station-by-station prep benchmarks and exportable order ledger
            </p>

            {canPriorityAnalytics ? (
              <div className="mt-5 space-y-2.5">
                {stationMetrics.map((sm) => (
                  <div
                    key={sm.stationName}
                    className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-canvas px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-bold">{sm.stationName}</p>
                      <p className="tabular-mono text-[11px] text-ink-muted">
                        {sm.ticketCount} ticket{sm.ticketCount === 1 ? "" : "s"}
                      </p>
                    </div>
                    <div className="text-right tabular-mono">
                      <p className="font-extrabold">
                        {sm.avgMin > 0 ? `${sm.avgMin.toFixed(1)} min` : "—"}
                      </p>
                      <p
                        className={`text-[11px] font-semibold ${
                          sm.breachPct > 15 ? "text-status-alert" : "text-status-live"
                        }`}
                      >
                        {sm.breachPct}% SLA breach
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-dashed border-brand-accent/40 bg-brand-accent-soft/30 p-5 text-center">
                <Lock className="mx-auto h-6 w-6 text-brand-accent" />
                <p className="mt-2 text-sm font-extrabold">
                  Unlock Per-Station SLA &amp; CSV Exports
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Upgrade to Enterprise for per-station prep-time bottlenecks, SLA breach
                  alerts, and 1-click CSV ledger downloads.
                </p>
                <Link
                  href={`/${slug}/admin/billing`}
                  className="mt-4 inline-block rounded-xl bg-brand-accent px-4 py-2 text-xs font-bold text-white shadow-glow-orange"
                >
                  Upgrade to Enterprise →
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Top-Selling Dishes + Recent Guest Reviews */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Top-Selling Dishes */}
        <div className="rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light">
          <h2 className="text-base font-extrabold">Top-Selling Dishes</h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Ranked by quantity ordered across all sessions
          </p>

          {topDishes.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-surface-border bg-surface-canvas p-7 text-center">
              <Flame className="mx-auto h-7 w-7 text-brand-accent/60" />
              <p className="mt-2 text-sm font-bold">No dish sales yet</p>
              <p className="mt-1 text-xs text-ink-secondary">
                Once guests place orders from their table QR codes, your top sellers will
                rank here automatically.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Link
                  href={`/${slug}/admin/menu`}
                  className="rounded-xl bg-brand-accent px-3.5 py-2 text-xs font-bold text-white"
                >
                  Open Menu Builder
                </Link>
                <a
                  href={`/${slug}/table/T1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl border border-surface-border bg-surface-card px-3.5 py-2 text-xs font-semibold hover:border-brand-accent"
                >
                  Test Guest Order ↗
                </a>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {topDishes.map((dish, idx) => (
                <div
                  key={dish.name}
                  className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-canvas px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-accent-soft tabular-mono text-xs font-extrabold text-brand-accent">
                      #{idx + 1}
                    </span>
                    <div>
                      <p className="text-sm font-bold">{dish.name}</p>
                      <p className="text-[11px] text-ink-secondary">{dish.stationName}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="tabular-mono text-sm font-bold">
                      {formatMoney(dish.revenue, restaurant.currency)}
                    </p>
                    <p className="tabular-mono text-[11px] text-ink-muted">
                      {dish.count} sold
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Guest Reviews */}
        <div className="rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light">
          <h2 className="text-base font-extrabold">Recent Guest Reviews</h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Live ratings submitted from dining tables
          </p>

          {reviews.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-surface-border bg-surface-canvas p-7 text-center">
              <Star className="mx-auto h-7 w-7 text-amber-400/70" />
              <p className="mt-2 text-sm font-bold">No guest reviews yet</p>
              <p className="mt-1 text-xs text-ink-secondary">
                Print your table QR cards so diners can submit 1-tap 5-star reviews right
                after paying their bill.
              </p>
              <div className="mt-4 flex justify-center">
                <Link
                  href={`/${slug}/admin/floor`}
                  className="rounded-xl border border-surface-border bg-surface-card px-3.5 py-2 text-xs font-bold hover:border-brand-accent"
                >
                  Print Table QR Cards
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {reviews.slice(0, 5).map((rev) => {
                const table = tables.find((t) => t.id === rev.table_id);
                return (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-surface-border bg-surface-canvas p-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${
                              i < rev.rating
                                ? "fill-amber-400 text-amber-400"
                                : "text-ink-muted"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="tabular-mono text-[11px] text-ink-muted">
                        {table ? table.label : "Guest"}
                      </span>
                    </div>
                    {rev.comment && (
                      <p className="mt-2 text-xs leading-relaxed text-ink-primary">
                        &ldquo;{rev.comment}&rdquo;
                      </p>
                    )}
                    {rev.tags.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {rev.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-surface-card px-2 py-0.5 text-[10px] font-semibold text-ink-secondary"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
