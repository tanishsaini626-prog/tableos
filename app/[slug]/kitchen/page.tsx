"use client";

import { Suspense, use, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  History,
  KeyRound,
  LayoutGrid,
  LogOut,
  Printer,
  UserCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { PinUnlockOverlay } from "@/components/ops/PinUnlockOverlay";
import { PrintTicket } from "@/components/ops/PrintTicket";
import { playKitchenTicketChime, unlockAudioContext } from "@/lib/audio";
import { useAuth } from "@/lib/auth";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { Order, OrderItem, OrderItemStatus, RestaurantMember } from "@/lib/types";

interface StationTicket {
  key: string;
  order: Order;
  stationId: string | null;
  stationName: string;
  tableNumber: number;
  tableLabel: string;
  guestNames: string[];
  items: OrderItem[];
  sentAt: string;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function KitchenDisplayContent({ slug }: { slug: string }) {
  const searchParams = useSearchParams();
  const isEmbedded = searchParams.get("embed") === "1";

  const { user, mode: authMode, signOut } = useAuth();
  const { snapshot, loading, error, client, refresh } = useTenantSnapshot(slug);

  const [selectedStationId, setSelectedStationId] = useState<string>("all");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyTicket, setBusyTicket] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => !isEmbedded);
  const [recentOpen, setRecentOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinOperator, setPinOperator] = useState<RestaurantMember | null>(null);
  const [signedOutLocked, setSignedOutLocked] = useState(false);
  const [printKotTicket, setPrintKotTicket] = useState<StationTicket | null>(null);

  // Optimistic states for instant kitchen response
  const [optimisticItems, setOptimisticItems] = useState<Record<string, OrderItemStatus>>({});
  const [optimisticBumped, setOptimisticBumped] = useState<Set<string>>(new Set());

  const prevTicketKeysRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const liveClock = new Date(nowMs).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  // Group active ("cooking") order_items by (order_id, station_id) sorted oldest-first
  const { ticketsByStation, completedTickets } = useMemo(() => {
    const activeMap = new Map<string, StationTicket[]>();
    const recentList: StationTicket[] = [];
    if (!snapshot) return { ticketsByStation: activeMap, completedTickets: recentList };

    const stationNameMap = new Map(snapshot.stations.map((s) => [s.id, s.name]));

    const sortedOrders = [...snapshot.orders].sort(
      (a, b) =>
        new Date(a.sent_to_kitchen_at ?? a.created_at).getTime() -
        new Date(b.sent_to_kitchen_at ?? b.created_at).getTime()
    );

    for (const order of sortedOrders) {
      const table = snapshot.tables.find((t) => t.id === order.table_id);
      const orderItems = snapshot.orderItems.filter((oi) => oi.order_id === order.id);

      const stationBuckets = new Map<string, OrderItem[]>();
      for (const item of orderItems) {
        const key = item.station_id ?? "unassigned";
        const arr = stationBuckets.get(key) ?? [];
        arr.push(item);
        stationBuckets.set(key, arr);
      }

      for (const [stKey, items] of stationBuckets.entries()) {
        const ticketKey = `${order.id}::${stKey}`;
        const allItemsReady = items.every(
          (i) => (optimisticItems[i.id] ?? i.status) === "ready"
        );
        const ticket: StationTicket = {
          key: ticketKey,
          order,
          stationId: stKey === "unassigned" ? null : stKey,
          stationName:
            stKey === "unassigned" ? "General" : stationNameMap.get(stKey) ?? "Station",
          tableNumber: table?.table_number ?? 0,
          tableLabel: table?.label ?? "Table",
          guestNames: Array.from(new Set(items.map((i) => i.guest_name).filter(Boolean))),
          items,
          sentAt: order.sent_to_kitchen_at ?? order.created_at,
        };

        if (
          order.status === "cooking" &&
          !allItemsReady &&
          !optimisticBumped.has(ticketKey)
        ) {
          const list = activeMap.get(stKey) ?? [];
          list.push(ticket);
          activeMap.set(stKey, list);
        } else if (
          order.status === "ready" ||
          order.status === "served" ||
          (order.status === "cooking" && (allItemsReady || optimisticBumped.has(ticketKey)))
        ) {
          recentList.push(ticket);
        }
      }
    }

    recentList.sort(
      (a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime()
    );

    return {
      ticketsByStation: activeMap,
      completedTickets: recentList.slice(0, 8),
    };
  }, [snapshot, optimisticItems, optimisticBumped]);

  // Play kitchen pass bell when a new ticket lands on any station
  useEffect(() => {
    const currentKeys = new Set<string>();
    ticketsByStation.forEach((list) => {
      list.forEach((t) => currentKeys.add(t.key));
    });

    if (prevTicketKeysRef.current !== null && soundEnabled) {
      const hasNew = Array.from(currentKeys).some(
        (key) => !prevTicketKeysRef.current!.has(key)
      );
      if (hasNew) playKitchenTicketChime();
    }

    prevTicketKeysRef.current = currentKeys;
  }, [ticketsByStation, soundEnabled]);

  const handleToggleSound = () => {
    unlockAudioContext();
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) playKitchenTicketChime();
      return next;
    });
  };

  const handleKitchenSignOut = async () => {
    setPinOperator(null);
    if (user) {
      await signOut();
    }
    setSignedOutLocked(true);
    setPinModalOpen(true);
  };

  // Strict role separation: Staff users cannot access Kitchen KDS
  if (!isEmbedded && user && user.role === "staff" && !pinOperator) {
    return (
      <div className="theme-ops flex min-h-screen items-center justify-center bg-[#0D0D0F] p-6 text-center text-[#F5F5F7]">
        <div className="max-w-sm rounded-3xl border border-[#26262C] bg-[#16161A] p-7">
          <LayoutGrid className="mx-auto h-10 w-10 text-[#F25C2A]" />
          <h1 className="mt-3 text-lg font-extrabold">Staff Floor Account Detected</h1>
          <p className="mt-1.5 text-xs text-[#A1A1AA]">
            Your account is assigned to the Staff Floor console and cannot operate the
            Kitchen Display System.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              href={`/${slug}/staff`}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F25C2A] px-5 py-2.5 text-xs font-bold text-white shadow-glow-orange"
            >
              Go to Staff Floor Map →
            </Link>
            <button
              type="button"
              onClick={() => void handleKitchenSignOut()}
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

  const needsStationUnlock =
    !isEmbedded &&
    (signedOutLocked ||
      (authMode === "supabase" &&
        !pinOperator &&
        (!user || (user.role !== "owner" && user.role !== "kitchen"))));

  const activeOperatorName = pinOperator?.name ?? user?.name ?? "Demo Chef";
  const activeOperatorRole = (pinOperator?.role ?? user?.role ?? "kitchen").toUpperCase();

  if (loading || !snapshot) {
    return (
      <div className="theme-ops flex min-h-screen items-center justify-center bg-[#0D0D0F] text-sm text-[#A1A1AA]">
        {error ?? "Loading Kitchen Display System..."}
      </div>
    );
  }

  const { restaurant, stations, menuItems } = snapshot;
  const sortedStations = [...stations].sort((a, b) => a.sort_order - b.sort_order);
  const visibleStations =
    selectedStationId === "all"
      ? sortedStations
      : sortedStations.filter((s) => s.id === selectedStationId);

  const totalActiveTickets = Array.from(ticketsByStation.values()).reduce(
    (sum, arr) => sum + arr.length,
    0
  );

  const handleToggleItem = async (item: OrderItem) => {
    const currentStatus = optimisticItems[item.id] ?? item.status;
    const nextStatus: OrderItemStatus = currentStatus === "ready" ? "preparing" : "ready";

    // Optimistic update for instant feedback
    setOptimisticItems((prev) => ({ ...prev, [item.id]: nextStatus }));
    try {
      await client.toggleOrderItemStatus(restaurant.id, item.id, nextStatus);
      await refresh();
    } finally {
      setOptimisticItems((prev) => {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      });
    }
  };

  const handleMarkStationReady = async (ticket: StationTicket) => {
    setBusyTicket(ticket.key);
    setOptimisticBumped((prev) => new Set(prev).add(ticket.key));
    try {
      await client.markStationTicketReady(
        restaurant.id,
        ticket.order.id,
        ticket.stationId
      );
      await refresh();
    } catch {
      setOptimisticBumped((prev) => {
        const next = new Set(prev);
        next.delete(ticket.key);
        return next;
      });
    } finally {
      setBusyTicket(null);
    }
  };

  const style = { "--brand-accent": restaurant.brand_color } as CSSProperties;

  return (
    <div
      data-theme="dark"
      style={style}
      className="theme-ops min-h-screen bg-[#0D0D0F] text-[#F5F5F7]"
    >
      {/* Top KDS Header */}
      <header className="sticky top-0 z-20 border-b border-[#26262C] bg-[#16161A]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: "var(--brand-accent)" }}
            >
              <ChefHat className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight">
                {restaurant.name} · Kitchen Display
              </h1>
              <p className="tabular-mono text-[11px] text-[#A1A1AA]">
                {totalActiveTickets} active ticket{totalActiveTickets === 1 ? "" : "s"} ·{" "}
                {liveClock}
              </p>
            </div>
          </div>

          {/* Station Filter Pills + Recently Completed + Sound + Staff Link */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedStationId("all")}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                selectedStationId === "all"
                  ? "bg-[#F25C2A] text-white"
                  : "border border-[#26262C] bg-[#0D0D0F] text-[#A1A1AA] hover:text-[#F5F5F7]"
              }`}
            >
              All Stations
            </button>
            {sortedStations.map((st) => {
              const count = (ticketsByStation.get(st.id) ?? []).length;
              const active = selectedStationId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedStationId(st.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-[#F25C2A] text-white"
                      : "border border-[#26262C] bg-[#0D0D0F] text-[#A1A1AA] hover:text-[#F5F5F7]"
                  }`}
                >
                  {st.name}
                  {count > 0 && (
                    <span className="ml-1.5 tabular-mono rounded bg-black/30 px-1.5 py-0.5 text-[10px]">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setRecentOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                recentOpen
                  ? "border-[#22C55E]/50 bg-[#22C55E]/15 text-[#22C55E]"
                  : "border-[#26262C] bg-[#0D0D0F] text-[#A1A1AA] hover:text-[#F5F5F7]"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Recent ({completedTickets.length})
              {recentOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                soundEnabled
                  ? "border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]"
                  : "border-[#26262C] bg-[#0D0D0F] text-[#71717A] hover:text-[#F5F5F7]"
              }`}
              title="Toggle kitchen bell alerts"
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
                <button
                  type="button"
                  onClick={() => setPinModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5 text-xs font-semibold text-[#F5F5F7] hover:border-[#F25C2A]"
                  title="Switch kitchen operator via Email or 4-digit PIN"
                >
                  <UserCheck className="h-3.5 w-3.5 text-[#22C55E]" />
                  <span>{activeOperatorName}</span>
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-amber-400">
                    {activeOperatorRole}
                  </span>
                  <KeyRound className="ml-0.5 h-3 w-3 text-[#71717A]" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleKitchenSignOut()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5 text-xs font-semibold text-[#A1A1AA] hover:border-[#EF4444]/60 hover:text-[#EF4444]"
                  title="Sign out and lock Kitchen KDS"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
                {activeOperatorRole === "OWNER" && (
                  <Link
                    href={`/${slug}/staff`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5 text-xs font-semibold text-[#F5F5F7] hover:border-[#F25C2A]"
                  >
                    <LayoutGrid className="h-3.5 w-3.5 text-[#F25C2A]" />
                    Floor Map
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      {/* Collapsible Recently Completed Recall Drawer */}
      <AnimatePresence>
        {recentOpen && (
          <motion.section
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-b border-[#26262C] bg-[#16161A]"
          >
            <div className="mx-auto max-w-7xl px-4 py-4">
              <p className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#22C55E]">
                <History className="h-3.5 w-3.5" />
                Recently Completed Tickets ({completedTickets.length})
              </p>
              {completedTickets.length === 0 ? (
                <p className="text-xs text-[#71717A]">
                  No tickets bumped yet in this session.
                </p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {completedTickets.map((ct) => (
                    <div
                      key={`recent-${ct.key}`}
                      className="rounded-2xl border border-[#22C55E]/25 bg-[#0D0D0F] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="tabular-mono font-extrabold text-[#F5F5F7]">
                          T{ct.tableNumber} · {ct.stationName}
                        </span>
                        <span className="rounded bg-[#22C55E]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#22C55E]">
                          Done
                        </span>
                      </div>
                      <ul className="mt-2 space-y-0.5 text-[11px] text-[#A1A1AA]">
                        {ct.items.map((item) => {
                          const dish = menuItems.find((m) => m.id === item.menu_item_id);
                          return (
                            <li key={item.id} className="truncate">
                              {item.quantity}× {dish?.name ?? "Dish"} ({item.guest_name})
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Multi-Station Columns */}
      <main className="mx-auto max-w-7xl p-4">
        <div
          className={`grid gap-4 ${
            visibleStations.length === 1
              ? "grid-cols-1"
              : visibleStations.length === 2
                ? "md:grid-cols-2"
                : "md:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {visibleStations.map((station) => {
            const tickets = ticketsByStation.get(station.id) ?? [];

            return (
              <section
                key={station.id}
                className="flex flex-col rounded-3xl border border-[#26262C] bg-[#16161A] p-4"
              >
                {/* Station Header */}
                <div className="mb-4 flex items-center justify-between border-b border-[#26262C] pb-3">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-[#F25C2A]" />
                    <h2 className="text-xs font-extrabold uppercase tracking-widest">
                      {station.name}
                    </h2>
                  </div>
                  <span className="tabular-mono rounded-lg bg-[#0D0D0F] px-2.5 py-1 text-xs font-bold text-[#A1A1AA]">
                    {tickets.length} open
                  </span>
                </div>

                {/* Tickets List */}
                <div className="space-y-3">
                  <AnimatePresence>
                    {tickets.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#26262C] py-12 text-center text-xs text-[#71717A]">
                        <CheckCircle2 className="mb-2 h-6 w-6 text-[#22C55E]/50" />
                        All caught up on {station.name}!
                      </div>
                    ) : (
                      tickets.map((ticket) => {
                        const elapsedSecs = Math.max(
                          0,
                          Math.floor((nowMs - new Date(ticket.sentAt).getTime()) / 1000)
                        );
                        const mins = elapsedSecs / 60;
                        const timerColor =
                          mins >= 15
                            ? "bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/50 animate-pulse"
                            : mins >= 10
                              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                              : "bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/30";

                        // Aggregate unique allergens across all items in this ticket
                        const ticketAllergens = Array.from(
                          new Set(
                            ticket.items.flatMap((i) => {
                              const d = menuItems.find((m) => m.id === i.menu_item_id);
                              return d?.allergens ?? [];
                            })
                          )
                        );

                        return (
                          <motion.div
                            key={ticket.key}
                            layout
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.94, y: -10 }}
                            className={`rounded-2xl border bg-[#0D0D0F] p-4 ${
                              mins >= 15 ? "ops-alert-ring" : "border-[#26262C]"
                            }`}
                          >
                            {/* Ticket Header: Large Table Number + Guest Source + Large SLA Timer */}
                            <div className="flex items-start justify-between gap-2 border-b border-[#26262C] pb-3">
                              <div>
                                <div className="flex items-baseline gap-2">
                                  <span className="tabular-mono text-2xl font-black text-[#F5F5F7]">
                                    T{ticket.tableNumber}
                                  </span>
                                  <span className="text-[11px] font-semibold text-[#A1A1AA]">
                                    {ticket.guestNames.length > 0
                                      ? ticket.guestNames.join(", ")
                                      : ticket.tableLabel}
                                  </span>
                                </div>
                              </div>

                              <span
                                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 tabular-mono text-base font-black ${timerColor}`}
                              >
                                <Clock className="h-3.5 w-3.5" />
                                {formatTimer(elapsedSecs)}
                              </span>
                            </div>

                            {/* High-Contrast Allergen Callout Box */}
                            {ticketAllergens.length > 0 && (
                              <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/15 px-3 py-2 text-[11px] font-extrabold text-[#FCA5A5]">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#EF4444]" />
                                <span className="uppercase tracking-wider text-[#EF4444]">
                                  Allergens:
                                </span>
                                <span>{ticketAllergens.join(" · ")}</span>
                              </div>
                            )}

                            {/* Line Items (Tap to strike off with optimistic feedback) */}
                            <div className="my-3 space-y-2">
                              {ticket.items.map((item) => {
                                const dish = menuItems.find(
                                  (m) => m.id === item.menu_item_id
                                );
                                const effectiveStatus =
                                  optimisticItems[item.id] ?? item.status;
                                const isDone = effectiveStatus === "ready";

                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => void handleToggleItem(item)}
                                    className={`w-full rounded-xl border p-2.5 text-left transition ${
                                      isDone
                                        ? "border-[#22C55E]/35 bg-[#22C55E]/10 opacity-75"
                                        : "border-[#26262C] bg-[#16161A] hover:border-[#F25C2A]"
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-start gap-2.5">
                                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#26262C] tabular-mono text-xs font-black text-[#F5F5F7]">
                                          {item.quantity}
                                        </span>
                                        <div>
                                          <p
                                            className={`text-sm font-bold ${
                                              isDone
                                                ? "line-through text-[#22C55E]"
                                                : "text-[#F5F5F7]"
                                            }`}
                                          >
                                            {dish?.name ?? "Dish"}
                                          </p>
                                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                                            <span className="rounded bg-[#26262C] px-1.5 py-0.5 font-semibold uppercase text-[#A1A1AA]">
                                              {item.size}
                                            </span>
                                            {item.spice_level && (
                                              <span className="rounded bg-[#F25C2A]/20 px-1.5 py-0.5 font-extrabold text-[#F25C2A]">
                                                {item.spice_level}
                                              </span>
                                            )}
                                            <span className="text-[#71717A]">
                                              {item.guest_name}
                                            </span>
                                          </div>
                                        </div>
                                      </div>

                                      {isDone && (
                                        <Check className="h-4 w-4 shrink-0 text-[#22C55E]" />
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>

                            {/* Ticket Actions: Print KOT + Mark Ready */}
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setPrintKotTicket(ticket)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#26262C] bg-[#16161A] px-3 py-3 text-xs font-bold text-[#A1A1AA] hover:border-[#F25C2A] hover:text-[#F5F5F7]"
                                title="Print 80mm Thermal KOT"
                              >
                                <Printer className="h-4 w-4" />
                                KOT
                              </button>
                              <button
                                type="button"
                                disabled={busyTicket === ticket.key}
                                onClick={() => void handleMarkStationReady(ticket)}
                                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#22C55E] py-3 text-xs font-extrabold text-[#0D0D0F] shadow-glow-ready transition hover:bg-[#16A34A] hover:text-white disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                {busyTicket === ticket.key
                                  ? "Bumping..."
                                  : "Mark Ready ✓"}
                              </button>
                            </div>
                          </motion.div>
                        );
                      })
                    )}
                  </AnimatePresence>
                </div>
              </section>
            );
          })}
        </div>
      </main>

      {/* Thermal 80mm KOT Print Modal */}
      {printKotTicket && (
        <PrintTicket
          open={Boolean(printKotTicket)}
          mode="kot"
          restaurant={restaurant}
          table={
            snapshot.tables.find((t) => t.id === printKotTicket.order.table_id) ?? null
          }
          order={printKotTicket.order}
          items={printKotTicket.items}
          menuItems={menuItems}
          stationName={printKotTicket.stationName}
          onClose={() => setPrintKotTicket(null)}
        />
      )}

      {/* Shared Tablet Email Sign In & 4-Digit PIN Unlock */}
      <PinUnlockOverlay
        open={needsStationUnlock || pinModalOpen}
        restaurantName={restaurant.name}
        stationLabel="Kitchen KDS"
        allowedRoles={["owner", "kitchen"]}
        canDismiss={!needsStationUnlock}
        onClose={() => setPinModalOpen(false)}
        onVerifyPin={(code) =>
          client.verifyMemberPin(restaurant.id, code, ["owner", "kitchen"])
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

export default function KitchenDisplayPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  return (
    <Suspense
      fallback={
        <div className="theme-ops flex min-h-screen items-center justify-center bg-[#0D0D0F] text-sm text-[#A1A1AA]">
          Loading Kitchen Display System...
        </div>
      }
    >
      <KitchenDisplayContent slug={slug} />
    </Suspense>
  );
}
