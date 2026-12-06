"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogIn, Mail, Phone, Sparkles, User, X } from "lucide-react";

export interface GuestProfile {
  name: string;
  email: string;
  phone: string;
  marketingOptIn: boolean;
}

interface GuestIdentityModalProps {
  open: boolean;
  restaurantName: string;
  tableLabel: string;
  initialProfile?: Partial<GuestProfile>;
  canDismiss?: boolean;
  onClose?: () => void;
  onConfirm: (profile: GuestProfile) => void;
}

export function GuestIdentityModal({
  open,
  restaurantName,
  tableLabel,
  initialProfile,
  canDismiss = true,
  onClose,
  onConfirm,
}: GuestIdentityModalProps) {
  const [name, setName] = useState(initialProfile?.name ?? "");
  const [email, setEmail] = useState(initialProfile?.email ?? "");
  const [phone, setPhone] = useState(initialProfile?.phone ?? "");
  const [marketingOptIn, setMarketingOptIn] = useState(
    initialProfile?.marketingOptIn ?? true
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(initialProfile?.name ?? "");
    setEmail(initialProfile?.email ?? "");
    setPhone(initialProfile?.phone ?? "");
    setMarketingOptIn(initialProfile?.marketingOptIn ?? true);
    setError(null);
  }, [open, initialProfile]);

  useEffect(() => {
    if (!open || !canDismiss || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, canDismiss, onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim();
    const cleanedEmail = email.trim().toLowerCase();
    const cleanedPhone = phone.trim();

    if (!cleanedName) {
      setError("Please enter your name.");
      return;
    }

    if (!cleanedEmail && !cleanedPhone) {
      setError("Please enter your email or phone number to sign in.");
      return;
    }

    if (cleanedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    setError(null);
    onConfirm({
      name: cleanedName,
      email: cleanedEmail,
      phone: cleanedPhone,
      marketingOptIn,
    });
  };

  const isEditing = Boolean(initialProfile?.name);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4">
          {canDismiss && onClose && (
            <div className="fixed inset-0" onClick={onClose} />
          )}

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className="relative z-10 w-full max-w-md rounded-t-3xl border border-surface-border bg-surface-card p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-6"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-surface-border sm:hidden" />

            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-accent">
                  <Sparkles className="h-3.5 w-3.5" />
                  Guest Sign In · {restaurantName}
                </div>
                <h2 className="mt-1 text-xl font-extrabold text-ink-primary">
                  {isEditing ? "Edit or Switch Guest" : `Sign In to ${tableLabel}`}
                </h2>
              </div>

              {canDismiss && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              No password required — enter your name and email or phone so we recognize
              returning visits, share a live table cart, and send receipts.
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                  Your Name *
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-ink-muted" />
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder='e.g. "Tanish", "Aarav", or "Elena"'
                    className="w-full rounded-2xl border border-surface-border bg-surface-canvas py-2.5 pl-10 pr-4 text-sm font-semibold outline-none focus:border-brand-accent"
                    autoFocus
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-2xl border border-surface-border bg-surface-canvas py-2.5 pl-9 pr-3 text-xs font-medium outline-none focus:border-brand-accent"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                    Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-2xl border border-surface-border bg-surface-canvas py-2.5 pl-9 pr-3 text-xs font-medium outline-none focus:border-brand-accent"
                    />
                  </div>
                </div>
              </div>

              <p className="text-[10px] text-ink-muted">
                Provide at least an email or phone number.
              </p>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-surface-border bg-surface-canvas p-3 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--brand-accent)]"
                />
                <span>
                  Send me special offers, new menu drops &amp; updates from{" "}
                  <strong className="text-ink-primary">{restaurantName}</strong>
                </span>
              </label>

              {error && (
                <p className="rounded-xl bg-status-alert/10 px-3 py-2 text-xs font-semibold text-status-alert">
                  {error}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                {canDismiss && onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-2xl border border-surface-border bg-surface-canvas px-4 py-3.5 text-xs font-bold text-ink-secondary hover:text-ink-primary"
                  >
                    Browse Only
                  </button>
                )}
                <button
                  type="submit"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white shadow-glow-orange transition hover:opacity-95"
                  style={{ backgroundColor: "var(--brand-accent)" }}
                >
                  <LogIn className="h-4 w-4" />
                  {isEditing ? "Save Guest Profile" : `Sign In & Join ${tableLabel}`}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
