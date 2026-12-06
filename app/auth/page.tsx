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
  Mail,
  Shield,
  Sparkles,
  User,
  UtensilsCrossed,
} from "lucide-react";
import { getRoleHomePath, useAuth } from "@/lib/auth";
import type { MemberRole } from "@/lib/types";

const ROLES: Array<{ value: MemberRole; label: string; desc: string }> = [
  { value: "owner", label: "Owner", desc: "Full billing, menu & floor control" },
  { value: "staff", label: "Staff", desc: "Floor tables, waiter calls & POS" },
  { value: "kitchen", label: "Kitchen", desc: "Station KDS & ticket prep" },
];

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
  const [role, setRole] = useState<MemberRole>("owner");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (tab === "signup") {
        await signUp({ name, email, password, role });
        router.push(nextUrl || "/onboarding");
      } else {
        const loggedIn = await signIn({ email, password });
        const roleHome = getRoleHomePath(loggedIn.role, loggedIn.restaurantSlug);
        // Only honor ?next if it doesn't cross into a disallowed role area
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
              Start Free Trial
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            {tab === "signup" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                  Full Name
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
                  placeholder="owner@restaurant.com"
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

            {/* Role Selector (Signup only; Sign-In routes authoritatively by account role) */}
            {tab === "signup" ? (
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                  <Shield className="h-3.5 w-3.5 text-brand-accent" />
                  Workspace Role
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ROLES.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => setRole(r.value)}
                      className={`rounded-xl border px-2.5 py-2 text-left transition ${
                        role === r.value
                          ? "border-brand-accent bg-brand-accent-soft"
                          : "border-surface-border bg-surface-canvas hover:border-ink-muted"
                      }`}
                    >
                      <p className="text-xs font-bold text-ink-primary">{r.label}</p>
                      <p className="mt-0.5 line-clamp-1 text-[10px] text-ink-secondary">
                        {r.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="rounded-xl bg-surface-canvas px-3 py-2 text-[11px] text-ink-secondary">
                Owners, Staff, and Kitchen members are automatically routed to their
                assigned console upon sign-in.
              </p>
            )}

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
                  ? "Create Account & Launch Wizard"
                  : "Sign In to Console"}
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
