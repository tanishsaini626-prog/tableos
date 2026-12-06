"use client";

import { useState } from "react";
import Link from "next/link";
import { Delete, KeyRound, Lock, X } from "lucide-react";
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
  canDismiss = false,
  onClose,
  onVerifyPin,
  onUnlocked,
}: PinUnlockOverlayProps) {
  const [pin, setPin] = useState("");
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
        setError("Invalid or disabled 4-digit PIN.");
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xs rounded-3xl border border-[#26262C] bg-[#16161A] p-6 text-center text-[#F5F5F7] shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F25C2A]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#F25C2A]">
            <Lock className="h-3 w-3" />
            {stationLabel} PIN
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

        <div className="mt-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F25C2A]/15 text-[#F25C2A]">
            <KeyRound className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-base font-extrabold">{restaurantName}</h2>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            Enter your 4-digit staff PIN to unlock
          </p>
        </div>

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

        {error && (
          <p className="mb-3 text-xs font-semibold text-[#EF4444]">{error}</p>
        )}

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

        <div className="mt-4 border-t border-[#26262C] pt-3 text-[11px] text-[#71717A]">
          Or{" "}
          <Link href="/auth" className="font-bold text-[#F25C2A] hover:underline">
            sign in with email &amp; password
          </Link>
        </div>
      </div>
    </div>
  );
}
