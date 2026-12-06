"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  Check,
  ChefHat,
  Flame,
  LayoutGrid,
  Minus,
  Play,
  QrCode,
  ShieldCheck,
  Sparkles,
  Split,
  Wifi,
} from "lucide-react";
import { getBillingPrice, type BillingCycle } from "@/lib/billing";
import { PLAN_DEFINITIONS, PLAN_ORDER, type PlanFeature } from "@/lib/plans";

const FEATURE_ROWS: Array<{
  label: string;
  key?: PlanFeature;
  values?: Record<"free" | "pro" | "enterprise", string>;
}> = [
  {
    label: "Floor Tables",
    values: { free: "Up to 6", pro: "Up to 25", enterprise: "Unlimited" },
  },
  {
    label: "Kitchen Display Stations",
    values: { free: "1 Station", pro: "Unlimited", enterprise: "Unlimited" },
  },
  { label: "QR Menu & Guest Ordering", key: "qrMenu" },
  { label: "Dark-Mode Staff Floor & KDS", key: "staffDashboard" },
  { label: "Engagement Hub (Wi-Fi, Rewards, Spice Quiz)", key: "engagementHub" },
  { label: "Split Billing & Instant Tipping", key: "splitBilling" },
  { label: "Custom Brand Accent & Logo", key: "customBranding" },
  { label: "Multi-Branch Architecture", key: "multiBranch" },
  { label: "Priority SLA Analytics & Receipt Emails", key: "priorityAnalytics" },
];

export default function LandingPage() {
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("annual");

  return (
    <div className="min-h-screen bg-surface-canvas text-ink-primary">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-surface-border bg-surface-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-glow-orange"
              style={{ backgroundColor: "var(--brand-accent)" }}
            >
              <Flame className="h-5 w-5" />
            </div>
            <span className="text-lg font-extrabold tracking-tight">TableOS</span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-ink-secondary md:flex">
            <a href="#features" className="hover:text-ink-primary">
              Platform
            </a>
            <a href="#pricing" className="hover:text-ink-primary">
              Pricing
            </a>
            <Link href="/demo/zaika" className="hover:text-ink-primary">
              Live Demo
            </Link>
            <Link href="/workbench" className="hover:text-ink-primary">
              Workbench
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/auth"
              className="rounded-xl border border-surface-border bg-surface-card px-4 py-2 text-xs font-semibold text-ink-primary transition hover:border-brand-accent"
            >
              Sign In
            </Link>
            <Link
              href="/auth?mode=signup"
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-glow-orange transition hover:opacity-95"
              style={{ backgroundColor: "var(--brand-accent)" }}
            >
              Start Free Trial
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-6 pb-16 pt-16 md:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 rounded-full border border-surface-border bg-surface-card px-4 py-1.5 text-xs font-semibold text-ink-secondary shadow-card-light"
          >
            <span className="h-2 w-2 rounded-full bg-status-live animate-pulse-live" />
            Multi-Tenant Restaurant OS · Built for Modern Dining Rooms
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="mt-6 text-4xl font-extrabold tracking-tight text-ink-primary sm:text-5xl md:text-6xl"
          >
            The All-in-One{" "}
            <span className="text-brand-accent">Smart Dining OS</span> for QR
            Menus, Floor &amp; Kitchen.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="mt-5 text-base leading-relaxed text-ink-secondary sm:text-lg"
          >
            Turn every table into a high-converting digital dining experience. Guests scan,
            order together, play table trivia, and split bills — while your staff and
            kitchen stations sync in real time on a high-contrast dark console.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <Link
              href="/auth?mode=signup"
              className="inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-bold text-white shadow-glow-orange transition hover:opacity-95"
              style={{ backgroundColor: "var(--brand-accent)" }}
            >
              Start Free Trial
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/demo/zaika"
              className="inline-flex items-center gap-2 rounded-2xl border border-surface-border bg-surface-card px-6 py-3.5 text-sm font-bold text-ink-primary shadow-card-light transition hover:border-brand-accent"
            >
              <Play className="h-4 w-4 text-brand-accent" />
              Launch Live Demo
            </Link>
            <Link
              href="/auth"
              className="inline-flex items-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold text-ink-secondary transition hover:text-ink-primary"
            >
              Sign In
            </Link>
          </motion.div>
        </div>

        {/* Dual-Theme Visual Preview */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mt-14 grid gap-6 lg:grid-cols-2"
        >
          {/* Guest Light Preview */}
          <div className="rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 rounded-full bg-surface-muted px-3 py-1 text-xs font-semibold text-ink-secondary">
                <QrCode className="h-3.5 w-3.5 text-brand-accent" />
                Guest Light Theme · Table 2
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-live">
                <span className="h-2 w-2 rounded-full bg-status-live" />
                Live Menu
              </span>
            </div>
            <div className="mt-5 space-y-3">
              <div className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-canvas p-4">
                <div>
                  <p className="font-bold">Paneer Makhani</p>
                  <p className="text-xs text-ink-secondary">
                    Curry Station · Medium Spice · Chef Deal
                  </p>
                </div>
                <span className="tabular-mono text-sm font-bold text-brand-accent">₹395</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-canvas p-4">
                <div>
                  <p className="font-bold">Garlic Naan (x2)</p>
                  <p className="text-xs text-ink-secondary">Tandoor Station · Sourdough</p>
                </div>
                <span className="tabular-mono text-sm font-bold text-brand-accent">₹190</span>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-lg bg-surface-muted px-2.5 py-1 text-ink-secondary">
                <Wifi className="h-3.5 w-3.5" /> 1-Tap Wi-Fi
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-surface-muted px-2.5 py-1 text-ink-secondary">
                <Split className="h-3.5 w-3.5" /> Split Bill
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-brand-accent-soft px-2.5 py-1 font-semibold text-brand-accent">
                <Sparkles className="h-3.5 w-3.5" /> Spice Quiz
              </span>
            </div>
          </div>

          {/* Ops Dark Preview */}
          <div className="theme-ops rounded-3xl border border-[#26262C] bg-[#0D0D0F] p-6 text-[#F5F5F7] shadow-card-dark">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#16161A] px-3 py-1 text-xs font-semibold text-[#A1A1AA]">
                <ChefHat className="h-3.5 w-3.5 text-[#F25C2A]" />
                Staff &amp; Kitchen Dark Theme
              </span>
              <span className="tabular-mono text-xs text-[#22C55E]">04:18 AVG PREP</span>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="ops-alert-ring rounded-2xl border bg-[#16161A] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold">T3 · Center</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EF4444]/15 px-2 py-0.5 text-[11px] font-semibold text-[#EF4444]">
                    <BellRing className="h-3 w-3" /> Waiter
                  </span>
                </div>
                <p className="mt-2 tabular-mono text-xs text-[#A1A1AA]">Called 01:42 ago</p>
              </div>
              <div className="rounded-2xl border border-[#26262C] bg-[#16161A] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold">Tandoor KDS</span>
                  <span className="ops-ready-badge rounded-full px-2 py-0.5 text-[11px] font-semibold">
                    READY
                  </span>
                </div>
                <p className="mt-2 tabular-mono text-xs text-[#A1A1AA]">
                  2x Garlic Naan · T2
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between rounded-2xl border border-[#26262C] bg-[#16161A] px-4 py-3 text-xs">
              <span className="text-[#A1A1AA]">Today&apos;s Live Floor Revenue</span>
              <span className="tabular-mono text-base font-bold text-[#22C55E]">₹48,920</span>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Feature Pillars */}
      <section id="features" className="border-t border-surface-border bg-surface-card py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
              Engineered for Speed
            </p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight">
              Every dining workflow, unified in one tenant-isolated workspace.
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: QrCode,
                title: "Instant QR Ordering",
                desc: "No app downloads. Guests browse deals, pick half/full portions & spice levels, and fire orders to the right station.",
              },
              {
                icon: ChefHat,
                title: "Station-Routed KDS",
                desc: "Route Tandoor, Curry, Wood Oven, Pasta, and Bar tickets independently with tabular SLA timers.",
              },
              {
                icon: LayoutGrid,
                title: "Live Floor & Waiter Alerts",
                desc: "Visual floor map with pulsing red waiter calls, table statuses, and instant bill settlement.",
              },
              {
                icon: ShieldCheck,
                title: "Strict Multi-Tenant RLS",
                desc: "Every restaurant runs in its own isolated slug with custom branding, currency, and plan gating.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-surface-border bg-surface-canvas p-5"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-accent-soft text-brand-accent">
                  <item.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-bold">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Pricing Section */}
      <section id="pricing" className="py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
                Transparent SaaS Pricing
              </p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight">
                Scale from 6 tables to multi-branch chains.
              </h2>
              <p className="mt-2 text-sm text-ink-secondary">
                14-day Pro trial included. Pay in INR via Razorpay or USD via Stripe.
              </p>
            </div>

            {/* Currency & Billing Cycle Controls */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Currency Toggle */}
              <div className="inline-flex rounded-xl border border-surface-border bg-surface-card p-1">
                <button
                  type="button"
                  onClick={() => setCurrency("INR")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    currency === "INR"
                      ? "bg-brand-accent text-white"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  INR ₹ · Razorpay
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency("USD")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    currency === "USD"
                      ? "bg-brand-accent text-white"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  USD $ · Stripe
                </button>
              </div>

              {/* Billing Cycle Toggle */}
              <div className="inline-flex rounded-xl border border-surface-border bg-surface-card p-1">
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    billingCycle === "monthly"
                      ? "bg-surface-muted text-ink-primary"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("annual")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    billingCycle === "annual"
                      ? "bg-surface-muted text-ink-primary"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  Annual
                  <span className="rounded-md bg-status-live/15 px-1.5 py-0.5 text-[10px] font-bold text-status-live">
                    -20%
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Pricing Cards */}
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {PLAN_ORDER.map((tier) => {
              const plan = PLAN_DEFINITIONS[tier];
              const price = getBillingPrice(tier, currency, billingCycle);
              const isPro = tier === "pro";

              return (
                <div
                  key={tier}
                  className={`relative flex flex-col justify-between rounded-3xl border bg-surface-card p-7 shadow-card-light ${
                    isPro ? "border-brand-accent ring-1 ring-brand-accent/30" : "border-surface-border"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-extrabold">{plan.name}</h3>
                      {plan.badge && (
                        <span className="rounded-full bg-brand-accent-soft px-3 py-1 text-[11px] font-bold text-brand-accent">
                          {plan.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-ink-secondary">{plan.tagline}</p>

                    <div className="mt-6 flex items-baseline gap-1.5">
                      <span className="tabular-mono text-4xl font-extrabold">
                        {price.monthlyEquivalent === 0
                          ? "Free"
                          : `${price.currencySymbol}${price.monthlyEquivalent.toLocaleString(
                              currency === "INR" ? "en-IN" : "en-US"
                            )}`}
                      </span>
                      {price.monthlyEquivalent > 0 && (
                        <span className="text-xs text-ink-secondary">/ month</span>
                      )}
                    </div>
                    {price.monthlyEquivalent > 0 && billingCycle === "annual" && (
                      <p className="mt-1 tabular-mono text-[11px] text-status-live">
                        Billed {price.currencySymbol}
                        {price.billedAmount.toLocaleString(
                          currency === "INR" ? "en-IN" : "en-US"
                        )}{" "}
                        yearly (save 20%)
                      </p>
                    )}

                    <ul className="mt-6 space-y-2.5 text-xs text-ink-secondary">
                      {plan.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-status-live" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={`/auth?mode=signup&plan=${tier}&currency=${currency}&cycle=${billingCycle}`}
                    className={`mt-8 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold transition ${
                      isPro
                        ? "bg-brand-accent text-white shadow-glow-orange hover:opacity-95"
                        : "border border-surface-border bg-surface-canvas text-ink-primary hover:border-brand-accent"
                    }`}
                  >
                    {tier === "free" ? "Start Free" : `Choose ${plan.name}`}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>

          {/* Feature Comparison Table */}
          <div className="mt-12 overflow-hidden rounded-3xl border border-surface-border bg-surface-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-canvas">
                    <th className="px-6 py-4 font-bold text-ink-primary">Feature Comparison</th>
                    {PLAN_ORDER.map((tier) => (
                      <th key={tier} className="px-6 py-4 text-center font-bold text-ink-primary">
                        {PLAN_DEFINITIONS[tier].name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {FEATURE_ROWS.map((row) => (
                    <tr key={row.label} className="hover:bg-surface-canvas/60">
                      <td className="px-6 py-3.5 font-medium text-ink-primary">{row.label}</td>
                      {PLAN_ORDER.map((tier) => {
                        if (row.values) {
                          return (
                            <td
                              key={tier}
                              className="tabular-mono px-6 py-3.5 text-center font-semibold text-ink-secondary"
                            >
                              {row.values[tier]}
                            </td>
                          );
                        }
                        const enabled = row.key ? PLAN_DEFINITIONS[tier].features[row.key] : false;
                        return (
                          <td key={tier} className="px-6 py-3.5 text-center">
                            {enabled ? (
                              <Check className="mx-auto h-4 w-4 text-status-live" />
                            ) : (
                              <Minus className="mx-auto h-4 w-4 text-ink-muted" />
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-surface-border bg-surface-card py-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-ink-secondary">
          <div className="flex items-center gap-2 font-semibold text-ink-primary">
            <Flame className="h-4 w-4 text-brand-accent" />
            TableOS · Multi-Tenant Restaurant OS
          </div>
          <div className="flex items-center gap-5">
            <Link href="/demo/zaika" className="hover:text-ink-primary">
              Zaika Demo
            </Link>
            <Link href="/demo/bella-napoli" className="hover:text-ink-primary">
              Bella Napoli Demo
            </Link>
            <Link href="/onboarding" className="hover:text-ink-primary">
              Onboarding Wizard
            </Link>
            <Link href="/auth" className="hover:text-ink-primary">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
