"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  Flame,
  Gamepad2,
  Gift,
  Lock,
  Receipt,
  Wifi,
  X,
} from "lucide-react";
import { hasFeature } from "@/lib/plans";
import type {
  FloorTable,
  GameSession,
  MenuItem,
  Order,
  OrderItem,
  Restaurant,
} from "@/lib/types";
import { SpiceQuizModal } from "./SpiceQuizModal";

interface LiveOrderTrackerProps {
  restaurant: Restaurant;
  table: FloorTable;
  allTables: FloorTable[];
  guestName: string;
  activeOrder: Order;
  orderItems: OrderItem[];
  menuItems: MenuItem[];
  gameSessions: GameSession[];
  onOpenBill: () => void;
  onStartGameSession: (opponentTableId: string | null) => Promise<GameSession>;
  onSubmitGameScore: (payload: {
    sessionId: string;
    participantKey: string;
    playerName: string;
    score: number;
    streak: number;
    answered: number;
    status: "active" | "completed";
  }) => Promise<void>;
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function LiveOrderTracker({
  restaurant,
  table,
  allTables,
  guestName,
  activeOrder,
  orderItems,
  menuItems,
  gameSessions,
  onOpenBill,
  onStartGameSession,
  onSubmitGameScore,
}: LiveOrderTrackerProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [wifiOpen, setWifiOpen] = useState(false);
  const [copiedWifi, setCopiedWifi] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);

  const startAnchor = activeOrder.sent_to_kitchen_at ?? activeOrder.created_at;

  useEffect(() => {
    const compute = () => {
      const diff = Math.max(
        0,
        Math.floor((Date.now() - new Date(startAnchor).getTime()) / 1000)
      );
      setElapsedSeconds(diff);
    };
    compute();
    const id = setInterval(compute, 1000);
    return () => clearInterval(id);
  }, [startAnchor]);

  const isPending = activeOrder.status === "pending_staff";
  const isCooking = activeOrder.status === "cooking";
  const isReadyOrServed =
    activeOrder.status === "ready" || activeOrder.status === "served";

  // SVG progress ring geometry
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const progress = isReadyOrServed ? 1 : isCooking ? 0.68 : 0.28;
  const strokeDashoffset = circumference * (1 - progress);

  const canWifi = hasFeature(restaurant, "wifiShare") && Boolean(restaurant.wifi_ssid);
  const canRewards = hasFeature(restaurant, "rewards");
  const canGames = hasFeature(restaurant, "spiceQuizGames");

  // Loyalty points: 1 pt per ₹10 or 1 pt per $1
  const pointsEarned =
    restaurant.currency === "₹"
      ? Math.max(1, Math.floor(activeOrder.subtotal / 10))
      : Math.max(1, Math.floor(activeOrder.subtotal));
  const rewardGoal = 100;
  const rewardPct = Math.min(100, Math.round((pointsEarned / rewardGoal) * 100));

  const handleCopyWifi = async () => {
    if (!restaurant.wifi_password) return;
    try {
      await navigator.clipboard.writeText(restaurant.wifi_password);
      setCopiedWifi(true);
      setTimeout(() => setCopiedWifi(false), 2000);
    } catch {
      setCopiedWifi(true);
    }
  };

  return (
    <div className="space-y-5 pb-24">
      {/* Circular Status Tracker Card */}
      <div className="rounded-3xl border border-surface-border bg-surface-card p-6 text-center shadow-card-light">
        <div className="relative mx-auto flex h-36 w-36 items-center justify-center">
          <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140">
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke="var(--surface-border)"
              strokeWidth="10"
            />
            <motion.circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={isReadyOrServed ? "#22C55E" : "var(--brand-accent)"}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              initial={{ strokeDashoffset: circumference }}
              animate={{ strokeDashoffset }}
              transition={{ duration: 0.7, ease: "easeOut" }}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            {isReadyOrServed ? (
              <CheckCircle2 className="h-10 w-10 text-status-live" />
            ) : isCooking ? (
              <>
                <ChefHat className="h-6 w-6 text-brand-accent" />
                <span className="mt-1 tabular-mono text-lg font-extrabold text-ink-primary">
                  {formatElapsed(elapsedSeconds)}
                </span>
              </>
            ) : (
              <motion.div
                animate={{ scale: [1, 1.12, 1] }}
                transition={{ repeat: Infinity, duration: 1.5 }}
                className="flex flex-col items-center"
              >
                <Clock className="h-8 w-8 text-brand-accent" />
              </motion.div>
            )}
          </div>
        </div>

        <h2 className="mt-4 text-lg font-extrabold">
          {isPending && "Pending Staff Approval"}
          {isCooking && "Your food is cooking"}
          {isReadyOrServed &&
            (activeOrder.status === "served"
              ? "Served — Enjoy your meal!"
              : "Order Ready — On its way!")}
        </h2>
        <p className="mt-1 text-xs text-ink-secondary">
          {isPending &&
            "Your waiter has received your table's order and will fire it to the kitchen shortly."}
          {isCooking &&
            "Our kitchen stations are preparing your dishes fresh right now."}
          {isReadyOrServed &&
            "All dishes are prepared. Tap below whenever you're ready to split or pay."}
        </p>

        {/* Itemized Prep Pills */}
        <div className="mt-5 space-y-2 text-left">
          {orderItems.map((oi) => {
            const dish = menuItems.find((m) => m.id === oi.menu_item_id);
            return (
              <div
                key={oi.id}
                className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-bold">
                    {oi.quantity}× {dish?.name ?? "Dish"}
                  </p>
                  <p className="text-[11px] text-ink-secondary">
                    {oi.guest_name} · {oi.size}
                    {oi.spice_level ? ` · ${oi.spice_level}` : ""}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    oi.status === "ready"
                      ? "bg-status-live/15 text-status-live"
                      : oi.status === "preparing"
                        ? "bg-brand-accent-soft text-brand-accent"
                        : "bg-surface-muted text-ink-muted"
                  }`}
                >
                  {oi.status}
                </span>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenBill}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-surface-border bg-surface-canvas py-3 text-xs font-extrabold text-ink-primary transition hover:border-brand-accent"
        >
          <Receipt className="h-4 w-4 text-brand-accent" />
          View Bill &amp; Pay
        </button>
      </div>

      {/* Engagement Hub (3 Interactive Cards) */}
      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
          While You Wait · Engagement Hub
        </p>

        <div className="grid gap-3">
          {/* 1. Wi-Fi Card */}
          {canWifi ? (
            <button
              type="button"
              onClick={() => setWifiOpen(true)}
              className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-card p-4 text-left shadow-card-light transition hover:border-brand-accent"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-accent-soft text-brand-accent">
                  <Wifi className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">Free Guest Wi-Fi</p>
                  <p className="text-xs text-ink-secondary">{restaurant.wifi_ssid}</p>
                </div>
              </div>
              <span className="rounded-lg bg-surface-muted px-2.5 py-1 text-[11px] font-bold text-ink-primary">
                Connect
              </span>
            </button>
          ) : (
            <div className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-card/60 p-4 opacity-60">
              <div className="flex items-center gap-3">
                <Wifi className="h-5 w-5 text-ink-muted" />
                <span className="text-xs font-semibold text-ink-secondary">
                  Guest Wi-Fi Card
                </span>
              </div>
              <Lock className="h-4 w-4 text-ink-muted" />
            </div>
          )}

          {/* 2. Rewards Card */}
          {canRewards && (
            <div className="rounded-2xl border border-surface-border bg-surface-card p-4 shadow-card-light">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-status-live/15 text-status-live">
                    <Gift className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">Table Rewards</p>
                    <p className="text-xs text-ink-secondary">
                      +{pointsEarned} pts earned on this order
                    </p>
                  </div>
                </div>
                <span className="tabular-mono text-xs font-extrabold text-status-live">
                  {pointsEarned} / {rewardGoal} pts
                </span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full bg-status-live transition-all"
                  style={{ width: `${rewardPct}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-ink-muted">
                Reach {rewardGoal} pts to unlock a complimentary dessert or signature drink!
              </p>
            </div>
          )}

          {/* 3. Spice Quiz Games Card */}
          {canGames && (
            <button
              type="button"
              onClick={() => setQuizOpen(true)}
              className="flex items-center justify-between rounded-2xl border border-surface-border bg-surface-card p-4 text-left shadow-card-light transition hover:border-brand-accent"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-accent-soft text-brand-accent">
                  <Gamepad2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-bold">
                    Spice Quiz Challenge
                    <Flame className="h-3.5 w-3.5 text-brand-accent" />
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Play same-table or challenge another table live!
                  </p>
                </div>
              </div>
              <span
                className="rounded-lg px-3 py-1.5 text-[11px] font-bold text-white"
                style={{ backgroundColor: "var(--brand-accent)" }}
              >
                Play
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Wi-Fi Modal */}
      {wifiOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-surface-border bg-surface-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold">
                <Wifi className="h-4 w-4 text-brand-accent" />
                Guest Wi-Fi
              </h3>
              <button
                type="button"
                onClick={() => setWifiOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 rounded-2xl border border-surface-border bg-surface-canvas p-4 text-xs">
              <div>
                <p className="text-ink-muted">Network (SSID)</p>
                <p className="mt-0.5 tabular-mono text-sm font-bold">
                  {restaurant.wifi_ssid}
                </p>
              </div>
              <div>
                <p className="text-ink-muted">Password</p>
                <p className="mt-0.5 tabular-mono text-sm font-bold">
                  {restaurant.wifi_password ?? "No password required"}
                </p>
              </div>
            </div>

            {restaurant.wifi_password && (
              <button
                type="button"
                onClick={() => void handleCopyWifi()}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-bold text-white"
                style={{ backgroundColor: "var(--brand-accent)" }}
              >
                {copiedWifi ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copied ✓
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy Password
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Spice Quiz Modal */}
      <SpiceQuizModal
        open={quizOpen}
        restaurantId={restaurant.id}
        currentTable={table}
        allTables={allTables}
        guestName={guestName}
        gameSessions={gameSessions}
        onClose={() => setQuizOpen(false)}
        onStartSession={onStartGameSession}
        onSubmitScore={onSubmitGameScore}
      />
    </div>
  );
}
