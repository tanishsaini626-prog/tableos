"use client";

import { use, useEffect, useState, type FormEvent } from "react";
import {
  Check,
  ChefHat,
  Copy,
  KeyRound,
  LayoutGrid,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { registerDemoAccount } from "@/lib/auth";
import { getAuthHeaders } from "@/lib/auth/client-token";
import { getAppUrl } from "@/lib/env";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { RestaurantMember } from "@/lib/types";

function generatePin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export default function AdminTeamPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { snapshot, loading, client, refresh } = useTenantSnapshot(slug);
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"staff" | "kitchen">("staff");
  const [pinCode, setPinCode] = useState(() => generatePin());
  const [createEmailLogin, setCreateEmailLogin] = useState(true);
  const [saving, setSaving] = useState(false);

  const [origin, setOrigin] = useState(() => getAppUrl());
  const [copiedLink, setCopiedLink] = useState<"staff" | "kitchen" | null>(null);

  useEffect(() => {
    setOrigin(getAppUrl(window.location.origin));
  }, []);

  if (loading || !snapshot) {
    return (
      <div className="rounded-2xl border border-surface-border bg-surface-card p-12 text-center text-sm text-ink-secondary">
        Loading Team Management...
      </div>
    );
  }

  const { restaurant, members } = snapshot;
  const staffUrl = `${origin}/${restaurant.slug}/staff`;
  const kitchenUrl = `${origin}/${restaurant.slug}/kitchen`;

  const handleCopyLink = async (type: "staff" | "kitchen", url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(type);
      toast(`${type === "staff" ? "Staff Floor" : "Kitchen KDS"} link copied`);
      setTimeout(() => setCopiedLink(null), 2000);
    } catch {
      toast("Could not copy link", "error");
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (pinCode && !/^\d{4}$/.test(pinCode.trim())) {
      toast("PIN must be exactly 4 digits", "error");
      return;
    }

    setSaving(true);
    try {
      if (createEmailLogin) {
        if (!email.trim() || password.length < 6) {
          toast("Provide a valid email and 6+ character password", "error");
          return;
        }

        const authHeaders = await getAuthHeaders();
        const res = await fetch("/api/team/create-account", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders },
          body: JSON.stringify({
            restaurantId: restaurant.id,
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password,
            role,
            pinCode: pinCode.trim() || null,
          }),
        });

        const data = (await res.json()) as {
          ok?: boolean;
          mode?: "live" | "demo";
          error?: string;
        };
        if (!res.ok || !data.ok) {
          throw new Error(data.error ?? "Failed to create staff account.");
        }

        // In Local Demo Mode, persist both the member row and demo login credentials locally
        if (data.mode === "demo") {
          const created = await client.createTeamMember({
            restaurant_id: restaurant.id,
            user_id: `demo-emp-${Date.now()}`,
            name: name.trim(),
            email: email.trim().toLowerCase(),
            role,
            pin_code: pinCode.trim() || null,
            is_active: true,
          });
          registerDemoAccount({
            id: created.user_id ?? created.id,
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password,
            role,
            restaurantId: restaurant.id,
            restaurantSlug: restaurant.slug,
          });
        }

        toast(`Created ${role} login for ${name.trim()} (${email.trim()})`);
      } else {
        await client.createTeamMember({
          restaurant_id: restaurant.id,
          name: name.trim(),
          email: email.trim(),
          role,
          pin_code: pinCode.trim() || null,
          is_active: true,
        });
        toast(`Added PIN-only ${role} member ${name.trim()}`);
      }

      setName("");
      setEmail("");
      setPassword("");
      setPinCode(generatePin());
      await refresh();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to add team member",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (member: RestaurantMember) => {
    const next = !member.is_active;
    await client.updateTeamMember(restaurant.id, member.id, { is_active: next });
    await refresh();
    toast(
      next ? `${member.name} enabled` : `${member.name} disabled`,
      next ? "success" : "info"
    );
  };

  const handleDeleteMember = async (member: RestaurantMember) => {
    await client.deleteTeamMember(restaurant.id, member.id);
    await refresh();
    toast(`Removed ${member.name}`, "info");
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
          Team &amp; Station Logins
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
          Staff &amp; Kitchen Accounts + 4-Digit PINs
        </h1>
        <p className="mt-1 text-xs text-ink-secondary">
          Create dedicated role-isolated Email + Password accounts and 4-digit tablet PINs
          for your Staff Floor and Kitchen KDS teams.
        </p>
      </div>

      {/* Direct Station Links */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-surface-border bg-surface-card p-4 shadow-card-light">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-bold">
              <LayoutGrid className="h-4 w-4 text-brand-accent" />
              Staff Floor Tablet URL
            </p>
            <p className="mt-1 truncate tabular-mono text-[11px] text-ink-muted">
              {staffUrl}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyLink("staff", staffUrl)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-surface-border bg-surface-canvas px-3 py-2 text-xs font-bold hover:border-brand-accent"
          >
            {copiedLink === "staff" ? (
              <>
                <Check className="h-3.5 w-3.5 text-status-live" />
                Copied ✓
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-surface-border bg-surface-card p-4 shadow-card-light">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-bold">
              <ChefHat className="h-4 w-4 text-brand-accent" />
              Kitchen KDS Screen URL
            </p>
            <p className="mt-1 truncate tabular-mono text-[11px] text-ink-muted">
              {kitchenUrl}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyLink("kitchen", kitchenUrl)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-surface-border bg-surface-canvas px-3 py-2 text-xs font-bold hover:border-brand-accent"
          >
            {copiedLink === "kitchen" ? (
              <>
                <Check className="h-3.5 w-3.5 text-status-live" />
                Copied ✓
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Create Staff / Kitchen Account Form */}
        <form
          onSubmit={(e) => void handleAddMember(e)}
          className="space-y-4 rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-brand-accent" />
              <h2 className="text-sm font-extrabold">Create Staff / Kitchen Account</h2>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-secondary">
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Priya Sharma"
              className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-sm outline-none focus:border-brand-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                Station Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as "staff" | "kitchen")}
                className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3 py-2.5 text-sm font-semibold outline-none focus:border-brand-accent"
              >
                <option value="staff">Staff (Floor Only)</option>
                <option value="kitchen">Kitchen (KDS Only)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                4-Digit Tablet PIN
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinCode}
                  onChange={(e) =>
                    setPinCode(e.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                  placeholder="1234"
                  className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3 py-2.5 tabular-mono text-sm font-bold tracking-widest outline-none focus:border-brand-accent"
                />
                <button
                  type="button"
                  onClick={() => setPinCode(generatePin())}
                  className="rounded-xl border border-surface-border bg-surface-canvas px-2.5 text-ink-secondary hover:border-brand-accent hover:text-ink-primary"
                  title="Generate random 4-digit PIN"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-xs font-semibold">
            <input
              type="checkbox"
              checked={createEmailLogin}
              onChange={(e) => setCreateEmailLogin(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand-accent)]"
            />
            Create dedicated Email + Password login account
          </label>

          {createEmailLogin && (
            <div className="space-y-3 rounded-2xl border border-surface-border bg-surface-canvas p-3.5">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-ink-secondary">
                  <Mail className="h-3 w-3 text-brand-accent" />
                  Login Email
                </label>
                <input
                  type="email"
                  required={createEmailLogin}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="priya@restaurant.com"
                  className="w-full rounded-xl border border-surface-border bg-surface-card px-3 py-2 text-sm outline-none focus:border-brand-accent"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-ink-secondary">
                  <Lock className="h-3 w-3 text-brand-accent" />
                  Temporary Password (6+ chars)
                </label>
                <input
                  type="password"
                  required={createEmailLogin}
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-surface-border bg-surface-card px-3 py-2 text-sm outline-none focus:border-brand-accent"
                />
              </div>
              <p className="text-[10px] text-ink-muted">
                Employee can sign in immediately without email confirmation and is locked to{" "}
                <span className="font-bold text-ink-primary">
                  /{restaurant.slug}/{role}
                </span>
                .
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-accent py-3 text-xs font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {saving
              ? "Creating..."
              : createEmailLogin
                ? `Create ${role === "staff" ? "Staff" : "Kitchen"} Account`
                : "Add PIN-Only Member"}
          </button>
        </form>

        {/* Team Roster */}
        <section className="space-y-3 rounded-3xl border border-surface-border bg-surface-card p-6 shadow-card-light lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold">
              <Users className="h-4 w-4 text-brand-accent" />
              Team Roster ({members.length})
            </h2>
          </div>

          {members.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-surface-border bg-surface-canvas p-8 text-center">
              <Users className="mx-auto h-7 w-7 text-ink-muted opacity-50" />
              <p className="mt-2 text-sm font-bold">No team members yet</p>
              <p className="mt-1 text-xs text-ink-secondary">
                Create Staff and Kitchen logins on the left to grant role-separated access.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {members.map((member) => {
                const roleBadgeClass =
                  member.role === "kitchen"
                    ? "bg-amber-500/15 text-amber-600"
                    : member.role === "staff"
                      ? "bg-blue-500/15 text-blue-600"
                      : "bg-brand-accent-soft text-brand-accent";

                return (
                  <div
                    key={member.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-surface-canvas px-4 py-3 transition ${
                      member.is_active
                        ? "border-surface-border"
                        : "border-surface-border opacity-60"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-bold">{member.name}</p>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${roleBadgeClass}`}
                        >
                          <Shield className="h-2.5 w-2.5" />
                          {member.role}
                        </span>
                        {member.user_id && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-status-live/15 px-2 py-0.5 text-[10px] font-bold text-status-live">
                            <Mail className="h-2.5 w-2.5" />
                            Email Login
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-secondary">
                        {member.email || "PIN-only tablet operator"}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {member.pin_code && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-surface-card px-2.5 py-1 tabular-mono text-xs font-extrabold">
                          <KeyRound className="h-3 w-3 text-brand-accent" />
                          {member.pin_code}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleToggleActive(member)}
                        className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                          member.is_active
                            ? "bg-status-live/15 text-status-live"
                            : "bg-surface-muted text-ink-muted"
                        }`}
                      >
                        {member.is_active ? "Active" : "Disabled"}
                      </button>

                      {member.role !== "owner" && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteMember(member)}
                          className="rounded-xl border border-surface-border p-1.5 text-ink-muted hover:border-status-alert hover:text-status-alert"
                          title="Remove member"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
