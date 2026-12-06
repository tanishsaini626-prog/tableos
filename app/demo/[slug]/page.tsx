"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChefHat,
  Flame,
  LayoutGrid,
  RotateCcw,
  Shield,
  Smartphone,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { getDataClient } from "@/lib/store";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { Restaurant } from "@/lib/types";

export default function SplitScreenLiveDemoPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const router = useRouter();
  const { loginAsDemoOwner } = useAuth();
  const { snapshot, client } = useTenantSnapshot(slug);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedTableNum, setSelectedTableNum] = useState<number>(5);
  const [mobilePane, setMobilePane] = useState<"guest" | "staff" | "kitchen">("guest");
  const [frameKey, setFrameKey] = useState(0);

  useEffect(() => {
    void getDataClient().listRestaurants().then(setRestaurants).catch(() => {});
  }, [slug]);

  const tables = snapshot?.tables
    ? [...snapshot.tables].sort((a, b) => a.table_number - b.table_number)
    : [];

  // Ensure selectedTableNum exists in the current tenant
  useEffect(() => {
    if (tables.length > 0 && !tables.some((t) => t.table_number === selectedTableNum)) {
      setSelectedTableNum(tables[0].table_number);
    }
  }, [tables, selectedTableNum]);

  const handleResetDemo = () => {
    client.resetDemoData?.();
    setFrameKey((k) => k + 1);
  };

  const handleOpenAdmin = async () => {
    if (slug === "zaika" || slug === "bella-napoli") {
      await loginAsDemoOwner(slug);
    }
    router.push(`/${slug}/admin`);
  };

  const guestUrl = `/${slug}/table/T${selectedTableNum}`;
  const staffUrl = `/${slug}/staff?embed=1`;
  const kitchenUrl = `/${slug}/kitchen?embed=1`;

  return (
    <div className="theme-ops flex min-h-screen flex-col bg-[#0D0D0F] text-[#F5F5F7]">
      {/* Top Control Bar */}
      <header className="sticky top-0 z-30 border-b border-[#26262C] bg-[#16161A]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Left: Brand & Tenant Switcher */}
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5 text-xs font-semibold text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Landing
            </Link>

            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F25C2A] text-white">
                <Flame className="h-4 w-4" />
              </div>
              <span className="text-sm font-extrabold tracking-tight">
                TableOS Live Studio
              </span>
            </div>

            {/* Tenant Switcher Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {restaurants.map((r) => {
                const active = r.slug === slug;
                const label =
                  r.slug === "zaika"
                    ? "Zaika (₹ · Indian)"
                    : r.slug === "bella-napoli"
                      ? "Bella Napoli ($ · Italian)"
                      : `${r.name} (${r.currency})`;
                return (
                  <Link
                    key={r.id}
                    href={`/demo/${r.slug}`}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? "bg-[#F25C2A] text-white shadow-glow-orange"
                        : "border border-[#26262C] bg-[#0D0D0F] text-[#A1A1AA] hover:text-[#F5F5F7]"
                    }`}
                  >
                    {label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Right: Table Selector + Reset + Admin */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Table Selector for Guest Phone Frame */}
            <div className="flex items-center gap-1 rounded-xl border border-[#26262C] bg-[#0D0D0F] p-1">
              <span className="px-2 text-[10px] font-bold uppercase text-[#71717A]">
                Guest Table
              </span>
              {(tables.length > 0 ? tables.slice(0, 6) : [{ table_number: 1 }]).map((t) => (
                <button
                  key={t.table_number}
                  type="button"
                  onClick={() => setSelectedTableNum(t.table_number)}
                  className={`rounded-lg px-2 py-1 tabular-mono text-xs font-bold transition ${
                    selectedTableNum === t.table_number
                      ? "bg-[#F25C2A] text-white"
                      : "text-[#A1A1AA] hover:text-[#F5F5F7]"
                  }`}
                >
                  T{t.table_number}
                </button>
              ))}
            </div>

            {client.resetDemoData && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#26262C] bg-[#0D0D0F] px-3 py-1.5 text-xs font-semibold text-[#A1A1AA] hover:border-[#F25C2A] hover:text-[#F5F5F7]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Data
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleOpenAdmin()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F25C2A] px-3.5 py-1.5 text-xs font-bold text-white"
            >
              <Shield className="h-3.5 w-3.5" />
              Admin Panel
            </button>
          </div>
        </div>

        {/* Responsive Pane Switcher for < 1280px */}
        <div className="flex border-t border-[#26262C] px-4 py-2 xl:hidden">
          <div className="grid w-full grid-cols-3 gap-2">
            {(
              [
                { id: "guest", label: `Guest Mobile (T${selectedTableNum})`, icon: Smartphone },
                { id: "staff", label: "Staff Floor Map", icon: LayoutGrid },
                { id: "kitchen", label: "Kitchen KDS", icon: ChefHat },
              ] as const
            ).map((pane) => (
              <button
                key={pane.id}
                type="button"
                onClick={() => setMobilePane(pane.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                  mobilePane === pane.id
                    ? "bg-[#F25C2A] text-white"
                    : "border border-[#26262C] bg-[#0D0D0F] text-[#A1A1AA]"
                }`}
              >
                <pane.icon className="h-3.5 w-3.5" />
                {pane.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* 3-Pane Synchronized Viewport */}
      <main className="mx-auto grid w-full max-w-[1800px] flex-1 gap-4 p-4 xl:grid-cols-12">
        {/* Left Pane: Mobile Device Frame (Guest App) */}
        <section
          className={`flex flex-col items-center xl:col-span-3 ${
            mobilePane === "guest" ? "flex" : "hidden xl:flex"
          }`}
        >
          <div className="mb-2 flex w-full items-center justify-between px-1 text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5 text-[#F25C2A]" />
              Guest Mobile · T{selectedTableNum}
            </span>
            <a
              href={guestUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] text-[#71717A] hover:text-[#F5F5F7]"
            >
              Open Tab ↗
            </a>
          </div>

          <div className="flex h-[calc(100vh-128px)] w-full max-w-[390px] flex-col overflow-hidden rounded-[2.4rem] border-[6px] border-[#26262C] bg-[#F8F7F4] shadow-2xl">
            <div className="flex justify-center bg-[#16161A] py-2">
              <div className="h-1.5 w-16 rounded-full bg-[#26262C]" />
            </div>
            <iframe
              key={`guest-${slug}-${selectedTableNum}-${frameKey}`}
              src={guestUrl}
              title="Guest Mobile App"
              className="h-full w-full flex-1 border-0 bg-[#F8F7F4]"
            />
          </div>
        </section>

        {/* Center Pane: Staff Floor Dashboard */}
        <section
          className={`flex flex-col xl:col-span-5 ${
            mobilePane === "staff" ? "flex" : "hidden xl:flex"
          }`}
        >
          <div className="mb-2 flex items-center justify-between px-1 text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
            <span className="inline-flex items-center gap-1.5">
              <LayoutGrid className="h-3.5 w-3.5 text-[#F25C2A]" />
              Staff Floor Dashboard
            </span>
            <a
              href={`/${slug}/staff`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] text-[#71717A] hover:text-[#F5F5F7]"
            >
              Open Tab ↗
            </a>
          </div>
          <div className="h-[calc(100vh-128px)] overflow-hidden rounded-3xl border border-[#26262C] bg-[#0D0D0F] shadow-card-dark">
            <iframe
              key={`staff-${slug}-${frameKey}`}
              src={staffUrl}
              title="Staff Floor Dashboard"
              className="h-full w-full border-0 bg-[#0D0D0F]"
            />
          </div>
        </section>

        {/* Right Pane: Kitchen Display System */}
        <section
          className={`flex flex-col xl:col-span-4 ${
            mobilePane === "kitchen" ? "flex" : "hidden xl:flex"
          }`}
        >
          <div className="mb-2 flex items-center justify-between px-1 text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
            <span className="inline-flex items-center gap-1.5">
              <ChefHat className="h-3.5 w-3.5 text-[#F25C2A]" />
              Multi-Station Kitchen Display
            </span>
            <a
              href={`/${slug}/kitchen`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] text-[#71717A] hover:text-[#F5F5F7]"
            >
              Open Tab ↗
            </a>
          </div>
          <div className="h-[calc(100vh-128px)] overflow-hidden rounded-3xl border border-[#26262C] bg-[#0D0D0F] shadow-card-dark">
            <iframe
              key={`kitchen-${slug}-${frameKey}`}
              src={kitchenUrl}
              title="Kitchen Display System"
              className="h-full w-full border-0 bg-[#0D0D0F]"
            />
          </div>
        </section>
      </main>
    </div>
  );
}
