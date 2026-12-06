"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Delete, KeyRound, Lock, LogIn, Mail, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import type { MemberRole, RestaurantMember } from "@/lib/types";

interface PinUnlockOverlayProps {
  open: boolean;
  restaurantName: string;
  stationLabel: "Staff Floor" | "Kitchen KDS";
  allowedRoles: MemberRole[];
  canDismiss?: boolean;
  onClose?: () => void;
  onVerifyPin: (pin: string) => Promise<RestaurantMember | null>;
  onUnlocked: (member: RestaurantMember, via: "pin" | "email") => void;
}

export function PinUnlockOverlay({
  open,
  restaurantName,
  stationLabel,
  allowedRoles,
  canDismiss = false,
  onClose,
  onVerifyPin,
  onUnlocked,
}: PinUnlockOverlayProps) {
  const { signIn, signOut } = useAuth();
  const [mode, setMode] = useState<"email" | "pin">("email");
  const [pin, setPin] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!open || !canDismiss || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, canDismiss, onClose]);

  if (!open) return null;

  const titleLabel =
    stationLabel === "Staff Floor" ? "Staff Sign In" : "Kitchen Sign In";

  const submitPin = async (code: string) => {
    setChecking(true);
    setError(null);
    try {
      const matched = await onVerifyPin(code);
      if (matched) {
        setPin("");
        onUnlocked(matched, "pin");
      } else {
        setError("Invalid or disabled 4-digit PIN for this station.");
        setPin("");
      }
    } finally {
      setChecking(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (checking || pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError(null);
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const handleEmailSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setError(null);
    try {
      const loggedIn = await signIn({ email, password });
      if (!allowedRoles.includes(loggedIn.role)) {
        // Prevent leaving an unauthorized role session active on this tablet
        await signOut();
        setError(
          `This account has role "${loggedIn.role}" and cannot sign in to ${stationLabel}.`
        );
        return;
      }
      setEmail("");
      setPassword("");
      onUnlocked(
        {
          id: loggedIn.id,
          restaurant_id: loggedIn.restaurantId ?? "",
          user_id: loggedIn.id,
          name: loggedIn.name,
          email: loggedIn.email,
          role: loggedIn.role,
          pin_code: null,
          is_active: true,
        },
        "email"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid email or password.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl border border-[#26262C] bg-[#16161A] p-6 text-center text-[#F5F5F7] shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F25C2A]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#F25C2A]">
            <Lock className="h-3 w-3" />
            {titleLabel}
          </span>
          {canDismiss && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-[#71717A] hover:text-[#F5F5F7]"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <h2 className="mt-3 text-lg font-extrabold">{restaurantName}</h2>
        <p className="mt-0.5 text-xs text-[#A1A1AA]">
          Sign in with your station email or 4-digit tablet PIN
        </p>

        {/* Prominent Dual Mode Tabs */}
        <div className="mt-4 grid grid-cols-2 rounded-2xl border border-[#26262C] bg-[#0D0D0F] p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode("email");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 transition ${
              mode === "email"
                ? "bg-[#F25C2A] text-white shadow-glow-orange"
                : "text-[#A1A1AA] hover:text-[#F5F5F7]"
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            Email Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("pin");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 transition ${
              mode === "pin"
                ? "bg-[#F25C2A] text-white shadow-glow-orange"
                : "text-[#A1A1AA] hover:text-[#F5F5F7]"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            4-Digit PIN
          </button>
        </div>

        {error && (
          <p className="mt-3 rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/15 px-3 py-2 text-xs font-semibold text-[#EF4444]">
            {error}
          </p>
        )}

        {mode === "email" ? (
          <form onSubmit={(e) => void handleEmailSignIn(e)} className="mt-4 space-y-3 text-left">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#A1A1AA]">
                Work Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="employee@restaurant.com"
                className="w-full rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3.5 py-2.5 text-xs text-[#F5F5F7] outline-none focus:border-[#F25C2A]"
                autoFocus
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#A1A1AA]">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3.5 py-2.5 text-xs text-[#F5F5F7] outline-none focus:border-[#F25C2A]"
              />
            </div>
            <button
              type="submit"
              disabled={checking}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F25C2A] py-2.5 text-xs font-extrabold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" />
              {checking ? "Signing in..." : titleLabel}
            </button>
          </form>
        ) : (
          <>
            <p className="mt-3 text-xs text-[#A1A1AA]">
              Enter your 4-digit {stationLabel} PIN
            </p>

            {/* 4 PIN Dots */}
            <div className="my-5 flex justify-center gap-3">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={`h-3.5 w-3.5 rounded-full border-2 transition ${
                    pin.length > idx
                      ? "border-[#F25C2A] bg-[#F25C2A]"
                      : "border-[#3F3F46] bg-transparent"
                  }`}
                />
              ))}
            </div>

            {/* Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={checking}
                  onClick={() => handleDigit(d)}
                  className="rounded-2xl border border-[#26262C] bg-[#0D0D0F] py-3 tabular-mono text-lg font-extrabold text-[#F5F5F7] transition hover:border-[#F25C2A] active:scale-95"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPin("");
                  setError(null);
                }}
                className="rounded-2xl border border-[#26262C] bg-[#0D0D0F] py-3 text-xs font-bold text-[#A1A1AA] hover:text-[#F5F5F7]"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={checking}
                onClick={() => handleDigit("0")}
                className="rounded-2xl border border-[#26262C] bg-[#0D0D0F] py-3 tabular-mono text-lg font-extrabold text-[#F5F5F7] transition hover:border-[#F25C2A] active:scale-95"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPin((p) => p.slice(0, -1))}
                className="flex items-center justify-center rounded-2xl border border-[#26262C] bg-[#0D0D0F] py-3 text-[#A1A1AA] hover:text-[#F5F5F7]"
                aria-label="Backspace"
              >
                <Delete className="h-4 w-4" />
              </button>
            </div>
          </>
        )}

        <div className="mt-5 border-t border-[#26262C] pt-3 text-[11px] text-[#71717A]">
          Owner or switching restaurants?{" "}
          <Link href="/auth" className="font-bold text-[#F25C2A] hover:underline">
            Go to /auth
          </Link>
        </div>
      </div>
    </div>
  );
}
