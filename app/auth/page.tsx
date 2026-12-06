"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ChefHat,
  Flame,
  KeyRound,
  LayoutGrid,
  Mail,
  Shield,
  Sparkles,
  User,
  UtensilsCrossed,
} from "lucide-react";
import { getRoleHomePath, useAuth } from "@/lib/auth";

function AuthFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn, signUp, loginAsDemoOwner, mode: authMode } = useAuth();

  const initialMode = searchParams.get("mode") === "signup" ? "signup" : "signin";
  const nextUrl = searchParams.get("next");

  const [tab, setTab] = useState<"signin" | "signup">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (tab === "signup") {
        // Public Sign Up always creates a Restaurant Owner account
        await signUp({ name, email, password, role: "owner" });
        router.push(nextUrl || "/onboarding");
      } else {
        const loggedIn = await signIn({ email, password });
        const roleHome = getRoleHomePath(loggedIn.role, loggedIn.restaurantSlug);
        const nextAllowed =
          nextUrl &&
          !(loggedIn.role !== "owner" && nextUrl.includes("/admin")) &&
          !(loggedIn.role === "kitchen" && nextUrl.includes("/staff")) &&
          !(loggedIn.role === "staff" && nextUrl.includes("/kitchen"));
        router.push(nextAllowed ? nextUrl : roleHome);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoOwner = async (slug: "zaika" | "bella-napoli") => {
    setError(null);
    setSubmitting(true);
    try {
      await loginAsDemoOwner(slug);
      router.push(nextUrl || `/${slug}/admin`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-surface-canvas px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        {/* Brand */}
        <Link href="/" className="mb-8 flex items-center justify-center gap-2.5">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-glow-orange"
            style={{ backgroundColor: "var(--brand-accent)" }}
          >
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <p className="text-lg font-extrabold tracking-tight">TableOS</p>
            <p className="text-[11px] text-ink-secondary">
              {authMode === "supabase" ? "Supabase Auth" : "Local Demo Auth Active"}
            </p>
          </div>
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-surface-border bg-surface-card p-7 shadow-card-light"
        >
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 rounded-2xl border border-surface-border bg-surface-canvas p-1">
            <button
              type="button"
              onClick={() => {
                setTab("signin");
                setError(null);
              }}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                tab === "signin"
                  ? "bg-surface-card text-ink-primary shadow-sm"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("signup");
                setError(null);
              }}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                tab === "signup"
                  ? "bg-surface-card text-ink-primary shadow-sm"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              Owner Sign Up
            </button>
          </div>

          {/* Role-Aware Explanation Box */}
          {tab === "signin" ? (
            <div className="mt-5 rounded-2xl border border-surface-border bg-surface-canvas p-3.5 text-xs">
              <p className="font-bold text-ink-primary">
                One Sign In for Owners, Staff &amp; Kitchen
              </p>
              <p className="mt-1 text-[11px] text-ink-secondary">
                Sign in with your email &amp; password — TableOS automatically routes you
                to your assigned workspace:
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 rounded-lg bg-brand-accent-soft px-2 py-1 text-brand-accent">
                  <Shield className="h-3 w-3" />
                  Owner → /admin
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-blue-500/15 px-2 py-1 text-blue-600">
                  <LayoutGrid className="h-3 w-3" />
                  Staff → /staff
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-amber-600">
                  <ChefHat className="h-3 w-3" />
                  Kitchen → /kitchen
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-brand-accent/30 bg-brand-accent-soft/50 p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-ink-primary">
                <Shield className="h-3.5 w-3.5 text-brand-accent" />
                Create a New Restaurant Owner Account
              </p>
              <p className="mt-1 text-[11px] text-ink-secondary">
                Launch your restaurant workspace in 3 steps. Staff &amp; Kitchen email
                logins are created inside your Owner Console under{" "}
                <strong className="text-ink-primary">Team &amp; PINs</strong>.
              </p>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            {tab === "signup" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                  Owner Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-ink-muted" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Chef Vikram"
                    className="w-full rounded-xl border border-surface-border bg-surface-canvas py-2.5 pl-10 pr-4 text-sm outline-none focus:border-brand-accent"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                Work Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-ink-muted" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@restaurant.com"
                  className="w-full rounded-xl border border-surface-border bg-surface-canvas py-2.5 pl-10 pr-4 text-sm outline-none focus:border-brand-accent"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                Password
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-ink-muted" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-surface-border bg-surface-canvas py-2.5 pl-10 pr-4 text-sm outline-none focus:border-brand-accent"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-status-alert/30 bg-status-alert/10 px-3.5 py-2.5 text-xs font-medium text-status-alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-accent)" }}
            >
              {submitting
                ? "Please wait..."
                : tab === "signup"
                  ? "Create Owner Account & Launch Wizard"
                  : "Sign In to My Workspace"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* 1-Click Demo Logins */}
          <div className="mt-6 border-t border-surface-border pt-5">
            <p className="mb-3 flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <Sparkles className="h-3.5 w-3.5 text-brand-accent" />
              1-Click Demo Login
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDemoOwner("zaika")}
                className="flex items-center justify-center gap-2 rounded-xl border border-surface-border bg-surface-canvas px-3 py-2.5 text-xs font-bold text-ink-primary transition hover:border-brand-accent"
              >
                <UtensilsCrossed className="h-3.5 w-3.5 text-brand-accent" />
                Demo Owner (Zaika)
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDemoOwner("bella-napoli")}
                className="flex items-center justify-center gap-2 rounded-xl border border-surface-border bg-surface-canvas px-3 py-2.5 text-xs font-bold text-ink-primary transition hover:border-brand-accent"
              >
                <ChefHat className="h-3.5 w-3.5 text-brand-accent" />
                Demo Owner (Bella Napoli)
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
          Loading authentication...
        </div>
      }
    >
      <AuthFormContent />
    </Suspense>
  );
}
