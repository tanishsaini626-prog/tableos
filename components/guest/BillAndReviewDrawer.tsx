"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Banknote,
  Check,
  CheckCircle2,
  CreditCard,
  Mail,
  Minus,
  Plus,
  Receipt,
  RotateCcw,
  Smartphone,
  Star,
  X,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/auth/client-token";
import { formatMoney } from "@/lib/store";
import type { FloorTable, MenuItem, Order, OrderItem, Restaurant } from "@/lib/types";

const TIP_PRESETS = [0, 5, 10, 15] as const;

const PAYMENT_METHODS = [
  { id: "UPI / Bank Transfer", label: "UPI / Bank Transfer", icon: Smartphone, gateway: "razorpay" as const },
  { id: "Card", label: "Credit / Debit Card", icon: CreditCard, gateway: "auto" as const },
  { id: "Apple Pay", label: "Apple Pay", icon: Smartphone, gateway: "stripe" as const },
  { id: "Google Pay", label: "Google Pay", icon: Smartphone, gateway: "stripe" as const },
  { id: "Cash", label: "Cash at Table", icon: Banknote, gateway: "cash" as const },
] as const;

const REVIEW_TAGS = [
  "Great Food",
  "Fast Service",
  "Cozy Vibe",
  "Value for Money",
] as const;

interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  theme?: { color?: string };
  handler: (response: RazorpayHandlerResponse) => void;
  modal?: { ondismiss?: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

interface BillAndReviewDrawerProps {
  open: boolean;
  restaurant: Restaurant;
  table: FloorTable;
  order: Order | null;
  orderItems: OrderItem[];
  menuItems: MenuItem[];
  onClose: () => void;
  onPayOrder: (payload: {
    orderId: string;
    tipAmount: number;
    totalAmount: number;
    paymentMethod: string;
    paidOnServer: boolean;
  }) => Promise<void>;
  onRequestCashPayment: (payload: {
    orderId: string;
    tipAmount: number;
    totalAmount: number;
  }) => Promise<void>;
  onSubmitReview: (payload: {
    orderId: string;
    rating: number;
    tags: string[];
    comment: string;
  }) => Promise<void>;
}

export function BillAndReviewDrawer({
  open,
  restaurant,
  table,
  order,
  orderItems,
  menuItems,
  onClose,
  onPayOrder,
  onRequestCashPayment,
  onSubmitReview,
}: BillAndReviewDrawerProps) {
  const [splitMode, setSplitMode] = useState<"full" | "even" | "guest">("full");
  const [splitCount, setSplitCount] = useState(2);
  const [tipPercent, setTipPercent] = useState<number>(10);
  const [paymentMethod, setPaymentMethod] = useState<string>("UPI / Bank Transfer");
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [cashRequested, setCashRequested] = useState(false);
  const [paymentAvailability, setPaymentAvailability] = useState<{
    checked: boolean;
    onlinePaymentsEnabled: boolean;
    razorpayEnabled: boolean;
    stripeEnabled: boolean;
  }>({
    checked: false,
    onlinePaymentsEnabled: true,
    razorpayEnabled: true,
    stripeEnabled: true,
  });

  // Post-payment Receipt & Review state (snapshots items so refresh() clearing activeOrder never blanks the receipt)
  const [paidSummary, setPaidSummary] = useState<{
    orderId: string;
    subtotal: number;
    taxAmount: number;
    tipAmount: number;
    totalAmount: number;
    paymentMethod: string;
    paidAt: string;
    items: Array<{
      id: string;
      name: string;
      guestName: string;
      quantity: number;
      lineTotal: number;
    }>;
  } | null>(null);

  const [receiptEmail, setReceiptEmail] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  const [rating, setRating] = useState<number>(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Precheck whether this restaurant has connected online payments (BYOK Razorpay / Stripe)
  useEffect(() => {
    if (!open || !restaurant.id) return;
    let active = true;

    void fetch(
      `/api/orders/checkout?restaurantId=${encodeURIComponent(restaurant.id)}`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          online_payments_enabled?: boolean;
          onlinePaymentsEnabled?: boolean;
          razorpayEnabled?: boolean;
          stripeEnabled?: boolean;
        };
      })
      .then((data) => {
        if (!active || !data) return;
        const onlineEnabled = Boolean(
          data.online_payments_enabled ?? data.onlinePaymentsEnabled
        );
        const razorpayEnabled = Boolean(data.razorpayEnabled);
        const stripeEnabled = Boolean(data.stripeEnabled);

        setPaymentAvailability({
          checked: true,
          onlinePaymentsEnabled: onlineEnabled,
          razorpayEnabled,
          stripeEnabled,
        });

        if (!onlineEnabled) {
          setPaymentMethod("Cash");
          setPaymentError(null);
        } else {
          setPaymentMethod((prev) => {
            if (prev === "Cash") {
              return razorpayEnabled
                ? "UPI / Bank Transfer"
                : stripeEnabled
                  ? "Card"
                  : "Cash";
            }
            return prev;
          });
        }
      })
      .catch(() => {
        // Keep current state on transient network error
      });

    return () => {
      active = false;
    };
  }, [open, restaurant.id]);

  if (!open) return null;

  const subtotal = order?.subtotal ?? 0;
  const taxAmount = order?.tax_amount ?? Number((subtotal * restaurant.tax_rate).toFixed(2));
  const tipAmount = Number(((subtotal * tipPercent) / 100).toFixed(2));
  const grandTotal = Number((subtotal + taxAmount + tipAmount).toFixed(2));
  const perPersonEven = Number((grandTotal / Math.max(1, splitCount)).toFixed(2));
  const isCashPending = cashRequested || order?.payment_method === "Cash (Pending)";

  // Per-guest itemized breakdown
  const guestBreakdown = orderItems.reduce<Record<string, number>>((acc, item) => {
    const key = item.guest_name || "Guest";
    acc[key] = (acc[key] ?? 0) + item.unit_price * item.quantity;
    return acc;
  }, {});

  const resolveProvider = (): "razorpay" | "stripe" | "cash" => {
    const meta = PAYMENT_METHODS.find((m) => m.id === paymentMethod);
    if (!meta || meta.gateway === "cash") return "cash";
    if (meta.gateway === "razorpay") return "razorpay";
    if (meta.gateway === "stripe") return "stripe";
    return restaurant.currency === "₹" ? "razorpay" : "stripe";
  };

  const finalizePaidState = async (
    orderId: string,
    methodLabel: string,
    paidOnServer: boolean,
    serverOrder?: Partial<Order> | null
  ) => {
    const finalSubtotal = Number(serverOrder?.subtotal ?? subtotal);
    const finalTax = Number(serverOrder?.tax_amount ?? taxAmount);
    const finalTip = Number(serverOrder?.tip_amount ?? tipAmount);
    const finalTotal = Number(serverOrder?.total_amount ?? grandTotal);

    const receiptItems = orderItems.map((oi) => {
      const dish = menuItems.find((m) => m.id === oi.menu_item_id);
      return {
        id: oi.id,
        name: dish?.name ?? "Item",
        guestName: oi.guest_name,
        quantity: oi.quantity,
        lineTotal: oi.unit_price * oi.quantity,
      };
    });

    await onPayOrder({
      orderId,
      tipAmount: finalTip,
      totalAmount: finalTotal,
      paymentMethod: methodLabel,
      paidOnServer,
    });

    setPaidSummary({
      orderId,
      subtotal: finalSubtotal,
      taxAmount: finalTax,
      tipAmount: finalTip,
      totalAmount: finalTotal,
      paymentMethod: methodLabel,
      paidAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      items: receiptItems,
    });
  };

  const handleConfirmPayment = async () => {
    if (!order) return;
    setPaying(true);
    setPaymentError(null);

    const provider = resolveProvider();
    const splitShareLabel =
      splitMode === "even"
        ? `Split Evenly (${splitCount} guests)`
        : splitMode === "guest"
          ? "Split by Guest"
          : "Full Bill";

    try {
      // Cash Flow: notify waiter on Staff Floor to collect cash & tap "Confirm Cash Paid"
      if (provider === "cash") {
        await onRequestCashPayment({
          orderId: order.id,
          tipAmount,
          totalAmount: grandTotal,
        });
        setCashRequested(true);
        return;
      }

      // Digital Payment Flow: POST /api/orders/checkout
      const checkoutRes = await fetch("/api/orders/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          orderId: order.id,
          amount: grandTotal,
          tipAmount,
          currency: restaurant.currency,
          provider,
          splitShareLabel,
          returnUrl: typeof window !== "undefined" ? window.location.href : undefined,
        }),
      });

      const checkoutData = (await checkoutRes.json()) as {
        mode?: "razorpay" | "stripe" | "demo" | "cash";
        orderId?: string;
        keyId?: string;
        amount?: number;
        currency?: string;
        checkoutUrl?: string;
        code?: string;
        error?: string;
      };

      if (!checkoutRes.ok) {
        if (checkoutData.code === "RESTAURANT_PAYMENTS_NOT_CONFIGURED") {
          setPaymentAvailability((prev) => ({
            ...prev,
            checked: true,
            onlinePaymentsEnabled: false,
            razorpayEnabled: false,
          }));
          setPaymentMethod("Cash");
        }
        throw new Error(checkoutData.error ?? "Unable to initialize payment.");
      }

      // 1. Live Razorpay Checkout Modal
      if (checkoutData.mode === "razorpay" && checkoutData.keyId && checkoutData.orderId) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          throw new Error("Could not load Razorpay Checkout script. Please retry.");
        }

        await new Promise<void>((resolve, reject) => {
          const rzp = new window.Razorpay!({
            key: checkoutData.keyId!,
            amount: checkoutData.amount ?? Math.round(grandTotal * 100),
            currency: checkoutData.currency ?? "INR",
            name: restaurant.name,
            description: `${table.label} · ${splitShareLabel}`,
            order_id: checkoutData.orderId!,
            theme: { color: restaurant.brand_color },
            handler: (response) => {
              void fetch("/api/orders/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  restaurantId: restaurant.id,
                  orderId: order.id,
                  tableId: table.id,
                  provider: "razorpay",
                  tipAmount,
                  totalAmount: grandTotal,
                  paymentMethod,
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                }),
              })
                .then(async (verifyRes) => {
                  const verifyJson = (await verifyRes.json()) as {
                    verified?: boolean;
                    paid?: boolean;
                    persisted?: boolean;
                    order?: Partial<Order> | null;
                    error?: string;
                  };
                  if (!verifyRes.ok || !verifyJson.verified) {
                    throw new Error(verifyJson.error ?? "Signature verification failed.");
                  }
                  const paidOnServer = Boolean(verifyJson.paid || verifyJson.persisted);
                  await finalizePaidState(
                    order.id,
                    paymentMethod,
                    paidOnServer,
                    verifyJson.order
                  );
                  resolve();
                })
                .catch(reject);
            },
            modal: {
              ondismiss: () => reject(new Error("Payment was canceled. You can retry anytime.")),
            },
          });
          rzp.open();
        });
        return;
      }

      // 2. Live Stripe Checkout Redirect
      if (checkoutData.mode === "stripe" && checkoutData.checkoutUrl) {
        window.location.href = checkoutData.checkoutUrl;
        return;
      }

      // 3. Demo Fallback: instant verification round-trip
      const verifyRes = await fetch("/api/orders/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          orderId: order.id,
          tableId: table.id,
          provider: "demo",
          tipAmount,
          totalAmount: grandTotal,
          paymentMethod,
        }),
      });
      const verifyData = (await verifyRes.json()) as {
        verified?: boolean;
        paid?: boolean;
        persisted?: boolean;
        order?: Partial<Order> | null;
        error?: string;
      };
      if (!verifyRes.ok || !verifyData.verified) {
        throw new Error(verifyData.error ?? "Payment verification failed.");
      }

      const paidOnServer = Boolean(verifyData.paid || verifyData.persisted);
      await finalizePaidState(order.id, paymentMethod, paidOnServer, verifyData.order);
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : "Payment failed. Please retry.");
    } finally {
      setPaying(false);
    }
  };

  const handleSendReceiptEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!paidSummary) return;

    const trimmed = receiptEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError("Please enter a valid email address.");
      return;
    }

    setSendingEmail(true);
    setEmailError(null);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/receipts/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          email: trimmed,
          restaurantId: restaurant.id,
          orderId: paidSummary.orderId,
          receiptSnapshot: {
            restaurantName: restaurant.name,
            logoUrl: restaurant.logo_url,
            brandColor: restaurant.brand_color,
            currency: restaurant.currency,
            tableLabel: table.label,
            items: paidSummary.items.map((item) => ({
              name: item.name,
              guestName: item.guestName,
              quantity: item.quantity,
              lineTotal: item.lineTotal,
            })),
            subtotal: paidSummary.subtotal,
            taxAmount: paidSummary.taxAmount,
            tipAmount: paidSummary.tipAmount,
            totalAmount: paidSummary.totalAmount,
            paymentMethod: paidSummary.paymentMethod,
            paidAt: paidSummary.paidAt,
          },
        }),
      });
      const data = (await res.json()) as { sent?: boolean; error?: string };
      if (!res.ok || !data.sent) {
        throw new Error(data.error ?? "Could not send email receipt.");
      }
      setEmailSent(true);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : "Failed to send receipt.");
    } finally {
      setSendingEmail(false);
    }
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSaveReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!paidSummary) return;
    setSubmittingReview(true);
    try {
      await onSubmitReview({
        orderId: paidSummary.orderId,
        rating,
        tags: selectedTags,
        comment: comment.trim(),
      });
      setReviewSubmitted(true);
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4">
        <div className="fixed inset-0" onClick={onClose} />

        <motion.div
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 60 }}
          transition={{ type: "spring", damping: 28, stiffness: 320 }}
          className="relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-surface-border bg-surface-card pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-0"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-surface-border px-6 py-4">
            <div className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-brand-accent" />
              <h2 className="text-base font-extrabold">
                {paidSummary ? "Digital Receipt & Review" : `Bill · ${table.label}`}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-ink-muted hover:bg-surface-muted"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-6">
            {paidSummary ? (
              <>
                {/* Thermal-Style Digital Receipt */}
                <div className="rounded-2xl border border-dashed border-surface-border bg-surface-canvas p-5 font-mono text-xs text-ink-primary">
                  <div className="border-b border-dashed border-surface-border pb-3 text-center">
                    <p className="text-sm font-extrabold uppercase tracking-wider">
                      {restaurant.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-secondary">
                      {table.label} · Paid at {paidSummary.paidAt}
                    </p>
                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-status-live/15 px-2.5 py-0.5 font-sans text-[10px] font-bold text-status-live">
                      <CheckCircle2 className="h-3 w-3" />
                      PAID ({paidSummary.paymentMethod})
                    </span>
                  </div>

                  <div className="space-y-1.5 border-b border-dashed border-surface-border py-3">
                    {paidSummary.items.map((item) => (
                      <div key={item.id} className="flex justify-between">
                        <span className="truncate pr-2">
                          {item.quantity}× {item.name} ({item.guestName})
                        </span>
                        <span className="tabular-mono">
                          {formatMoney(item.lineTotal, restaurant.currency)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1 pt-3">
                    <div className="flex justify-between text-ink-secondary">
                      <span>Subtotal</span>
                      <span>{formatMoney(paidSummary.subtotal, restaurant.currency)}</span>
                    </div>
                    <div className="flex justify-between text-ink-secondary">
                      <span>Tax</span>
                      <span>{formatMoney(paidSummary.taxAmount, restaurant.currency)}</span>
                    </div>
                    <div className="flex justify-between text-ink-secondary">
                      <span>Tip</span>
                      <span>{formatMoney(paidSummary.tipAmount, restaurant.currency)}</span>
                    </div>
                    <div className="flex justify-between pt-1.5 text-sm font-extrabold">
                      <span>TOTAL PAID</span>
                      <span>{formatMoney(paidSummary.totalAmount, restaurant.currency)}</span>
                    </div>
                  </div>
                </div>

                {/* Email Receipt Form -> POST /api/receipts/send */}
                <div className="space-y-1.5">
                  <form onSubmit={(e) => void handleSendReceiptEmail(e)} className="flex gap-2">
                    <div className="relative flex-1">
                      <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                      <input
                        type="email"
                        required
                        value={receiptEmail}
                        onChange={(e) => {
                          setReceiptEmail(e.target.value);
                          setEmailSent(false);
                          setEmailError(null);
                        }}
                        placeholder="Email receipt to you@domain.com"
                        className="w-full rounded-xl border border-surface-border bg-surface-canvas py-2 pl-9 pr-3 text-xs outline-none focus:border-brand-accent"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={sendingEmail}
                      className="rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2 text-xs font-bold hover:border-brand-accent disabled:opacity-50"
                    >
                      {sendingEmail
                        ? "Sending..."
                        : emailSent
                          ? "Receipt sent ✓"
                          : "Email"}
                    </button>
                  </form>
                  {emailError && (
                    <p className="text-[11px] font-medium text-status-alert">{emailError}</p>
                  )}
                </div>

                {/* 1-Tap 5-Star Review Card */}
                <div className="rounded-2xl border border-surface-border bg-surface-canvas p-5">
                  {reviewSubmitted ? (
                    <div className="py-4 text-center">
                      <CheckCircle2 className="mx-auto h-9 w-9 text-status-live" />
                      <p className="mt-2 text-sm font-extrabold">
                        Thank you for your feedback!
                      </p>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        Your review is now live on {restaurant.name}&apos;s dashboard.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleSaveReview(e)} className="space-y-4">
                      <div className="text-center">
                        <p className="text-sm font-extrabold">How was your meal?</p>
                        <div className="mt-2.5 flex justify-center gap-2">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setRating(star)}
                              className="p-1 transition hover:scale-110"
                            >
                              <Star
                                className={`h-7 w-7 ${
                                  star <= rating
                                    ? "fill-amber-400 text-amber-400"
                                    : "text-ink-muted"
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap justify-center gap-1.5">
                        {REVIEW_TAGS.map((tag) => {
                          const active = selectedTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => toggleTag(tag)}
                              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                                active
                                  ? "border-brand-accent bg-brand-accent-soft text-brand-accent"
                                  : "border-surface-border bg-surface-card text-ink-secondary"
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>

                      <textarea
                        rows={2}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Optional note for the chef or team..."
                        className="w-full rounded-xl border border-surface-border bg-surface-card px-3 py-2 text-xs outline-none focus:border-brand-accent"
                      />

                      <button
                        type="submit"
                        disabled={submittingReview}
                        className="w-full rounded-2xl py-3 text-xs font-bold text-white shadow-glow-orange"
                        style={{ backgroundColor: "var(--brand-accent)" }}
                      >
                        {submittingReview ? "Submitting..." : "Submit 1-Tap Review"}
                      </button>
                    </form>
                  )}
                </div>
              </>
            ) : !order ? (
              <p className="py-10 text-center text-xs text-ink-secondary">
                No active bill yet. Place an order from the menu first!
              </p>
            ) : (
              <>
                {isCashPending && (
                  <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs">
                    <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    <div>
                      <p className="font-extrabold text-ink-primary">
                        Cash Payment Requested
                      </p>
                      <p className="mt-0.5 text-ink-secondary">
                        A waiter has been notified to collect{" "}
                        <span className="tabular-mono font-bold">
                          {formatMoney(grandTotal, restaurant.currency)}
                        </span>{" "}
                        at {table.label}. You can also switch to a digital payment below.
                      </p>
                    </div>
                  </div>
                )}

                {/* Itemized Bill */}
                <div className="space-y-2 rounded-2xl border border-surface-border bg-surface-canvas p-4">
                  {orderItems.map((oi) => {
                    const dish = menuItems.find((m) => m.id === oi.menu_item_id);
                    return (
                      <div key={oi.id} className="flex items-center justify-between text-xs">
                        <div>
                          <span className="font-bold">
                            {oi.quantity}× {dish?.name ?? "Dish"}
                          </span>
                          <span className="ml-1.5 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-ink-secondary">
                            {oi.guest_name}
                          </span>
                        </div>
                        <span className="tabular-mono font-semibold">
                          {formatMoney(oi.unit_price * oi.quantity, restaurant.currency)}
                        </span>
                      </div>
                    );
                  })}
                  <div className="mt-2 space-y-1 border-t border-surface-border pt-2 text-xs">
                    <div className="flex justify-between text-ink-secondary">
                      <span>Subtotal</span>
                      <span className="tabular-mono">
                        {formatMoney(subtotal, restaurant.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between text-ink-secondary">
                      <span>Tax ({(restaurant.tax_rate * 100).toFixed(1)}%)</span>
                      <span className="tabular-mono">
                        {formatMoney(taxAmount, restaurant.currency)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Split Bill Toggle */}
                <div className="space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                    Split Bill
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-surface-border bg-surface-canvas p-1">
                    {(
                      [
                        { id: "full", label: "Full Bill" },
                        { id: "even", label: "Split Evenly" },
                        { id: "guest", label: "By Guest" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSplitMode(m.id)}
                        className={`rounded-xl py-2 text-xs font-bold transition ${
                          splitMode === m.id
                            ? "bg-surface-card text-brand-accent shadow-xs"
                            : "text-ink-secondary"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {splitMode === "even" && (
                    <div className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-canvas px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSplitCount((c) => Math.max(2, c - 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-surface-border bg-surface-card"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="tabular-mono text-xs font-extrabold">
                          {splitCount} guests
                        </span>
                        <button
                          type="button"
                          onClick={() => setSplitCount((c) => Math.min(12, c + 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-surface-border bg-surface-card"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="tabular-mono text-xs font-extrabold text-brand-accent">
                        {formatMoney(perPersonEven, restaurant.currency)} × {splitCount}
                      </span>
                    </div>
                  )}

                  {splitMode === "guest" && (
                    <div className="space-y-1.5 rounded-2xl border border-surface-border bg-surface-canvas p-3.5 text-xs">
                      {Object.entries(guestBreakdown).map(([guest, guestSub]) => {
                        const share = subtotal > 0 ? guestSub / subtotal : 0;
                        const guestTotal = Number(
                          (guestSub + (taxAmount + tipAmount) * share).toFixed(2)
                        );
                        return (
                          <div key={guest} className="flex items-center justify-between">
                            <span className="font-bold">{guest}</span>
                            <span className="tabular-mono font-extrabold text-brand-accent">
                              {formatMoney(guestTotal, restaurant.currency)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Tip Presets */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold uppercase tracking-wider text-ink-secondary">
                      Add Tip
                    </span>
                    <span className="tabular-mono font-semibold text-ink-secondary">
                      {formatMoney(tipAmount, restaurant.currency)}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {TIP_PRESETS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setTipPercent(pct)}
                        className={`rounded-xl border py-2 tabular-mono text-xs font-bold transition ${
                          tipPercent === pct
                            ? "border-brand-accent bg-brand-accent-soft text-brand-accent"
                            : "border-surface-border bg-surface-canvas text-ink-secondary"
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                    Payment Method
                  </p>
                  {paymentAvailability.checked &&
                    !paymentAvailability.onlinePaymentsEnabled && (
                      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[11px] text-ink-secondary">
                        <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <p>
                          Online payments are not enabled for{" "}
                          <span className="font-bold text-ink-primary">
                            {restaurant.name}
                          </span>{" "}
                          yet. Please choose{" "}
                          <span className="font-bold text-ink-primary">
                            Cash at Table
                          </span>{" "}
                          and a waiter will assist you shortly.
                        </p>
                      </div>
                    )}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {PAYMENT_METHODS.map((pm) => {
                      const active = paymentMethod === pm.id;
                      const gateway =
                        pm.gateway === "auto"
                          ? restaurant.currency === "₹"
                            ? "razorpay"
                            : "stripe"
                          : pm.gateway;
                      const isMethodAvailable =
                        gateway === "cash" ||
                        !paymentAvailability.checked ||
                        (paymentAvailability.onlinePaymentsEnabled &&
                          (gateway === "razorpay"
                            ? paymentAvailability.razorpayEnabled
                            : paymentAvailability.stripeEnabled));
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          disabled={!isMethodAvailable}
                          onClick={() => {
                            if (!isMethodAvailable) return;
                            setPaymentMethod(pm.id);
                            setPaymentError(null);
                          }}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                            !isMethodAvailable
                              ? "cursor-not-allowed border-surface-border bg-surface-muted/60 text-ink-muted opacity-60"
                              : active
                                ? "border-brand-accent bg-brand-accent-soft text-brand-accent"
                                : "border-surface-border bg-surface-canvas text-ink-primary"
                          }`}
                        >
                          <span className="inline-flex items-center gap-2">
                            <pm.icon className="h-4 w-4" />
                            {pm.label}
                          </span>
                          {!isMethodAvailable ? (
                            <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-ink-muted">
                              {!paymentAvailability.onlinePaymentsEnabled
                                ? "Cash Only"
                                : "Unavailable"}
                            </span>
                          ) : (
                            active && <Check className="h-3.5 w-3.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Payment Error + Retry */}
                {paymentError && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-status-alert/30 bg-status-alert/10 px-3.5 py-2.5 text-xs text-status-alert">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      {paymentError}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleConfirmPayment()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-status-alert px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Retry
                    </button>
                  </div>
                )}

                {/* Pay CTA */}
                <button
                  type="button"
                  disabled={paying}
                  onClick={() => void handleConfirmPayment()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-50"
                  style={{ backgroundColor: "var(--brand-accent)" }}
                >
                  {paying
                    ? paymentMethod === "Cash"
                      ? "Notifying Waiter..."
                      : "Processing Payment..."
                    : paymentMethod === "Cash"
                      ? `Request Cash Collection (${formatMoney(
                          grandTotal,
                          restaurant.currency
                        )})`
                      : splitMode === "even"
                        ? `Pay ${formatMoney(grandTotal, restaurant.currency)} (${formatMoney(
                            perPersonEven,
                            restaurant.currency
                          )} / guest)`
                        : `Pay ${formatMoney(grandTotal, restaurant.currency)}`}
                </button>
              </>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
