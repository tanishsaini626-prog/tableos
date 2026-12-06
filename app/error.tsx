"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("TableOS runtime error:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-canvas p-6 text-center text-ink-primary">
      <div className="w-full max-w-md rounded-3xl border border-surface-border bg-surface-card p-8 shadow-card-light">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-status-alert/15 text-status-alert">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold">Something went wrong</h1>
        <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
          {error.message || "An unexpected error occurred while loading this dining workspace."}
        </p>

        <div className="mt-6 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-accent px-4 py-2.5 text-xs font-bold text-white shadow-glow-orange"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try Again
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-surface-border bg-surface-canvas px-4 py-2.5 text-xs font-semibold text-ink-primary"
          >
            <Home className="h-3.5 w-3.5" />
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
