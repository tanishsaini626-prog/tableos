"use client";

import { useState, type FormEvent } from "react";
import { Delete, KeyRound, Lock, Mail, X } from "lucide-react";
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
  onUnlocked: (member: RestaurantMember) => void;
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
  const { signIn } = useAuth();
  const [mode, setMode] = useState<"pin" | "email">("pin");
  const [pin, setPin] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  if (!open) return null;

  const submitPin = async (code: string) => {
    setChecking(true);
    setError(null);
    try {
      const matched = await onVerifyPin(code);
      if (matched) {
        setPin("");
        onUnlocked(matched);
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
        setError(
          `Signed in as "${loggedIn.role}", which cannot access ${stationLabel}.`
        );
        return;
      }
      onUnlocked({
        id: loggedIn.id,
        restaurant_id: loggedIn.restaurantId ?? "",
        user_id: loggedIn.id,
        name: loggedIn.name,
        email: loggedIn.email,
        role: loggedIn.role,
        pin_code: null,
        is_active: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Email sign-in failed.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xs rounded-3xl border border-[#26262C] bg-[#16161A] p-6 text-center text-[#F5F5F7] shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F25C2A]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#F25C2A]">
            <Lock className="h-3 w-3" />
            {stationLabel} Access
          </span>
          {canDismiss && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-[#71717A] hover:text-[#F5F5F7]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <h2 className="mt-3 text-base font-extrabold">{restaurantName}</h2>

        {/* Mode Toggle: 4-Digit PIN vs Email Login */}
        <div className="mt-4 grid grid-cols-2 rounded-2xl border border-[#26262C] bg-[#0D0D0F] p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode("pin");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-1.5 transition ${
              mode === "pin" ? "bg-[#F25C2A] text-white" : "text-[#A1A1AA]"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            4-Digit PIN
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("email");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-1.5 transition ${
              mode === "email" ? "bg-[#F25C2A] text-white" : "text-[#A1A1AA]"
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            Email Login
          </button>
        </div>

        {error && (
          <p className="mt-3 rounded-xl bg-[#EF4444]/15 px-3 py-2 text-xs font-semibold text-[#EF4444]">
            {error}
          </p>
        )}

        {mode === "pin" ? (
          <>
            <p className="mt-3 text-xs text-[#A1A1AA]">
              Enter your 4-digit tablet PIN to unlock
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
        ) : (
          <form onSubmit={(e) => void handleEmailSignIn(e)} className="mt-4 space-y-3 text-left">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#A1A1AA]">
                {stationLabel} Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="employee@restaurant.com"
                className="w-full rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-2.5 text-xs text-[#F5F5F7] outline-none focus:border-[#F25C2A]"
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
                className="w-full rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-2.5 text-xs text-[#F5F5F7] outline-none focus:border-[#F25C2A]"
              />
            </div>
            <button
              type="submit"
              disabled={checking}
              className="w-full rounded-xl bg-[#F25C2A] py-2.5 text-xs font-extrabold text-white transition hover:opacity-95 disabled:opacity-50"
            >
              {checking ? "Signing in..." : `Sign In to ${stationLabel}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
