"use client";

import { use, useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  Clock,
  Edit3,
  Flame,
  Leaf,
  LogIn,
  LogOut,
  Mail,
  Phone,
  Plus,
  Receipt,
  Search,
  Sparkles,
  User,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { BillAndReviewDrawer } from "@/components/guest/BillAndReviewDrawer";
import { CartDrawer } from "@/components/guest/CartDrawer";
import { DishDetailDrawer } from "@/components/guest/DishDetailDrawer";
import {
  GuestIdentityModal,
  type GuestProfile,
} from "@/components/guest/GuestIdentityModal";
import { LiveOrderTracker } from "@/components/guest/LiveOrderTracker";
import { useTableCart } from "@/components/guest/types";
import { formatMoney, getDataMode } from "@/lib/store";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { FloorTable, MenuItem, OrderItemSize } from "@/lib/types";

type DietaryFilter = "all" | "veg" | "spicy" | "bestsellers";

const NON_VEG_PATTERN =
  /\b(chicken|murgh|beef|salami|pork|bacon|ham|lamb|mutton|fish|prawn|shrimp|salmon|tuna|bolognese|ragù|ragu|meat)\b/i;

function isVegDish(dish: MenuItem): boolean {
  if (dish.allergens.some((a) => a.toLowerCase() === "vegan")) return true;
  return !NON_VEG_PATTERN.test(`${dish.name} ${dish.description}`);
}

function resolveTable(tables: FloorTable[], rawTableId: string): FloorTable | null {
  const decoded = decodeURIComponent(rawTableId).trim();
  const byId = tables.find((t) => t.id === decoded);
  if (byId) return byId;

  const numMatch = decoded.match(/^t?(\d+)$/i);
  if (numMatch) {
    const num = Number(numMatch[1]);
    return tables.find((t) => t.table_number === num) ?? null;
  }

  return (
    tables.find((t) => t.label.toLowerCase() === decoded.toLowerCase()) ?? null
  );
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function GuestMenuSkeleton() {
  return (
    <div className="min-h-screen bg-surface-canvas text-ink-primary">
      <div className="border-b border-surface-border bg-surface-card px-4 py-4">
        <div className="mx-auto max-w-md space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 animate-pulse rounded-xl bg-surface-muted" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-28 animate-pulse rounded bg-surface-muted" />
                <div className="h-3 w-16 animate-pulse rounded bg-surface-muted" />
              </div>
            </div>
            <div className="h-8 w-24 animate-pulse rounded-xl bg-surface-muted" />
          </div>
          <div className="h-9 w-full animate-pulse rounded-xl bg-surface-muted" />
          <div className="flex gap-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-7 w-20 animate-pulse rounded-full bg-surface-muted" />
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-md space-y-3 px-4 pt-5">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="flex gap-3.5 rounded-2xl border border-surface-border bg-surface-card p-3.5"
          >
            <div className="h-20 w-20 shrink-0 animate-pulse rounded-xl bg-surface-muted" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-4 w-3/4 animate-pulse rounded bg-surface-muted" />
              <div className="h-3 w-full animate-pulse rounded bg-surface-muted" />
              <div className="flex items-center justify-between pt-1">
                <div className="h-4 w-14 animate-pulse rounded bg-surface-muted" />
                <div className="h-8 w-16 animate-pulse rounded-xl bg-surface-muted" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function GuestTablePage({
  params,
}: {
  params: Promise<{ slug: string; tableId: string }>;
}) {
  const { slug, tableId } = use(params);
  const { snapshot, loading, error, client, refresh } = useTenantSnapshot(slug);

  const restaurant = snapshot?.restaurant ?? null;
  const table = useMemo(
    () => (snapshot ? resolveTable(snapshot.tables, tableId) : null),
    [snapshot, tableId]
  );

  // Guest profile persisted in localStorage per restaurant + sessionStorage per table
  const [guestProfile, setGuestProfile] = useState<GuestProfile | null>(null);
  const [identityPromptOpen, setIdentityPromptOpen] = useState(false);
  const [guestMenuOpen, setGuestMenuOpen] = useState(false);
  const guestName = guestProfile?.name ?? "";

  // View & filter state
  const [activeTab, setActiveTab] = useState<"menu" | "tracker">("menu");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>("all");
  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);
  const [billDrawerOpen, setBillDrawerOpen] = useState(false);
  const [waiterElapsed, setWaiterElapsed] = useState(0);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const cart = useTableCart(restaurant?.id, table?.id);

  const showFeedback = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => {
      setFeedbackToast((cur) => (cur === msg ? null : cur));
    }, 2200);
  };

  // Load persisted guest profile for this restaurant / table
  useEffect(() => {
    if (!restaurant || !table || typeof window === "undefined") return;
    const restKey = `tableos:guest-profile:${restaurant.id}`;
    const tableKey = `tableos:guest:${restaurant.id}:${table.id}`;

    try {
      const savedProfileRaw = window.localStorage.getItem(restKey);
      if (savedProfileRaw) {
        const parsed = JSON.parse(savedProfileRaw) as GuestProfile;
        if (parsed?.name && (parsed.email || parsed.phone)) {
          setGuestProfile(parsed);
          setIdentityPromptOpen(false);
          return;
        }
      }
    } catch {
      // Ignore malformed storage
    }

    const legacyName = window.sessionStorage.getItem(tableKey);
    if (legacyName) {
      setGuestProfile({
        name: legacyName,
        email: "",
        phone: "",
        marketingOptIn: true,
      });
      setIdentityPromptOpen(false);
    } else {
      setIdentityPromptOpen(true);
    }
  }, [restaurant, table]);

  // Live elapsed timer for active waiter call
  useEffect(() => {
    if (!table?.needs_waiter || !table.waiter_called_at) {
      setWaiterElapsed(0);
      return;
    }
    const calledAt = new Date(table.waiter_called_at).getTime();
    const tick = () => {
      setWaiterElapsed(Math.max(0, Math.floor((Date.now() - calledAt) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [table?.needs_waiter, table?.waiter_called_at]);

  // Active (unpaid) order for this table
  const activeOrder = useMemo(() => {
    if (!snapshot || !table) return null;
    return (
      snapshot.orders.find(
        (o) => o.table_id === table.id && o.status !== "paid"
      ) ?? null
    );
  }, [snapshot, table]);

  const activeOrderItems = useMemo(() => {
    if (!snapshot || !activeOrder) return [];
    return snapshot.orderItems.filter((oi) => oi.order_id === activeOrder.id);
  }, [snapshot, activeOrder]);

  if (loading) {
    return <GuestMenuSkeleton />;
  }

  if (error || !snapshot || !restaurant || !table) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface-canvas p-6 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-accent-soft text-brand-accent">
          <UtensilsCrossed className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-extrabold">
          {!restaurant ? "Restaurant not found" : `Table "${tableId}" not found`}
        </h1>
        <p className="max-w-sm text-xs text-ink-secondary">
          Please re-scan the QR code on your table or open one of our live demo restaurants.
        </p>
        <div className="flex gap-2">
          <Link
            href="/zaika/table/T1"
            className="rounded-xl bg-brand-accent px-4 py-2 text-xs font-bold text-white"
          >
            Try Zaika · T1
          </Link>
          <Link
            href="/bella-napoli/table/T1"
            className="rounded-xl border border-surface-border bg-surface-card px-4 py-2 text-xs font-bold"
          >
            Try Bella Napoli · T1
          </Link>
        </div>
      </div>
    );
  }

  const style = {
    "--brand-accent": restaurant.brand_color,
  } as CSSProperties;

  const sortedCategories = [...snapshot.categories].sort(
    (a, b) => a.sort_order - b.sort_order
  );

  const query = searchQuery.trim().toLowerCase();
  const visibleMenuItems = snapshot.menuItems.filter((dish) => {
    if (selectedCategoryId !== "all" && dish.category_id !== selectedCategoryId) {
      return false;
    }
    if (query) {
      const haystack = `${dish.name} ${dish.description} ${dish.allergens.join(" ")}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    if (dietaryFilter === "veg" && !isVegDish(dish)) return false;
    if (dietaryFilter === "spicy" && dish.spice_options.length === 0) return false;
    if (dietaryFilter === "bestsellers" && !dish.is_deal) return false;
    return true;
  });

  const dealItems = snapshot.menuItems.filter((m) => m.is_deal && m.is_available);

  const handleConfirmGuest = (profile: GuestProfile) => {
    setGuestProfile(profile);
    setIdentityPromptOpen(false);
    setGuestMenuOpen(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        `tableos:guest-profile:${restaurant.id}`,
        JSON.stringify(profile)
      );
      window.sessionStorage.setItem(
        `tableos:guest:${restaurant.id}:${table.id}`,
        profile.name
      );
    }
    showFeedback(`Signed in as ${profile.name.split(" ")[0]} ✓`);
    void client
      .captureCustomer({
        restaurant_id: restaurant.id,
        name: profile.name,
        email: profile.email || null,
        phone: profile.phone || null,
        marketing_opt_in: profile.marketingOptIn,
      })
      .catch(() => {});
  };

  const handleGuestSignOut = () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(`tableos:guest-profile:${restaurant.id}`);
      window.sessionStorage.removeItem(`tableos:guest:${restaurant.id}:${table.id}`);
    }
    setGuestProfile(null);
    setGuestMenuOpen(false);
    showFeedback("Signed out ✓");
  };

  const handleQuickAdd = (dish: MenuItem) => {
    if (!dish.is_available) return;
    if (!guestName) {
      setIdentityPromptOpen(true);
      return;
    }
    cart.addItem({
      menu_item_id: dish.id,
      station_id: dish.station_id,
      name: dish.name,
      guest_name: guestName,
      quantity: 1,
      size: "full",
      spice_level: dish.spice_options[0] ?? null,
      unit_price: dish.price_full,
    });
    showFeedback(`Added ${dish.name} ✓`);
  };

  const handleAddFromDrawer = (payload: {
    dish: MenuItem;
    size: OrderItemSize;
    spiceLevel: string | null;
    quantity: number;
    unitPrice: number;
  }) => {
    cart.addItem({
      menu_item_id: payload.dish.id,
      station_id: payload.dish.station_id,
      name: payload.dish.name,
      guest_name: guestName || "Guest",
      quantity: payload.quantity,
      size: payload.size,
      spice_level: payload.spiceLevel,
      unit_price: payload.unitPrice,
    });
    showFeedback(`Added ${payload.quantity}× ${payload.dish.name} ✓`);
  };

  const handlePlaceOrder = async () => {
    if (cart.items.length === 0) return;
    if (!guestProfile) {
      setIdentityPromptOpen(true);
      return;
    }
    await client.placeOrder({
      restaurant_id: restaurant.id,
      table_id: table.id,
      items: cart.items.map((item) => ({
        menu_item_id: item.menu_item_id,
        station_id: item.station_id,
        guest_name: item.guest_name,
        quantity: item.quantity,
        size: item.size,
        spice_level: item.spice_level,
        unit_price: item.unit_price,
      })),
    });
    cart.clearCart();
    setActiveTab("tracker");
    showFeedback("Order sent to staff ✓");
    await refresh();
  };

  const handleCallWaiter = async () => {
    await client.callWaiter(restaurant.id, table.id, true);
    showFeedback("Waiter notified ✓");
    await refresh();
  };

  const handlePayOrder = async (payload: {
    orderId: string;
    tipAmount: number;
    totalAmount: number;
    paymentMethod: string;
    paidOnServer: boolean;
  }) => {
    // In Supabase Production Mode, POST /api/orders/verify already marked the order paid
    // via service_role. Never issue a redundant anon browser PATCH to `orders` (which RLS blocks).
    if (!payload.paidOnServer && getDataMode() !== "supabase") {
      await client.payOrder({
        restaurant_id: restaurant.id,
        order_id: payload.orderId,
        table_id: table.id,
        tip_amount: payload.tipAmount,
        total_amount: payload.totalAmount,
        payment_method: payload.paymentMethod,
      });
    }
    if (guestProfile && (guestProfile.email || guestProfile.phone)) {
      void client
        .captureCustomer({
          restaurant_id: restaurant.id,
          name: guestProfile.name,
          email: guestProfile.email || null,
          phone: guestProfile.phone || null,
          marketing_opt_in: guestProfile.marketingOptIn,
          spent_delta: payload.totalAmount,
        })
        .catch(() => {});
    }
    await refresh();
  };

  const handleRequestCashPayment = async (payload: {
    orderId: string;
    tipAmount: number;
    totalAmount: number;
  }) => {
    await client.requestCashPayment({
      restaurant_id: restaurant.id,
      order_id: payload.orderId,
      table_id: table.id,
      tip_amount: payload.tipAmount,
      total_amount: payload.totalAmount,
    });
    showFeedback("Waiter notified for cash ✓");
    await refresh();
  };

  const handleSubmitReview = async (payload: {
    orderId: string;
    rating: number;
    tags: string[];
    comment: string;
  }) => {
    await client.submitReview({
      restaurant_id: restaurant.id,
      order_id: payload.orderId,
      table_id: table.id,
      rating: payload.rating,
      tags: payload.tags,
      comment: payload.comment,
    });
    await refresh();
  };

  return (
    <div
      data-theme="light"
      style={style}
      className="min-h-screen bg-surface-canvas text-ink-primary"
    >
      {/* Inline Confirmation Pill */}
      <AnimatePresence>
        {feedbackToast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#141413] px-4 py-2 text-xs font-bold text-white shadow-xl">
              <CheckCircle2 className="h-3.5 w-3.5 text-status-live" />
              {feedbackToast}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile-First Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-surface-border bg-surface-card/95 backdrop-blur-md">
        <div className="mx-auto max-w-md px-4 pb-3 pt-3.5">
          <div className="flex items-center justify-between gap-2">
            {/* Restaurant Brand & Table Pill */}
            <div className="flex min-w-0 items-center gap-2.5">
              {restaurant.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={restaurant.logo_url}
                  alt={restaurant.name}
                  className="h-9 w-9 shrink-0 rounded-xl object-cover"
                />
              ) : (
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                  style={{ backgroundColor: "var(--brand-accent)" }}
                >
                  <Flame className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="truncate text-sm font-extrabold">{restaurant.name}</h1>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span className="rounded-md bg-brand-accent-soft px-2 py-0.5 tabular-mono text-[10px] font-bold text-brand-accent">
                    Table {table.table_number}
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-status-live" />
                </div>
              </div>
            </div>

            {/* Call Waiter + Guest Profile / Sign In */}
            <div className="relative flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCallWaiter()}
                className="inline-flex items-center gap-1 rounded-xl border border-surface-border bg-surface-canvas px-2.5 py-1.5 text-[11px] font-bold text-ink-primary transition hover:border-brand-accent"
              >
                <BellRing className="h-3.5 w-3.5 text-brand-accent" />
                Waiter
              </button>

              {guestProfile ? (
                <>
                  <button
                    type="button"
                    onClick={() => setGuestMenuOpen((o) => !o)}
                    className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:opacity-95"
                    style={{ backgroundColor: "var(--brand-accent)" }}
                    title="Guest profile & sign out"
                  >
                    <User className="h-3.5 w-3.5" />
                    <span className="max-w-[72px] truncate">
                      {guestProfile.name.split(" ")[0]}
                    </span>
                    <ChevronDown className="h-3 w-3 opacity-85" />
                  </button>

                  {/* Guest Profile Popover */}
                  <AnimatePresence>
                    {guestMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setGuestMenuOpen(false)}
                        />
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.97 }}
                          className="absolute right-0 top-11 z-40 w-64 rounded-2xl border border-surface-border bg-surface-card p-3.5 shadow-2xl"
                        >
                          <div className="border-b border-surface-border pb-2.5">
                            <p className="text-xs font-extrabold text-ink-primary">
                              {guestProfile.name}
                            </p>
                            {guestProfile.email && (
                              <p className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-ink-secondary">
                                <Mail className="h-3 w-3 shrink-0 text-ink-muted" />
                                {guestProfile.email}
                              </p>
                            )}
                            {guestProfile.phone && (
                              <p className="mt-0.5 flex items-center gap-1.5 truncate tabular-mono text-[11px] text-ink-secondary">
                                <Phone className="h-3 w-3 shrink-0 text-ink-muted" />
                                {guestProfile.phone}
                              </p>
                            )}
                            <span
                              className={`mt-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                guestProfile.marketingOptIn
                                  ? "bg-status-live/15 text-status-live"
                                  : "bg-surface-muted text-ink-muted"
                              }`}
                            >
                              Offers: {guestProfile.marketingOptIn ? "Opted In" : "Off"}
                            </span>
                          </div>

                          <div className="mt-2.5 space-y-1">
                            <button
                              type="button"
                              onClick={() => {
                                setGuestMenuOpen(false);
                                setIdentityPromptOpen(true);
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-ink-primary hover:bg-surface-muted"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-brand-accent" />
                              Edit / Switch Guest
                            </button>
                            <button
                              type="button"
                              onClick={handleGuestSignOut}
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-status-alert hover:bg-status-alert/10"
                            >
                              <LogOut className="h-3.5 w-3.5" />
                              Sign Out
                            </button>
                          </div>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setIdentityPromptOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:opacity-95"
                  style={{ backgroundColor: "var(--brand-accent)" }}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign In
                </button>
              )}
            </div>
          </div>

          {/* Pulsing Waiter Called Confirmation Banner */}
          {table.needs_waiter && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-3 flex items-center justify-between rounded-xl border border-brand-accent/40 bg-brand-accent-soft px-3.5 py-2 text-xs font-bold text-brand-accent"
            >
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-brand-accent animate-ping" />
                Waiter notified
              </span>
              <span className="tabular-mono">{formatTimer(waiterElapsed)}</span>
            </motion.div>
          )}

          {/* Mode Toggle (Menu / Live Tracker) + View Bill when an order is active */}
          {activeOrder && (
            <div className="mt-3 flex items-center gap-2">
              <div className="grid flex-1 grid-cols-2 rounded-xl border border-surface-border bg-surface-canvas p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setActiveTab("tracker")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
                    activeTab === "tracker"
                      ? "bg-surface-card text-brand-accent shadow-xs"
                      : "text-ink-secondary"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Live Tracker
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("menu")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
                    activeTab === "menu"
                      ? "bg-surface-card text-brand-accent shadow-xs"
                      : "text-ink-secondary"
                  }`}
                >
                  <UtensilsCrossed className="h-3.5 w-3.5" />
                  Menu
                </button>
              </div>
              <button
                type="button"
                onClick={() => setBillDrawerOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-surface-border bg-surface-canvas px-3 py-2 text-xs font-bold text-ink-primary hover:border-brand-accent"
              >
                <Receipt className="h-3.5 w-3.5 text-brand-accent" />
                Bill
              </button>
            </div>
          )}

          {/* Instant Search + Dietary Filter Chips + Scrollable Category Pills */}
          {(!activeOrder || activeTab === "menu") && (
            <div className="mt-3 space-y-2.5">
              {/* Instant Dish Search */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dishes, ingredients..."
                  className="w-full rounded-xl border border-surface-border bg-surface-canvas py-2 pl-8 pr-8 text-xs outline-none focus:border-brand-accent"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-2 rounded-md p-0.5 text-ink-muted hover:text-ink-primary"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Dietary Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {(
                  [
                    { id: "all", label: "All", icon: null },
                    { id: "veg", label: "Veg", icon: Leaf },
                    { id: "spicy", label: "Spicy", icon: Flame },
                    { id: "bestsellers", label: "Bestsellers", icon: Sparkles },
                  ] as const
                ).map((chip) => {
                  const active = dietaryFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setDietaryFilter(chip.id)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? "border-brand-accent bg-brand-accent-soft text-brand-accent"
                          : "border-surface-border bg-surface-canvas text-ink-secondary"
                      }`}
                    >
                      {chip.icon && <chip.icon className="h-3 w-3" />}
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Category Pills */}
              <div className="flex gap-2 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId("all")}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    selectedCategoryId === "all"
                      ? "text-white"
                      : "bg-surface-muted text-ink-secondary"
                  }`}
                  style={
                    selectedCategoryId === "all"
                      ? { backgroundColor: "var(--brand-accent)" }
                      : undefined
                  }
                >
                  All ({snapshot.menuItems.length})
                </button>
                {sortedCategories.map((cat) => {
                  const active = selectedCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        active ? "text-white" : "bg-surface-muted text-ink-secondary"
                      }`}
                      style={
                        active ? { backgroundColor: "var(--brand-accent)" } : undefined
                      }
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Mobile Content */}
      <main className="mx-auto max-w-md px-4 pt-5">
        {activeOrder && activeTab === "tracker" ? (
          <LiveOrderTracker
            restaurant={restaurant}
            table={table}
            allTables={snapshot.tables}
            guestName={guestName || "Guest"}
            activeOrder={activeOrder}
            orderItems={activeOrderItems}
            menuItems={snapshot.menuItems}
            gameSessions={snapshot.gameSessions}
            onOpenBill={() => setBillDrawerOpen(true)}
            onStartGameSession={async (opponentTableId) => {
              const session = await client.upsertGameSession({
                restaurant_id: restaurant.id,
                table_id: table.id,
                opponent_table_id: opponentTableId,
                status: "active",
              });
              await refresh();
              return session;
            }}
            onSubmitGameScore={async (payload) => {
              await client.submitGameScore({
                restaurant_id: restaurant.id,
                session_id: payload.sessionId,
                participant_key: payload.participantKey,
                player_name: payload.playerName,
                score: payload.score,
                streak: payload.streak,
                answered: payload.answered,
                status: payload.status,
              });
              await refresh();
            }}
          />
        ) : (
          <div className="space-y-3 pb-36">
            {visibleMenuItems.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-surface-border bg-surface-card p-10 text-center">
                <Search className="mx-auto h-7 w-7 text-ink-muted opacity-50" />
                <p className="mt-2.5 text-sm font-bold">No matching dishes</p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Try clearing your search or switching dietary filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setDietaryFilter("all");
                    setSelectedCategoryId("all");
                  }}
                  className="mt-4 rounded-xl border border-surface-border bg-surface-canvas px-4 py-2 text-xs font-bold hover:border-brand-accent"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              visibleMenuItems.map((dish) => (
                <div
                  key={dish.id}
                  onClick={() => dish.is_available && setSelectedDish(dish)}
                  className={`flex gap-3.5 rounded-2xl border border-surface-border bg-surface-card p-3.5 shadow-card-light transition ${
                    dish.is_available
                      ? "cursor-pointer hover:border-brand-accent"
                      : "cursor-not-allowed opacity-60"
                  }`}
                >
                  {/* Dish Image */}
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-muted">
                    {dish.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={dish.image_url}
                        alt={dish.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-ink-muted">
                        <UtensilsCrossed className="h-6 w-6 opacity-40" />
                      </div>
                    )}
                    {dish.is_deal && dish.is_available && (
                      <span
                        className="absolute left-1 top-1 inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-bold text-white"
                        style={{ backgroundColor: "var(--brand-accent)" }}
                      >
                        <Sparkles className="h-2.5 w-2.5" /> Deal
                      </span>
                    )}
                    {!dish.is_available && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-[10px] font-extrabold uppercase tracking-wider text-white">
                        Sold Out
                      </span>
                    )}
                  </div>

                  {/* Dish Details */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold leading-tight">{dish.name}</h3>
                        {isVegDish(dish) && (
                          <span
                            className="mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border border-status-live"
                            title="Vegetarian"
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-status-live" />
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-secondary">
                        {dish.description}
                      </p>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <div>
                        <span className="tabular-mono text-sm font-extrabold text-ink-primary">
                          {formatMoney(dish.price_full, restaurant.currency)}
                        </span>
                        {dish.price_half !== null && (
                          <span className="ml-1.5 tabular-mono text-[10px] text-ink-muted">
                            Half {formatMoney(dish.price_half, restaurant.currency)}
                          </span>
                        )}
                      </div>

                      {dish.is_available ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleQuickAdd(dish);
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-xl px-3 text-xs font-bold text-white transition hover:opacity-95"
                          style={{ backgroundColor: "var(--brand-accent)" }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add
                        </button>
                      ) : (
                        <span className="rounded-lg bg-status-alert/10 px-2.5 py-1 text-[10px] font-extrabold uppercase text-status-alert">
                          Sold Out
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* Modals & Drawers */}
      <GuestIdentityModal
        open={identityPromptOpen}
        restaurantName={restaurant.name}
        tableLabel={table.label}
        initialProfile={guestProfile ?? undefined}
        canDismiss
        onClose={() => setIdentityPromptOpen(false)}
        onConfirm={handleConfirmGuest}
      />

      <DishDetailDrawer
        dish={selectedDish}
        currency={restaurant.currency}
        dealItems={dealItems}
        onClose={() => setSelectedDish(null)}
        onAddDish={handleAddFromDrawer}
        onQuickAddDeal={handleQuickAdd}
      />

      <CartDrawer
        items={cart.items}
        menuItems={snapshot.menuItems}
        totalCount={cart.totalCount}
        subtotal={cart.subtotal}
        currency={restaurant.currency}
        taxRate={restaurant.tax_rate}
        onUpdateQuantity={cart.updateQuantity}
        onPlaceOrder={handlePlaceOrder}
      />

      <BillAndReviewDrawer
        open={billDrawerOpen}
        restaurant={restaurant}
        table={table}
        order={activeOrder}
        orderItems={activeOrderItems}
        menuItems={snapshot.menuItems}
        onClose={() => setBillDrawerOpen(false)}
        onPayOrder={handlePayOrder}
        onRequestCashPayment={handleRequestCashPayment}
        onSubmitReview={handleSubmitReview}
      />
    </div>
  );
}
