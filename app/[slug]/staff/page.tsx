"use client";

import { Suspense, use, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  DoorOpen,
  Flame,
  KeyRound,
  LogOut,
  Printer,
  RotateCcw,
  Settings,
  UserCheck,
  Utensils,
  Volume2,
  VolumeX,
} from "lucide-react";
import { PinUnlockOverlay } from "@/components/ops/PinUnlockOverlay";
import { PrintTicket } from "@/components/ops/PrintTicket";
import {
  playNewOrderChime,
  playWaiterAlert,
  unlockAudioContext,
} from "@/lib/audio";
import { useAuth } from "@/lib/auth";
import { formatMoney } from "@/lib/store";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { FloorTable, Order, RestaurantMember } from "@/lib/types";

function formatElapsed(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return "00:00";
  const secs = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function StaffDashboardContent({ slug }: { slug: string }) {
  const searchParams = useSearchParams();
  const isEmbedded = searchParams.get("embed") === "1";

  const { user, mode: authMode, signOut } = useAuth();
  const { snapshot, loading, error, client, refresh } = useTenantSnapshot(slug);

  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmResetTableId, setConfirmResetTableId] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => !isEmbedded);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinOperator, setPinOperator] = useState<RestaurantMember | null>(null);
  const [signedOutLocked, setSignedOutLocked] = useState(false);
  const [printBillOpen, setPrintBillOpen] = useState(false);

  const prevPendingOrderIdsRef = useRef<Set<string> | null>(null);
  const prevWaiterTableIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const liveClock = new Date(nowMs).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  // Trigger operational audio chimes when genuinely new pending orders or waiter calls arrive
  useEffect(() => {
    if (!snapshot) return;

    const currentPendingIds = new Set(
      snapshot.orders.filter((o) => o.status === "pending_staff").map((o) => o.id)
    );
    const currentWaiterIds = new Set(
      snapshot.tables.filter((t) => t.needs_waiter).map((t) => t.id)
    );

    if (prevPendingOrderIdsRef.current !== null && soundEnabled) {
      const hasNewOrder = Array.from(currentPendingIds).some(
        (id) => !prevPendingOrderIdsRef.current!.has(id)
      );
      if (hasNewOrder) playNewOrderChime();
    }

    if (prevWaiterTableIdsRef.current !== null && soundEnabled) {
      const hasNewWaiter = Array.from(currentWaiterIds).some(
        (id) => !prevWaiterTableIdsRef.current!.has(id)
      );
      if (hasNewWaiter) playWaiterAlert();
    }

    prevPendingOrderIdsRef.current = currentPendingIds;
    prevWaiterTableIdsRef.current = currentWaiterIds;
  }, [snapshot, soundEnabled]);

  const handleToggleSound = () => {
    unlockAudioContext();
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) playNewOrderChime();
      return next;
    });
  };

  const ordersByTable = useMemo(() => {
    const map = new Map<string, Order>();
    if (!snapshot) return map;
    for (const order of snapshot.orders) {
      if (!map.has(order.table_id)) {
        map.set(order.table_id, order);
      } else {
        const existing = map.get(order.table_id)!;
        // Prefer unpaid active orders over paid ones
        if (existing.status === "paid" && order.status !== "paid") {
          map.set(order.table_id, order);
        }
      }
    }
    return map;
  }, [snapshot]);

  const handleStaffSignOut = async () => {
    setPinOperator(null);
    if (user) {
      await signOut();
    }
    setSignedOutLocked(true);
    setPinModalOpen(true);
  };

  // Strict role separation: Kitchen users cannot access Staff Floor
  if (!isEmbedded && user && user.role === "kitchen" && !pinOperator) {
    return (
      <div className="theme-ops flex min-h-screen items-center justify-center bg-[#0D0D0F] p-6 text-center text-[#F5F5F7]">
        <div className="max-w-sm rounded-3xl border border-[#26262C] bg-[#16161A] p-7">
          <ChefHat className="mx-auto h-10 w-10 text-[#F25C2A]" />
          <h1 className="mt-3 text-lg font-extrabold">Kitchen Account Detected</h1>
          <p className="mt-1.5 text-xs text-[#A1A1AA]">
            Your account is assigned to the Kitchen Display System and cannot operate the
            Staff Floor console.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              href={`/${slug}/kitchen`}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F25C2A] px-5 py-2.5 text-xs font-bold text-white shadow-glow-orange"
            >
              Go to Kitchen Display
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => void handleStaffSignOut()}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#26262C] bg-[#0D0D0F] px-4 py-2 text-xs font-semibold text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out &amp; Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Require Staff Sign In / PIN when locked after Sign Out, or in live Supabase mode without authorized session
  const needsStationUnlock =
    !isEmbedded &&
    (signedOutLocked ||
      (authMode === "supabase" &&
        !pinOperator &&
        (!user || (user.role !== "owner" && user.role !== "staff"))));

  const activeOperatorName = pinOperator?.name ?? user?.name ?? "Demo Staff";
  const activeOperatorRole = (pinOperator?.role ?? user?.role ?? "staff").toUpperCase();

  if (loading || !snapshot) {
    return (
      <div className="theme-ops flex min-h-screen items-center justify-center bg-[#0D0D0F] text-sm text-[#A1A1AA]">
        {error ?? "Loading Staff Floor Console..."}
      </div>
    );
  }

  const { restaurant, tables, orders, orderItems, menuItems } = snapshot;
  const sortedTables = [...tables].sort((a, b) => a.table_number - b.table_number);
  const selectedTable: FloorTable | null =
    sortedTables.find((t) => t.id === selectedTableId) ?? sortedTables[0] ?? null;

  const waiterTables = sortedTables.filter((t) => t.needs_waiter);
  const pendingOrders = orders.filter((o) => o.status === "pending_staff");
  const readyOrders = orders.filter((o) => o.status === "ready");
  const activeTablesCount = sortedTables.filter(
    (t) => t.status !== "available" && t.status !== "idle"
  ).length;
  const liveSales = orders.reduce((sum, o) => sum + o.total_amount, 0);

  const selectedOrder = selectedTable ? ordersByTable.get(selectedTable.id) ?? null : null;
  const selectedOrderItems = selectedOrder
    ? orderItems.filter((oi) => oi.order_id === selectedOrder.id)
    : [];

  const handleAcknowledgeWaiter = async (tableId: string) => {
    setBusyId(tableId);
    try {
      await client.acknowledgeWaiterCall(restaurant.id, tableId);
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleSendToKitchen = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await client.sendOrderToKitchen(restaurant.id, orderId);
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkServed = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await client.markOrderServed(restaurant.id, orderId);
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleResetTable = async (tableId: string) => {
    setBusyId(tableId);
    try {
      await client.resetTable(restaurant.id, tableId);
      setConfirmResetTableId(null);
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCashPaid = async (order: Order) => {
    setBusyId(order.id);
    try {
      await client.payOrder({
        restaurant_id: restaurant.id,
        order_id: order.id,
        table_id: order.table_id,
        tip_amount: order.tip_amount,
        total_amount: order.total_amount,
        payment_method: "Cash",
      });
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const style = { "--brand-accent": restaurant.brand_color } as CSSProperties;

  return (
    <div
      data-theme="dark"
      style={style}
      className="theme-ops min-h-screen bg-[#0D0D0F] text-[#F5F5F7]"
    >
      {/* Top Live KPI Bar */}
      <header className="sticky top-0 z-20 border-b border-[#26262C] bg-[#16161A]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-glow-orange"
              style={{ backgroundColor: "var(--brand-accent)" }}
            >
              <Flame className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-extrabold tracking-tight">
                  {restaurant.name} · Floor
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#22C55E]/15 px-2 py-0.5 text-[10px] font-bold text-[#22C55E]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E] animate-pulse-live" />
                  LIVE
                </span>
                <span className="tabular-mono rounded-lg border border-[#26262C] bg-[#0D0D0F] px-2 py-0.5 text-[11px] font-bold text-[#A1A1AA]">
                  {liveClock}
                </span>
              </div>
              {!isEmbedded && (
                <p className="text-[11px] text-[#71717A]">
                  Staff &amp; Floor Operations Console
                </p>
              )}
            </div>
          </div>

          {/* KPI Pills */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5">
              <span className="text-[#71717A]">Active Tables </span>
              <span className="tabular-mono font-bold text-[#F5F5F7]">
                {activeTablesCount} / {sortedTables.length}
              </span>
            </div>
            <div className="rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5">
              <span className="text-[#71717A]">Orders </span>
              <span className="tabular-mono font-bold text-[#F5F5F7]">
                {orders.length}
              </span>
            </div>
            <div className="rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5">
              <span className="text-[#71717A]">Live Sales </span>
              <span className="tabular-mono font-bold text-[#22C55E]">
                {formatMoney(liveSales, restaurant.currency)}
              </span>
            </div>

            {readyOrders.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#22C55E]/15 px-3 py-1.5 font-bold text-[#22C55E]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {readyOrders.length} Ready
              </span>
            )}

            {waiterTables.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#EF4444]/15 px-3 py-1.5 font-bold text-[#EF4444]">
                <BellRing className="h-3.5 w-3.5 animate-bounce" />
                {waiterTables.length} Waiter Alert{waiterTables.length > 1 ? "s" : ""}
              </span>
            )}

            <button
              type="button"
              onClick={handleToggleSound}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition ${
                soundEnabled
                  ? "border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]"
                  : "border-[#26262C] bg-[#0D0D0F] text-[#71717A] hover:text-[#F5F5F7]"
              }`}
              title="Toggle operational alert chimes"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  Sound On
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  Muted
                </>
              )}
            </button>

            {!isEmbedded && (
              <>
                {/* Active Operator Badge + Switch PIN + Sign Out */}
                <button
                  type="button"
                  onClick={() => setPinModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5 font-semibold text-[#F5F5F7] hover:border-[#F25C2A]"
                  title="Switch operator via Email or 4-digit PIN"
                >
                  <UserCheck className="h-3.5 w-3.5 text-[#22C55E]" />
                  <span>{activeOperatorName}</span>
                  <span className="rounded bg-[#F25C2A]/20 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-[#F25C2A]">
                    {activeOperatorRole}
                  </span>
                  <KeyRound className="ml-0.5 h-3 w-3 text-[#71717A]" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleStaffSignOut()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5 font-semibold text-[#A1A1AA] hover:border-[#EF4444]/60 hover:text-[#EF4444]"
                  title="Sign out and lock Staff tablet"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
                <Link
                  href={`/${slug}/kitchen`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5 font-semibold text-[#F5F5F7] hover:border-[#F25C2A]"
                >
                  <ChefHat className="h-3.5 w-3.5 text-[#F25C2A]" />
                  KDS
                </Link>
                {activeOperatorRole === "OWNER" && (
                  <Link
                    href={`/${slug}/admin`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5 font-semibold text-[#A1A1AA] hover:text-[#F5F5F7]"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Admin
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 p-4">
        {/* Urgent Waiter Call Strip */}
        <AnimatePresence>
          {waiterTables.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-2"
            >
              {waiterTables.map((wt) => (
                <div
                  key={wt.id}
                  className="ops-alert-ring flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-[#EF4444]/10 px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EF4444] text-white">
                      <BellRing className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-[#F5F5F7]">
                        Table {wt.table_number} ({wt.label}) needs a waiter!
                      </p>
                      <p className="tabular-mono text-xs font-bold text-[#EF4444]">
                        WAITER · {formatElapsed(wt.waiter_called_at, nowMs)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === wt.id}
                    onClick={() => void handleAcknowledgeWaiter(wt.id)}
                    className="rounded-xl bg-[#EF4444] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#DC2626] disabled:opacity-50"
                  >
                    Acknowledge ✓
                  </button>
                </div>
              ))}
            </motion.section>
          )}
        </AnimatePresence>

        {/* Compact Status Legend */}
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#26262C] bg-[#16161A] px-4 py-2 text-[11px] text-[#A1A1AA]">
          <span className="font-bold uppercase tracking-wider text-[#71717A]">
            Legend:
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#52525B] bg-[#1B1B20]" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#F25C2A]" />
            Pending Approval
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            Cooking / Cash Due
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444] animate-pulse" />
            Waiter Alert
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" />
            Ready / Paid
          </span>
        </div>

        {/* Main 2-Column Operational Grid */}
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Interactive Live Floor Map */}
          <section className="lg:col-span-7">
            <div
              className="relative h-[470px] w-full overflow-auto rounded-3xl border border-[#26262C] bg-[#16161A]"
              style={{
                backgroundImage:
                  "radial-gradient(#26262C 1px, transparent 1px)",
                backgroundSize: "24px 24px",
              }}
            >
              <div className="relative h-full min-w-[620px]">
                {/* Kitchen Landmark */}
                <div className="pointer-events-none absolute inset-x-6 top-3 flex items-center justify-center gap-2 rounded-xl border border-[#26262C] bg-[#0D0D0F]/90 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                  <ChefHat className="h-3.5 w-3.5 text-[#F25C2A]" />
                  Kitchen Pass
                </div>

                {/* Floor Table Nodes */}
                {sortedTables.map((table) => {
                  const tableOrder = ordersByTable.get(table.id) ?? null;
                  const tblOrderItems = tableOrder
                    ? orderItems.filter((oi) => oi.order_id === tableOrder.id)
                    : [];
                  const itemCount = tblOrderItems.reduce((s, i) => s + i.quantity, 0);
                  const guestNames = Array.from(
                    new Set(tblOrderItems.map((i) => i.guest_name).filter(Boolean))
                  );
                  const guestSummary =
                    guestNames.length > 0
                      ? guestNames.slice(0, 2).join(", ")
                      : `${table.capacity} seats`;

                  const isCashPending =
                    tableOrder?.payment_method === "Cash (Pending)" &&
                    tableOrder.status !== "paid";
                  const isPending = tableOrder?.status === "pending_staff";
                  const isCooking = tableOrder?.status === "cooking";
                  const isReady =
                    tableOrder?.status === "ready" ||
                    tableOrder?.status === "served" ||
                    tableOrder?.status === "paid";
                  const isSelected = selectedTable?.id === table.id;

                  const shapeClass =
                    table.shape === "round"
                      ? "h-24 w-24 rounded-full"
                      : table.shape === "rect"
                        ? "h-24 w-36 rounded-2xl"
                        : "h-24 w-28 rounded-2xl";

                  let stateClasses =
                    "border-[#26262C] bg-[#1B1B20] text-[#A1A1AA] hover:border-[#52525B]";
                  if (isCashPending) {
                    stateClasses =
                      "border-amber-400 bg-amber-500/15 text-[#F5F5F7] shadow-glow-orange";
                  } else if (table.needs_waiter) {
                    stateClasses = "ops-alert-ring bg-[#EF4444]/15 text-[#F5F5F7]";
                  } else if (isPending) {
                    stateClasses =
                      "border-[#F25C2A] bg-[#F25C2A]/15 text-[#F5F5F7] shadow-glow-orange";
                  } else if (isCooking) {
                    stateClasses =
                      "border-amber-500/70 bg-amber-500/10 text-[#F5F5F7]";
                  } else if (isReady) {
                    stateClasses =
                      "border-[#22C55E] bg-[#22C55E]/15 text-[#F5F5F7] shadow-glow-ready";
                  }

                  return (
                    <button
                      key={table.id}
                      type="button"
                      onClick={() => {
                        setSelectedTableId(table.id);
                        setConfirmResetTableId(null);
                      }}
                      style={{ left: table.pos_x, top: table.pos_y }}
                      className={`absolute flex flex-col items-center justify-center border-2 p-2 text-center transition ${shapeClass} ${stateClasses} ${
                        isSelected ? "z-10 ring-2 ring-white/80" : ""
                      }`}
                    >
                      <span className="tabular-mono text-sm font-extrabold">
                        T{table.table_number}
                      </span>
                      <span className="max-w-full truncate text-[9px] text-[#A1A1AA]">
                        {guestSummary}
                      </span>

                      {isCashPending && tableOrder ? (
                        <span className="mt-0.5 tabular-mono text-[10px] font-extrabold text-amber-400">
                          CASH · {formatMoney(tableOrder.total_amount, restaurant.currency)}
                        </span>
                      ) : table.needs_waiter ? (
                        <span className="mt-0.5 tabular-mono text-[10px] font-extrabold text-[#EF4444]">
                          WAITER · {formatElapsed(table.waiter_called_at, nowMs)}
                        </span>
                      ) : isPending && tableOrder ? (
                        <span className="mt-0.5 tabular-mono text-[10px] font-bold text-[#F25C2A]">
                          {itemCount}x ·{" "}
                          {formatMoney(tableOrder.total_amount, restaurant.currency)}
                        </span>
                      ) : isCooking && tableOrder ? (
                        <span className="mt-0.5 inline-flex items-center gap-1 tabular-mono text-[10px] font-bold text-amber-400">
                          <Clock className="h-2.5 w-2.5" />
                          {formatElapsed(
                            tableOrder.sent_to_kitchen_at ?? tableOrder.created_at,
                            nowMs
                          )}{" "}
                          · {formatMoney(tableOrder.total_amount, restaurant.currency)}
                        </span>
                      ) : isReady && tableOrder ? (
                        <span className="mt-0.5 tabular-mono text-[10px] font-extrabold uppercase text-[#22C55E]">
                          {tableOrder.status} ·{" "}
                          {formatMoney(tableOrder.total_amount, restaurant.currency)}
                        </span>
                      ) : (
                        <span className="mt-0.5 text-[10px] text-[#71717A]">Idle</span>
                      )}
                    </button>
                  );
                })}

                {/* Entrance Landmark */}
                <div className="pointer-events-none absolute inset-x-16 bottom-3 flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#26262C] bg-[#0D0D0F]/80 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                  <DoorOpen className="h-3.5 w-3.5" />
                  Entrance
                </div>
              </div>
            </div>
          </section>

          {/* Right-Side Live Order & Table Inspector */}
          <section className="flex flex-col gap-4 lg:col-span-5">
            {/* Pending Approval Queue */}
            {pendingOrders.length > 0 && (
              <div className="rounded-3xl border border-[#F25C2A]/50 bg-[#16161A] p-4 shadow-glow-orange">
                <p className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F25C2A]">
                  <Flame className="h-3.5 w-3.5" />
                  Pending Approval ({pendingOrders.length})
                </p>
                <div className="space-y-2">
                  {pendingOrders.map((po) => {
                    const tbl = tables.find((t) => t.id === po.table_id);
                    const count = orderItems
                      .filter((i) => i.order_id === po.id)
                      .reduce((s, i) => s + i.quantity, 0);
                    return (
                      <div
                        key={po.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-[#26262C] bg-[#0D0D0F] p-3"
                      >
                        <button
                          type="button"
                          onClick={() => tbl && setSelectedTableId(tbl.id)}
                          className="text-left"
                        >
                          <p className="text-xs font-extrabold">
                            {tbl ? `T${tbl.table_number} · ${tbl.label}` : "Table"}
                          </p>
                          <p className="tabular-mono text-[11px] text-[#A1A1AA]">
                            {count} items ·{" "}
                            {formatMoney(po.total_amount, restaurant.currency)}
                          </p>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === po.id}
                          onClick={() => void handleSendToKitchen(po.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#F25C2A] px-3 py-2 text-xs font-extrabold text-white transition hover:opacity-95 disabled:opacity-50"
                        >
                          Send to Kitchen
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Selected Table Inspector */}
            <div className="flex-1 rounded-3xl border border-[#26262C] bg-[#16161A] p-5">
              {selectedTable ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2 border-b border-[#26262C] pb-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                        Table Inspector
                      </p>
                      <h2 className="text-lg font-extrabold">{selectedTable.label}</h2>
                      <p className="tabular-mono text-xs text-[#A1A1AA]">
                        T{selectedTable.table_number} · {selectedTable.capacity} seats ·{" "}
                        {selectedTable.status}
                      </p>
                    </div>
                    {selectedOrder && (
                      <span className="rounded-full bg-[#26262C] px-2.5 py-1 text-[10px] font-extrabold uppercase text-[#F5F5F7]">
                        {selectedOrder.status.replace("_", " ")}
                      </span>
                    )}
                  </div>

                  {selectedOrder ? (
                    <>
                      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                        {selectedOrderItems.map((oi) => {
                          const dish = menuItems.find((m) => m.id === oi.menu_item_id);
                          return (
                            <div
                              key={oi.id}
                              className="rounded-xl border border-[#26262C] bg-[#0D0D0F] p-3 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="font-bold">
                                    {oi.quantity}× {dish?.name ?? "Dish"}
                                  </p>
                                  <p className="text-[11px] text-[#A1A1AA]">
                                    Guest: {oi.guest_name} · {oi.size}
                                    {oi.spice_level ? ` · ${oi.spice_level}` : ""}
                                  </p>
                                </div>
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    oi.status === "ready"
                                      ? "bg-[#22C55E]/15 text-[#22C55E]"
                                      : oi.status === "preparing"
                                        ? "bg-amber-500/15 text-amber-400"
                                        : "bg-[#26262C] text-[#A1A1AA]"
                                  }`}
                                >
                                  {oi.status}
                                </span>
                              </div>
                              {dish && dish.allergens.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1">
                                  {dish.allergens.map((alg) => (
                                    <span
                                      key={alg}
                                      className="inline-flex items-center gap-1 rounded bg-[#EF4444]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#EF4444]"
                                    >
                                      <AlertTriangle className="h-2.5 w-2.5" />
                                      {alg}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between rounded-xl bg-[#0D0D0F] px-3.5 py-2.5 text-xs">
                        <span className="text-[#A1A1AA]">Order Total</span>
                        <span className="tabular-mono text-base font-extrabold text-[#22C55E]">
                          {formatMoney(selectedOrder.total_amount, restaurant.currency)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-[#71717A]">
                      <Utensils className="mb-2 h-6 w-6 opacity-40" />
                      No active order on this table.
                    </div>
                  )}

                  {/* Contextual Staff Actions */}
                  <div className="space-y-2 pt-1">
                    {selectedOrder?.payment_method === "Cash (Pending)" &&
                      selectedOrder.status !== "paid" && (
                        <div className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3">
                          <p className="flex items-center gap-1.5 text-xs font-extrabold text-amber-400">
                            <Banknote className="h-4 w-4" />
                            Cash Payment Requested (
                            {formatMoney(selectedOrder.total_amount, restaurant.currency)})
                          </p>
                          <button
                            type="button"
                            disabled={busyId === selectedOrder.id}
                            onClick={() => void handleConfirmCashPaid(selectedOrder)}
                            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#22C55E] py-2.5 text-xs font-extrabold text-[#0D0D0F]"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Confirm Cash Paid ✓
                          </button>
                        </div>
                      )}

                    {selectedOrder && (
                      <button
                        type="button"
                        onClick={() => setPrintBillOpen(true)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#26262C] bg-[#0D0D0F] py-2.5 text-xs font-bold text-[#F5F5F7] hover:border-[#F25C2A]"
                      >
                        <Printer className="h-3.5 w-3.5 text-[#F25C2A]" />
                        Print Bill / Receipt
                      </button>
                    )}

                    {selectedTable.needs_waiter && (
                      <button
                        type="button"
                        disabled={busyId === selectedTable.id}
                        onClick={() => void handleAcknowledgeWaiter(selectedTable.id)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#EF4444] py-2.5 text-xs font-extrabold text-white"
                      >
                        <BellRing className="h-4 w-4" />
                        Acknowledge Waiter Call
                      </button>
                    )}

                    {selectedOrder?.status === "pending_staff" && (
                      <button
                        type="button"
                        disabled={busyId === selectedOrder.id}
                        onClick={() => void handleSendToKitchen(selectedOrder.id)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F25C2A] py-3 text-xs font-extrabold text-white shadow-glow-orange"
                      >
                        Send to Kitchen
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    )}

                    {selectedOrder?.status === "ready" && (
                      <button
                        type="button"
                        disabled={busyId === selectedOrder.id}
                        onClick={() => void handleMarkServed(selectedOrder.id)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#22C55E] py-3 text-xs font-extrabold text-[#0D0D0F]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Mark Served
                      </button>
                    )}

                    {(selectedOrder?.status === "paid" ||
                      (selectedTable.status !== "idle" &&
                        selectedTable.status !== "available")) &&
                      (confirmResetTableId === selectedTable.id ? (
                        <div className="space-y-2 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs">
                          <p className="flex items-center gap-1.5 font-bold text-[#EF4444]">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            Table has an unpaid active order. Clear anyway?
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmResetTableId(null)}
                              className="rounded-lg border border-[#26262C] bg-[#0D0D0F] py-1.5 font-semibold text-[#A1A1AA]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={busyId === selectedTable.id}
                              onClick={() => void handleResetTable(selectedTable.id)}
                              className="rounded-lg bg-[#EF4444] py-1.5 font-extrabold text-white"
                            >
                              Confirm Clear
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === selectedTable.id}
                          onClick={() => {
                            if (selectedOrder && selectedOrder.status !== "paid") {
                              setConfirmResetTableId(selectedTable.id);
                            } else {
                              void handleResetTable(selectedTable.id);
                            }
                          }}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#26262C] bg-[#0D0D0F] py-2.5 text-xs font-semibold text-[#A1A1AA] hover:text-[#F5F5F7]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Clear Table to Idle
                        </button>
                      ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#71717A]">Select a table to inspect.</p>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Thermal 80mm Bill Print Modal */}
      {selectedOrder && (
        <PrintTicket
          open={printBillOpen}
          mode="bill"
          restaurant={restaurant}
          table={selectedTable}
          order={selectedOrder}
          items={selectedOrderItems}
          menuItems={menuItems}
          onClose={() => setPrintBillOpen(false)}
        />
      )}

      {/* Shared Tablet Email Sign In & 4-Digit PIN Unlock */}
      <PinUnlockOverlay
        open={needsStationUnlock || pinModalOpen}
        restaurantName={restaurant.name}
        stationLabel="Staff Floor"
        allowedRoles={["owner", "staff"]}
        canDismiss={!needsStationUnlock}
        onClose={() => setPinModalOpen(false)}
        onVerifyPin={(code) =>
          client.verifyMemberPin(restaurant.id, code, ["owner", "staff"])
        }
        onUnlocked={(member, via) => {
          setPinOperator(via === "pin" ? member : null);
          setSignedOutLocked(false);
          setPinModalOpen(false);
        }}
      />
    </div>
  );
}

export default function StaffDashboardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  return (
    <Suspense
      fallback={
        <div className="theme-ops flex min-h-screen items-center justify-center bg-[#0D0D0F] text-sm text-[#A1A1AA]">
          Loading Staff Floor Console...
        </div>
      }
    >
      <StaffDashboardContent slug={slug} />
    </Suspense>
  );
}
