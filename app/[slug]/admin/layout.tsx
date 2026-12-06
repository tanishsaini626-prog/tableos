"use client";

import { use, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Building2,
  ChefHat,
  CreditCard,
  ExternalLink,
  Flame,
  LayoutGrid,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Plus,
  QrCode,
  Settings,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { RequireAuth, useAuth } from "@/lib/auth";
import { hasFeature, PLAN_DEFINITIONS } from "@/lib/plans";
import { getDataClient } from "@/lib/store";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { Restaurant } from "@/lib/types";

function AdminShell({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { snapshot, loading } = useTenantSnapshot(slug);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [branchUpgradePrompt, setBranchUpgradePrompt] = useState(false);

  useEffect(() => {
    const client = getDataClient();
    void client.listRestaurants().then(setRestaurants).catch(() => {});
  }, [slug]);

  const restaurant = snapshot?.restaurant;
  const brandColor = restaurant?.brand_color ?? "#F25C2A";
  const canMultiBranch = restaurant ? hasFeature(restaurant, "multiBranch") : false;
  const style = { "--brand-accent": brandColor } as CSSProperties;

  const navItems = [
    { href: `/${slug}/admin`, label: "Overview", icon: BarChart3, exact: true },
    { href: `/${slug}/admin/menu`, label: "Menu Builder", icon: UtensilsCrossed },
    { href: `/${slug}/admin/floor`, label: "Floor & QR Codes", icon: LayoutGrid },
    { href: `/${slug}/admin/customers`, label: "Customers & Offers", icon: Megaphone },
    { href: `/${slug}/admin/team`, label: "Team & PINs", icon: Users },
    { href: `/${slug}/admin/settings`, label: "Settings", icon: Settings },
    { href: `/${slug}/admin/billing`, label: "Billing", icon: CreditCard },
  ];

  const isNavActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* Tenant Header */}
        <div className="border-b border-surface-border p-5">
          <div className="flex items-center justify-between gap-2">
            <Link href="/" className="flex items-center gap-2.5">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: brandColor }}
              >
                <Flame className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold">
                  {restaurant?.name ?? (loading ? "Loading..." : slug)}
                </p>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: brandColor }}
                  />
                  <span className="rounded bg-brand-accent-soft px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand-accent">
                    {restaurant ? PLAN_DEFINITIONS[restaurant.plan_tier].name : "Pro"}
                  </span>
                </div>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1 text-ink-muted hover:text-ink-primary lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Enterprise Multi-Branch Switcher */}
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                <Building2 className="h-3 w-3" />
                Branch Switcher
              </label>
              <button
                type="button"
                onClick={() => {
                  if (canMultiBranch) {
                    router.push("/onboarding?newBranch=1");
                  } else {
                    setBranchUpgradePrompt((v) => !v);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md bg-brand-accent-soft px-2 py-0.5 text-[10px] font-bold text-brand-accent hover:opacity-90"
              >
                {canMultiBranch ? (
                  <Plus className="h-2.5 w-2.5" />
                ) : (
                  <Lock className="h-2.5 w-2.5" />
                )}
                Add Branch
              </button>
            </div>

            {restaurants.length > 0 && (
              <select
                value={slug}
                onChange={(e) => {
                  const nextSlug = e.target.value;
                  const subPath = pathname.replace(`/${slug}/admin`, "") || "";
                  router.push(`/${nextSlug}/admin${subPath}`);
                }}
                className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3 py-2 text-xs font-semibold outline-none focus:border-brand-accent"
              >
                {restaurants.map((r) => (
                  <option key={r.id} value={r.slug}>
                    {r.name} ({r.currency})
                  </option>
                ))}
              </select>
            )}

            {branchUpgradePrompt && !canMultiBranch && (
              <div className="rounded-xl border border-brand-accent/35 bg-brand-accent-soft/60 p-2.5 text-[11px]">
                <p className="font-bold text-ink-primary">Enterprise Feature</p>
                <p className="mt-0.5 text-ink-secondary">
                  Upgrade to Enterprise to create and manage unlimited branches.
                </p>
                <Link
                  href={`/${slug}/admin/billing`}
                  onClick={() => {
                    setBranchUpgradePrompt(false);
                    setMobileOpen(false);
                  }}
                  className="mt-2 inline-block rounded-lg bg-brand-accent px-2.5 py-1 text-[10px] font-bold text-white"
                >
                  Upgrade to Enterprise →
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1 p-3">
          {navItems.map((item) => {
            const active = isNavActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition ${
                  active
                    ? "bg-brand-accent-soft text-brand-accent"
                    : "text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
                }`}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Footer: Quick Launchers + User */}
      <div className="space-y-3 border-t border-surface-border p-4">
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            Quick Launch (New Tab)
          </p>
          <div className="space-y-1.5">
            <a
              href={`/${slug}/table/T1`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl border border-surface-border bg-surface-canvas px-3 py-2 text-xs font-semibold text-ink-primary transition hover:border-brand-accent"
            >
              <span className="inline-flex items-center gap-2">
                <QrCode className="h-3.5 w-3.5 text-brand-accent" />
                Guest View (T1)
              </span>
              <ExternalLink className="h-3 w-3 text-ink-muted" />
            </a>
            <a
              href={`/${slug}/staff`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl border border-surface-border bg-surface-canvas px-3 py-2 text-xs font-semibold text-ink-primary transition hover:border-brand-accent"
            >
              <span className="inline-flex items-center gap-2">
                <LayoutGrid className="h-3.5 w-3.5 text-brand-accent" />
                Staff Floor Map
              </span>
              <ExternalLink className="h-3 w-3 text-ink-muted" />
            </a>
            <a
              href={`/${slug}/kitchen`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl border border-surface-border bg-surface-canvas px-3 py-2 text-xs font-semibold text-ink-primary transition hover:border-brand-accent"
            >
              <span className="inline-flex items-center gap-2">
                <ChefHat className="h-3.5 w-3.5 text-brand-accent" />
                Kitchen Display
              </span>
              <ExternalLink className="h-3 w-3 text-ink-muted" />
            </a>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-surface-muted px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-bold">{user?.name ?? "Owner"}</p>
            <p className="truncate text-[10px] text-ink-muted">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-card hover:text-status-alert"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div style={style} className="flex min-h-screen bg-surface-canvas text-ink-primary">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 border-r border-surface-border bg-surface-card lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 bg-surface-card shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex items-center justify-between border-b border-surface-border bg-surface-card px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-xl border border-surface-border p-2"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold">{restaurant?.name ?? slug}</span>
            <span className="rounded bg-brand-accent-soft px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand-accent">
              {restaurant ? PLAN_DEFINITIONS[restaurant.plan_tier].name : "Pro"}
            </span>
          </div>
          <span
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: brandColor }}
          />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

export default function AdminLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  return (
    <RequireAuth allowedRoles={["owner"]}>
      <ToastProvider>
        <AdminShell slug={slug}>{children}</AdminShell>
      </ToastProvider>
    </RequireAuth>
  );
}
