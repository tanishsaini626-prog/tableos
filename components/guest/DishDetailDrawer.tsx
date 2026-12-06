"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flame, Minus, Plus, Sparkles, UtensilsCrossed, X } from "lucide-react";
import { formatMoney } from "@/lib/store";
import type { MenuItem, OrderItemSize } from "@/lib/types";

interface DishDetailDrawerProps {
  dish: MenuItem | null;
  currency: string;
  dealItems: MenuItem[];
  onClose: () => void;
  onAddDish: (payload: {
    dish: MenuItem;
    size: OrderItemSize;
    spiceLevel: string | null;
    quantity: number;
    unitPrice: number;
  }) => void;
  onQuickAddDeal: (deal: MenuItem) => void;
}

export function DishDetailDrawer({
  dish,
  currency,
  dealItems,
  onClose,
  onAddDish,
  onQuickAddDeal,
}: DishDetailDrawerProps) {
  const [size, setSize] = useState<OrderItemSize>("full");
  const [spiceLevel, setSpiceLevel] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (!dish) return;
    setSize("full");
    setSpiceLevel(dish.spice_options[0] ?? null);
    setQuantity(1);
  }, [dish]);

  useEffect(() => {
    if (!dish) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dish, onClose]);

  if (!dish) return null;

  const hasHalf = dish.price_half !== null && dish.price_half > 0;
  const unitPrice = size === "half" && hasHalf ? dish.price_half! : dish.price_full;
  const upsells = dealItems.filter((d) => d.id !== dish.id && d.is_available).slice(0, 3);

  const handleAdd = () => {
    onAddDish({
      dish,
      size,
      spiceLevel,
      quantity,
      unitPrice,
    });
    onClose();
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
          className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-surface-border bg-surface-card pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-0"
        >
          {/* Image Banner */}
          <div className="relative h-48 w-full bg-surface-muted">
            {dish.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={dish.image_url}
                alt={dish.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-ink-muted">
                <UtensilsCrossed className="h-10 w-10 opacity-40" />
                <span className="text-xs font-medium">Freshly Prepared to Order</span>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-surface-card/90 text-ink-primary shadow-md backdrop-blur-xs"
            >
              <X className="h-4 w-4" />
            </button>
            {dish.is_deal && (
              <span
                className="absolute bottom-3 left-4 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold text-white shadow"
                style={{ backgroundColor: "var(--brand-accent)" }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Chef&apos;s Deal
              </span>
            )}
          </div>

          {/* Content */}
          <div className="space-y-5 p-6">
            <div>
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-xl font-extrabold text-ink-primary">{dish.name}</h2>
                <span className="tabular-mono text-lg font-extrabold text-brand-accent">
                  {formatMoney(unitPrice, currency)}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                {dish.description || "Signature house recipe prepared fresh at the station."}
              </p>

              {/* Allergen Badges */}
              {dish.allergens.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {dish.allergens.map((allergen) => (
                    <span
                      key={allergen}
                      className="rounded-full border border-surface-border bg-surface-canvas px-2.5 py-0.5 text-[11px] font-semibold text-ink-secondary"
                    >
                      {allergen}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Portion Size Selector */}
            {hasHalf && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-secondary">
                  Portion Size
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSize("half")}
                    className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold transition ${
                      size === "half"
                        ? "border-brand-accent bg-brand-accent-soft text-brand-accent"
                        : "border-surface-border bg-surface-canvas text-ink-primary"
                    }`}
                  >
                    <span>Half</span>
                    <span className="tabular-mono">
                      {formatMoney(dish.price_half!, currency)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSize("full")}
                    className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold transition ${
                      size === "full"
                        ? "border-brand-accent bg-brand-accent-soft text-brand-accent"
                        : "border-surface-border bg-surface-canvas text-ink-primary"
                    }`}
                  >
                    <span>Full</span>
                    <span className="tabular-mono">
                      {formatMoney(dish.price_full, currency)}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Spice Level Selector */}
            {dish.spice_options.length > 0 && (
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-secondary">
                  <Flame className="h-3.5 w-3.5 text-brand-accent" />
                  Spice Level
                </p>
                <div className="flex flex-wrap gap-2">
                  {dish.spice_options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSpiceLevel(opt)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                        spiceLevel === opt
                          ? "border-brand-accent bg-brand-accent-soft text-brand-accent"
                          : "border-surface-border bg-surface-canvas text-ink-secondary"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Combo / Deal Upsell Strip */}
            {upsells.length > 0 && (
              <div className="rounded-2xl border border-brand-accent/25 bg-brand-accent-soft/40 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand-accent">
                  <Sparkles className="h-3.5 w-3.5" />
                  Pair with a Deal (1-Tap Add)
                </p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {upsells.map((deal) => (
                    <button
                      key={deal.id}
                      type="button"
                      onClick={() => onQuickAddDeal(deal)}
                      className="shrink-0 rounded-xl border border-surface-border bg-surface-card px-3 py-2 text-left text-xs font-semibold shadow-xs transition hover:border-brand-accent"
                    >
                      + {deal.name}{" "}
                      <span className="tabular-mono font-bold text-brand-accent">
                        {formatMoney(deal.price_full, currency)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity + Add CTA */}
            <div className="flex items-center gap-3 pt-1">
              <div className="flex items-center gap-2 rounded-2xl border border-surface-border bg-surface-canvas p-1.5">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-card text-ink-primary shadow-xs"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-7 text-center tabular-mono text-sm font-extrabold">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-card text-ink-primary shadow-xs"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={!dish.is_available}
                onClick={handleAdd}
                className="flex-1 rounded-2xl py-3.5 text-sm font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-50"
                style={{ backgroundColor: "var(--brand-accent)" }}
              >
                {dish.is_available
                  ? `Add · ${formatMoney(unitPrice * quantity, currency)}`
                  : "Sold Out"}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
