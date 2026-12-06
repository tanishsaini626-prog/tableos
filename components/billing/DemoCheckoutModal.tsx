"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, CreditCard, Lock, ShieldCheck, X } from "lucide-react";
import type { CheckoutResponseBody } from "@/lib/billing";
import { PLAN_DEFINITIONS } from "@/lib/plans";

interface DemoCheckoutModalProps {
  session: CheckoutResponseBody | null;
  restaurantName: string;
  onClose: () => void;
  onComplete: (session: CheckoutResponseBody) => Promise<void> | void;
}

export function DemoCheckoutModal({
  session,
  restaurantName,
  onClose,
  onComplete,
}: DemoCheckoutModalProps) {
  const [processing, setProcessing] = useState(false);
  const [completed, setCompleted] = useState(false);

  if (!session) return null;

  const plan = PLAN_DEFINITIONS[session.planTier];
  const isRazorpay = session.provider === "razorpay";
  const formattedAmount =
    session.currency === "INR"
      ? `₹${session.amount.toLocaleString("en-IN")}`
      : `$${session.amount.toLocaleString("en-US")}`;

  const handleConfirm = async () => {
    setProcessing(true);
    try {
      await new Promise((r) => setTimeout(r, 650));
      setCompleted(true);
      await new Promise((r) => setTimeout(r, 450));
      await onComplete(session);
      setCompleted(false);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          className="w-full max-w-md overflow-hidden rounded-3xl border border-surface-border bg-surface-card shadow-2xl"
        >
          {/* Provider Header */}
          <div
            className="flex items-center justify-between px-6 py-5 text-white"
            style={{
              background: isRazorpay
                ? "linear-gradient(135deg, #0C2451 0%, #2B6CB0 100%)"
                : "linear-gradient(135deg, #1A1F36 0%, #635BFF 100%)",
            }}
          >
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
                <Lock className="h-3 w-3" />
                {isRazorpay ? "Razorpay Demo Checkout" : "Stripe Demo Checkout"}
              </span>
              <h3 className="mt-2 text-lg font-bold">{restaurantName}</h3>
              <p className="text-xs text-white/80">
                TableOS {plan.name} ·{" "}
                {session.billingCycle === "annual" ? "Annual (20% off)" : "Monthly"}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={processing}
              className="rounded-xl p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Body */}
          <div className="space-y-5 p-6">
            <div className="flex items-baseline justify-between rounded-2xl border border-surface-border bg-surface-canvas px-4 py-3.5">
              <span className="text-xs font-medium text-ink-secondary">Amount due today</span>
              <span className="tabular-mono text-2xl font-bold text-ink-primary">
                {formattedAmount}
              </span>
            </div>

            <div className="space-y-2 rounded-2xl border border-surface-border bg-surface-canvas p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">Payment Method</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
                  <CreditCard className="h-3.5 w-3.5 text-brand-accent" />
                  {isRazorpay ? "UPI / Test Card •••• 1111" : "Visa Test •••• 4242"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">Session ID</span>
                <span className="tabular-mono text-[11px] text-ink-muted">
                  {session.sessionId}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-status-live/10 p-3 text-xs text-ink-secondary">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-status-live" />
              <span>
                Demo billing mode is active because live provider keys are not set. Clicking
                below simulates a verified webhook and activates your plan immediately.
              </span>
            </div>

            <button
              type="button"
              disabled={processing}
              onClick={() => void handleConfirm()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-accent)" }}
            >
              {completed ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Payment Verified — Activating...
                </>
              ) : processing ? (
                "Authorizing Demo Payment..."
              ) : (
                `Pay ${formattedAmount} & Activate ${plan.name}`
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
