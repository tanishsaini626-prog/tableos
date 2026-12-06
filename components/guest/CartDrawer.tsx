"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { formatMoney } from "@/lib/store";
import type { MenuItem } from "@/lib/types";
import type { CartItem } from "./types";

interface CartDrawerProps {
  items: CartItem[];
  menuItems: MenuItem[];
  totalCount: number;
  subtotal: number;
  currency: string;
  taxRate: number;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onPlaceOrder: () => Promise<void>;
}

export function CartDrawer({
  items,
  menuItems,
  totalCount,
  subtotal,
  currency,
  taxRate,
  onUpdateQuantity,
  onPlaceOrder,
}: CartDrawerProps) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (totalCount === 0 && !open) return null;

  const soldOutIds = new Set(
    menuItems.filter((m) => !m.is_available).map((m) => m.id)
  );
  const soldOutCartItems = items.filter((item) => soldOutIds.has(item.menu_item_id));
  const hasSoldOutItems = soldOutCartItems.length > 0;

  // Group items by guest_name so multi-guest tables see everyone's picks cleanly
  const grouped = items.reduce<Record<string, CartItem[]>>((acc, item) => {
    const key = item.guest_name || "Guest";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  const taxAmount = Number((subtotal * taxRate).toFixed(2));
  const total = Number((subtotal + taxAmount).toFixed(2));

  const handlePlaceOrder = async () => {
    if (hasSoldOutItems) return;
    setSubmitting(true);
    try {
      await onPlaceOrder();
      setOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Floating Bottom Cart Bar with Mobile Safe-Area Spacing */}
      {totalCount > 0 && !open && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", damping: 24, stiffness: 300 }}
            onClick={() => setOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl px-5 py-3.5 text-white shadow-glow-orange transition hover:opacity-95"
            style={{
              backgroundColor: hasSoldOutItems ? "#EF4444" : "var(--brand-accent)",
            }}
          >
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 tabular-mono text-xs font-extrabold">
                {totalCount}
              </span>
              <div className="text-left">
                <p className="text-xs font-bold">
                  {totalCount} {totalCount === 1 ? "item" : "items"} ·{" "}
                  <span className="tabular-mono">{formatMoney(subtotal, currency)}</span>
                </p>
                <p className="text-[10px] text-white/90">
                  {hasSoldOutItems
                    ? `${soldOutCartItems.length} item(s) just sold out · Tap to update`
                    : "Shared table cart · Tap to review"}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-extrabold">
              {hasSoldOutItems ? "Review" : "View Cart"}
              <ArrowRight className="h-4 w-4" />
            </span>
          </motion.button>
        </div>
      )}

      {/* Slide-up Cart & Checkout Drawer */}
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="fixed inset-0" onClick={() => setOpen(false)} />

            <motion.div
              initial={{ opacity: 0, y: 60 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 60 }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-surface-border bg-surface-card shadow-2xl sm:rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-surface-border px-6 py-4">
                <div className="flex items-center gap-2.5">
                  <ShoppingBag className="h-5 w-5 text-brand-accent" />
                  <div>
                    <h2 className="text-base font-extrabold">Table Cart</h2>
                    <p className="text-[11px] text-ink-secondary">
                      Grouped by diner · Synced live across your table
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-xl p-1.5 text-ink-muted hover:bg-surface-muted"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                {hasSoldOutItems && (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-status-alert/40 bg-status-alert/10 p-3.5 text-xs text-status-alert">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-extrabold">Item just sold out in the kitchen</p>
                      <p className="mt-0.5 text-[11px]">
                        Remove unavailable dishes below before placing your table order.
                      </p>
                    </div>
                  </div>
                )}

                {Object.entries(grouped).map(([guestName, guestItems]) => (
                  <div key={guestName} className="space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-ink-secondary">
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold text-white"
                        style={{ backgroundColor: "var(--brand-accent)" }}
                      >
                        {guestName.charAt(0).toUpperCase()}
                      </span>
                      <Users className="h-3.5 w-3.5 text-ink-muted" />
                      <span>{guestName}&apos;s Picks</span>
                    </div>

                    <div className="space-y-2">
                      {guestItems.map((item) => {
                        const isSoldOut = soldOutIds.has(item.menu_item_id);
                        return (
                          <div
                            key={item.cartKey}
                            className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 ${
                              isSoldOut
                                ? "border-status-alert/40 bg-status-alert/5"
                                : "border-surface-border bg-surface-canvas"
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <p
                                  className={`truncate text-sm font-bold ${
                                    isSoldOut ? "line-through text-ink-muted" : ""
                                  }`}
                                >
                                  {item.name}
                                </p>
                                {isSoldOut && (
                                  <span className="rounded bg-status-alert/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-status-alert">
                                    Sold Out
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-ink-secondary">
                                {item.size === "half" ? "Half" : "Full"}
                                {item.spice_level ? ` · ${item.spice_level}` : ""} ·{" "}
                                <span className="tabular-mono">
                                  {formatMoney(item.unit_price, currency)}
                                </span>
                              </p>
                            </div>

                            {isSoldOut ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQuantity(item.cartKey, -item.quantity)
                                }
                                className="inline-flex items-center gap-1 rounded-xl bg-status-alert px-2.5 py-1.5 text-[11px] font-bold text-white"
                              >
                                <Trash2 className="h-3 w-3" />
                                Remove
                              </button>
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onUpdateQuantity(item.cartKey, -1)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-surface-border bg-surface-card text-ink-primary"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="w-5 text-center tabular-mono text-xs font-extrabold">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onUpdateQuantity(item.cartKey, 1)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-surface-border bg-surface-card text-ink-primary"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Footer Totals & Place Order */}
              <div className="space-y-3 border-t border-surface-border bg-surface-canvas px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-ink-secondary">
                    <span>Subtotal</span>
                    <span className="tabular-mono">{formatMoney(subtotal, currency)}</span>
                  </div>
                  <div className="flex justify-between text-ink-secondary">
                    <span>Estimated Tax ({(taxRate * 100).toFixed(1)}%)</span>
                    <span className="tabular-mono">{formatMoney(taxAmount, currency)}</span>
                  </div>
                  <div className="flex justify-between pt-1 text-sm font-extrabold text-ink-primary">
                    <span>Order Total</span>
                    <span className="tabular-mono">{formatMoney(total, currency)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting || items.length === 0 || hasSoldOutItems}
                  onClick={() => void handlePlaceOrder()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-50"
                  style={{ backgroundColor: "var(--brand-accent)" }}
                >
                  {submitting
                    ? "Sending to Staff..."
                    : hasSoldOutItems
                      ? "Remove Sold Out Items First"
                      : "Place Order"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
