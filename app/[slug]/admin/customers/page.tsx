"use client";

import { use, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Download,
  HeartHandshake,
  Mail,
  Megaphone,
  Phone,
  Repeat,
  Search,
  Send,
  Tag,
  Trash2,
  Users,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { getAuthHeaders } from "@/lib/auth/client-token";
import { formatMoney } from "@/lib/store";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { Customer } from "@/lib/types";

export default function AdminCustomersPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { snapshot, loading, client, refresh } = useTenantSnapshot(slug);
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [optInFilter, setOptInFilter] = useState<"all" | "opted-in">("all");

  // Offer Campaign Composer
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);

  if (loading || !snapshot) {
    return (
      <div className="rounded-2xl border border-surface-border bg-surface-card p-12 text-center text-sm text-ink-secondary">
        Loading Customer CRM...
      </div>
    );
  }

  const { restaurant, customers } = snapshot;
  const optedInCustomers = customers.filter((c) => c.marketing_opt_in);
  const optedInWithEmail = optedInCustomers.filter((c) => Boolean(c.email));
  const repeatGuests = customers.filter((c) => c.visit_count > 1);

  const q = search.trim().toLowerCase();
  const visibleCustomers = customers.filter((c) => {
    if (optInFilter === "opted-in" && !c.marketing_opt_in) return false;
    if (!q) return true;
    return `${c.name} ${c.email ?? ""} ${c.phone ?? ""}`.toLowerCase().includes(q);
  });

  const handleExportCsv = () => {
    const rowsToExport = optInFilter === "opted-in" ? optedInCustomers : customers;
    const header = "Name,Email,Phone,Opted In,Visits,Total Spent,Last Visit\n";
    const body = rowsToExport
      .map((c) =>
        [
          `"${c.name.replace(/"/g, '""')}"`,
          c.email ?? "",
          c.phone ?? "",
          c.marketing_opt_in ? "Yes" : "No",
          c.visit_count,
          c.total_spent,
          c.last_visit_at,
        ].join(",")
      )
      .join("\n");

    const blob = new Blob([header + body], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${restaurant.slug}-customers-${optInFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`Exported ${rowsToExport.length} customer contact(s)`);
  };

  const handleDeleteCustomer = async (customer: Customer) => {
    await client.deleteCustomer(restaurant.id, customer.id);
    await refresh();
    toast(`Removed ${customer.name}`, "info");
  };

  const handleSendCampaign = async (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setSending(true);
    setLastResult(null);

    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/campaigns/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          subject: subject.trim(),
          message: message.trim(),
          promoCode: promoCode.trim() || undefined,
          restaurantName: restaurant.name,
          brandColor: restaurant.brand_color,
          slug: restaurant.slug,
          demoRecipientEmails: optedInWithEmail
            .map((c) => c.email)
            .filter((e): e is string => Boolean(e)),
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        mode?: "live" | "preview";
        recipientCount?: number;
        message?: string;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Failed to send offer campaign.");
      }

      const notice =
        data.message ??
        `Offer sent to ${data.recipientCount ?? optedInWithEmail.length} customer(s).`;
      setLastResult(notice);
      toast(notice, data.mode === "preview" ? "info" : "success");
      setSubject("");
      setMessage("");
      setPromoCode("");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Could not send offer campaign",
        "error"
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
            Customer CRM &amp; Offers
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
            Guest Contacts &amp; Promotional Campaigns
          </h1>
          <p className="mt-1 text-xs text-ink-secondary">
            Automatically captured when guests scan your table QR codes — send offers to
            bring them back.
          </p>
        </div>

        <button
          type="button"
          disabled={customers.length === 0}
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-xl border border-surface-border bg-surface-card px-4 py-2.5 text-xs font-bold hover:border-brand-accent disabled:opacity-50"
        >
          <Download className="h-4 w-4 text-brand-accent" />
          Export CSV ({optInFilter === "opted-in" ? optedInCustomers.length : customers.length})
        </button>
      </div>

      {/* 3 KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-surface-border bg-surface-card p-5 shadow-card-light">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span>Total Customers</span>
            <Users className="h-4 w-4 text-brand-accent" />
          </div>
          <p className="mt-2 tabular-mono text-2xl font-extrabold">{customers.length}</p>
          <p className="mt-1 text-[11px] text-ink-muted">Unique guests captured via QR</p>
        </div>

        <div className="rounded-2xl border border-surface-border bg-surface-card p-5 shadow-card-light">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span>Opted-In Contacts</span>
            <HeartHandshake className="h-4 w-4 text-status-live" />
          </div>
          <p className="mt-2 tabular-mono text-2xl font-extrabold text-status-live">
            {optedInCustomers.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {optedInWithEmail.length} reachable by email
          </p>
        </div>

        <div className="rounded-2xl border border-surface-border bg-surface-card p-5 shadow-card-light">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span>Repeat Guests</span>
            <Repeat className="h-4 w-4 text-brand-accent" />
          </div>
          <p className="mt-2 tabular-mono text-2xl font-extrabold">
            {repeatGuests.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            Diners with 2+ recorded visits
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Searchable Customer Table */}
        <section className="space-y-4 rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email, or phone..."
                className="w-full rounded-xl border border-surface-border bg-surface-canvas py-2 pl-8 pr-3 text-xs outline-none focus:border-brand-accent"
              />
            </div>

            <div className="inline-flex rounded-xl border border-surface-border bg-surface-canvas p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setOptInFilter("all")}
                className={`rounded-lg px-3 py-1 transition ${
                  optInFilter === "all"
                    ? "bg-surface-card text-ink-primary shadow-xs"
                    : "text-ink-secondary"
                }`}
              >
                All ({customers.length})
              </button>
              <button
                type="button"
                onClick={() => setOptInFilter("opted-in")}
                className={`rounded-lg px-3 py-1 transition ${
                  optInFilter === "opted-in"
                    ? "bg-surface-card text-status-live shadow-xs"
                    : "text-ink-secondary"
                }`}
              >
                Opted-In ({optedInCustomers.length})
              </button>
            </div>
          </div>

          {visibleCustomers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-surface-border bg-surface-canvas p-10 text-center">
              <Users className="mx-auto h-7 w-7 text-ink-muted opacity-50" />
              <p className="mt-2 text-sm font-bold">No matching customers yet</p>
              <p className="mt-1 text-xs text-ink-secondary">
                When guests join a table via QR code, their contact details appear here
                automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-surface-border text-[11px] uppercase tracking-wider text-ink-muted">
                    <th className="pb-2.5 pr-3 font-bold">Customer</th>
                    <th className="pb-2.5 pr-3 font-bold">Contact</th>
                    <th className="pb-2.5 pr-3 text-right font-bold">Visits</th>
                    <th className="pb-2.5 pr-3 text-right font-bold">Spent</th>
                    <th className="pb-2.5 pr-2 text-center font-bold">Opt-In</th>
                    <th className="pb-2.5 text-right font-bold" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {visibleCustomers.map((c) => (
                    <tr key={c.id} className="hover:bg-surface-canvas/60">
                      <td className="py-3 pr-3">
                        <p className="font-bold text-ink-primary">{c.name}</p>
                        <p className="tabular-mono text-[10px] text-ink-muted">
                          Last: {new Date(c.last_visit_at).toLocaleDateString()}
                        </p>
                      </td>
                      <td className="py-3 pr-3">
                        {c.email && (
                          <p className="flex items-center gap-1 text-[11px] text-ink-primary">
                            <Mail className="h-3 w-3 text-ink-muted" />
                            {c.email}
                          </p>
                        )}
                        {c.phone && (
                          <p className="flex items-center gap-1 tabular-mono text-[11px] text-ink-secondary">
                            <Phone className="h-3 w-3 text-ink-muted" />
                            {c.phone}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-right tabular-mono font-bold">
                        {c.visit_count}
                      </td>
                      <td className="py-3 pr-3 text-right tabular-mono font-bold text-brand-accent">
                        {formatMoney(c.total_spent, restaurant.currency)}
                      </td>
                      <td className="py-3 pr-2 text-center">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            c.marketing_opt_in
                              ? "bg-status-live/15 text-status-live"
                              : "bg-surface-muted text-ink-muted"
                          }`}
                        >
                          {c.marketing_opt_in ? "Yes" : "No"}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteCustomer(c)}
                          className="rounded-lg p-1.5 text-ink-muted hover:text-status-alert"
                          title="Delete contact"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right: Send Offer / Announcement Composer */}
        <form
          onSubmit={(e) => void handleSendCampaign(e)}
          className="space-y-4 rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold">
              <Megaphone className="h-4 w-4 text-brand-accent" />
              Send Offer / Announcement
            </h2>
            <span className="tabular-mono rounded-full bg-status-live/15 px-2.5 py-0.5 text-[10px] font-bold text-status-live">
              {optedInWithEmail.length} recipients
            </span>
          </div>
          <p className="text-xs text-ink-secondary">
            Send a branded HTML offer email to all opted-in guests with email addresses.
          </p>

          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-secondary">
              Email Subject
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Weekend Treat: 20% Off Tandoor Starters!"
              className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-sm outline-none focus:border-brand-accent"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-secondary">
              Offer Message
            </label>
            <textarea
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="We miss seeing you at the table! Show this offer on your next visit for a complimentary dessert or 20% off your bill."
              className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-sm outline-none focus:border-brand-accent"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <Tag className="h-3.5 w-3.5 text-brand-accent" />
              Promo Code / CTA (Optional)
            </label>
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="WELCOME20"
              className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 tabular-mono text-sm font-bold uppercase tracking-wider outline-none focus:border-brand-accent"
            />
          </div>

          {lastResult && (
            <div className="flex items-start gap-2 rounded-xl bg-status-live/10 p-3 text-xs font-semibold text-status-live">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{lastResult}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={sending || optedInWithEmail.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-accent py-3 text-xs font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {sending
              ? "Sending Offer..."
              : `Send to ${optedInWithEmail.length} Opted-In Guest${
                  optedInWithEmail.length === 1 ? "" : "s"
                }`}
          </button>
        </form>
      </div>
    </div>
  );
}
