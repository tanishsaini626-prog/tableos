import Link from "next/link";
import { Flame, Home, Play } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-canvas p-6 text-center text-ink-primary">
      <div className="w-full max-w-md rounded-3xl border border-surface-border bg-surface-card p-8 shadow-card-light">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-accent-soft text-brand-accent">
          <Flame className="h-6 w-6" />
        </div>
        <p className="mt-4 tabular-mono text-xs font-bold uppercase tracking-widest text-brand-accent">
          404 · Page Not Found
        </p>
        <h1 className="mt-1.5 text-2xl font-extrabold">Table or Restaurant Not Found</h1>
        <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
          The page you&apos;re looking for doesn&apos;t exist or may have moved. Try launching our
          live interactive demo or returning to the home page.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/demo/zaika"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-accent px-4 py-2.5 text-xs font-bold text-white shadow-glow-orange"
          >
            <Play className="h-3.5 w-3.5" />
            Launch Live Demo
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-surface-border bg-surface-canvas px-4 py-2.5 text-xs font-semibold text-ink-primary"
          >
            <Home className="h-3.5 w-3.5" />
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
