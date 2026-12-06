"use client";

import { useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, User } from "lucide-react";

interface GuestIdentityModalProps {
  open: boolean;
  restaurantName: string;
  tableLabel: string;
  initialName?: string;
  canDismiss?: boolean;
  onClose?: () => void;
  onConfirm: (guestName: string) => void;
}

const QUICK_INITIALS = ["A", "R", "S", "M", "K"];

export function GuestIdentityModal({
  open,
  restaurantName,
  tableLabel,
  initialName = "",
  canDismiss = false,
  onClose,
  onConfirm,
}: GuestIdentityModalProps) {
  const [name, setName] = useState(initialName);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
    onConfirm(cleaned);
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
          {canDismiss && onClose && (
            <div className="fixed inset-0" onClick={onClose} />
          )}

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            className="relative z-10 w-full max-w-md rounded-t-3xl border border-surface-border bg-surface-card p-6 shadow-2xl sm:rounded-3xl"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-surface-border sm:hidden" />

            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-accent">
              <Sparkles className="h-3.5 w-3.5" />
              Welcome to {restaurantName}
            </div>
            <h2 className="mt-1.5 text-xl font-extrabold text-ink-primary">
              Who&apos;s dining at {tableLabel}?
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Enter your name or initial so everyone at the table shares one live cart and
              clean itemized split bill.
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-ink-muted" />
                <input
                  type="text"
                  required
                  maxLength={20}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder='e.g. "Tanish", "A", or "R"'
                  className="w-full rounded-2xl border border-surface-border bg-surface-canvas py-3 pl-10 pr-4 text-sm font-semibold outline-none focus:border-brand-accent"
                  autoFocus
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-ink-muted">Quick pick:</span>
                {QUICK_INITIALS.map((init) => (
                  <button
                    key={init}
                    type="button"
                    onClick={() => onConfirm(init)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-surface-border bg-surface-canvas text-xs font-bold text-ink-primary transition hover:border-brand-accent hover:text-brand-accent"
                  >
                    {init}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={!name.trim()}
                className="w-full rounded-2xl py-3.5 text-sm font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-50"
                style={{ backgroundColor: "var(--brand-accent)" }}
              >
                Join {tableLabel} &amp; Browse Menu
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
