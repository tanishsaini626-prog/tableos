"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getAppUrl } from "../env";
import { SEED_IDS } from "../store/seed";
import { getSupabaseClient, isSupabaseConfigured } from "../store/supabase";
import type { MemberRole } from "../types";
import type { AuthContextValue, AuthUser, SignInInput, SignUpInput } from "./types";

const AUTH_STORAGE_KEY = "tableos:auth:v1";
const DEMO_USERS_STORAGE_KEY = "tableos:demo-users:v1";

interface StoredDemoUser extends AuthUser {
  password: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getRoleHomePath(role: MemberRole, slug?: string): string {
  if (!slug) {
    return role === "owner" ? "/onboarding" : "/auth";
  }
  if (role === "staff") return `/${slug}/staff`;
  if (role === "kitchen") return `/${slug}/kitchen`;
  return `/${slug}/admin`;
}

function readLocalSession(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function writeLocalSession(user: AuthUser | null): void {
  if (typeof window === "undefined") return;
  try {
    if (user) {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function readDemoUsers(): StoredDemoUser[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DEMO_USERS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredDemoUser[]) : [];
  } catch {
    return [];
  }
}

function writeDemoUsers(users: StoredDemoUser[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEMO_USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Registers a Staff/Kitchen login account in Local Demo Mode so email+password
 * logins work identically without Supabase.
 */
export function registerDemoAccount(input: {
  id?: string;
  name: string;
  email: string;
  password: string;
  role: MemberRole;
  restaurantId: string;
  restaurantSlug: string;
}): void {
  const email = input.email.trim().toLowerCase();
  if (!email) return;
  const users = readDemoUsers().filter((u) => u.email !== email);
  users.push({
    id:
      input.id ??
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `demo-emp-${Date.now()}`),
    email,
    name: input.name.trim() || email.split("@")[0],
    role: input.role,
    restaurantId: input.restaurantId,
    restaurantSlug: input.restaurantSlug,
    password: input.password,
  });
  writeDemoUsers(users);
}

/**
 * Authoritatively resolves a Supabase Auth user's role & tenant slug from Postgres
 * (`restaurant_members` joined with `restaurants`, or `restaurants.owner_id`).
 */
async function resolveSupabaseAuthUser(
  supabase: SupabaseClient,
  sbUser: User
): Promise<{ user: AuthUser; disabled?: boolean }> {
  let role: MemberRole =
    (sbUser.user_metadata?.role as MemberRole | undefined) ?? "owner";
  let restaurantId = sbUser.user_metadata?.restaurant_id as string | undefined;
  let restaurantSlug = sbUser.user_metadata?.restaurant_slug as string | undefined;
  const displayName =
    (sbUser.user_metadata?.full_name as string | undefined) ??
    (sbUser.user_metadata?.name as string | undefined) ??
    sbUser.email?.split("@")[0] ??
    "User";

  // 1. Check authoritative restaurant_members record (with joined restaurant slug)
  const { data: memberRow } = await supabase
    .from("restaurant_members")
    .select("role, is_active, restaurant_id, restaurants(slug)")
    .eq("user_id", sbUser.id)
    .limit(1)
    .maybeSingle();

  if (memberRow) {
    if (memberRow.is_active === false) {
      return {
        disabled: true,
        user: {
          id: sbUser.id,
          email: sbUser.email ?? "",
          name: displayName,
          role: memberRow.role as MemberRole,
          restaurantId: memberRow.restaurant_id as string,
        },
      };
    }
    role = memberRow.role as MemberRole;
    restaurantId = memberRow.restaurant_id as string;
    const joined = memberRow.restaurants as
      | { slug?: string }
      | Array<{ slug?: string }>
      | null;
    const joinedSlug = Array.isArray(joined) ? joined[0]?.slug : joined?.slug;
    if (joinedSlug) restaurantSlug = joinedSlug;
  }

  // 2. Fallback: check direct ownership in restaurants
  if (!restaurantSlug) {
    const { data: owned } = await supabase
      .from("restaurants")
      .select("id, slug")
      .eq("owner_id", sbUser.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (owned) {
      role = "owner";
      restaurantId = owned.id as string;
      restaurantSlug = owned.slug as string;
    }
  }

  return {
    user: {
      id: sbUser.id,
      email: sbUser.email ?? "",
      name: displayName,
      role,
      restaurantId,
      restaurantSlug,
    },
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const mode = isSupabaseConfigured() ? "supabase" : "local-demo";

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setUser(readLocalSession());
      setLoading(false);
      return;
    }

    let active = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const sbUser = data.session?.user;
      if (sbUser) {
        const resolved = await resolveSupabaseAuthUser(supabase, sbUser);
        if (!active) return;
        if (resolved.disabled) {
          await supabase.auth.signOut();
          setUser(null);
        } else {
          setUser(resolved.user);
        }
      }
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const sbUser = session?.user;
      if (sbUser) {
        void resolveSupabaseAuthUser(supabase, sbUser).then((resolved) => {
          if (!active) return;
          if (resolved.disabled) {
            void supabase.auth.signOut();
            setUser(null);
          } else {
            setUser(resolved.user);
          }
        });
      } else {
        setUser(null);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (input: SignInInput): Promise<AuthUser> => {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: input.email.trim(),
        password: input.password,
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? "Sign in failed.");
      }

      const resolved = await resolveSupabaseAuthUser(supabase, data.user);
      if (resolved.disabled) {
        await supabase.auth.signOut();
        throw new Error(
          "Your staff account has been disabled by the restaurant owner."
        );
      }

      setUser(resolved.user);
      return resolved.user;
    }

    const email = input.email.trim().toLowerCase();
    const existing = readDemoUsers().find((u) => u.email === email);
    if (existing && existing.password !== input.password) {
      throw new Error("Incorrect password for this demo account.");
    }

    const demoUser: AuthUser = existing
      ? {
          id: existing.id,
          email: existing.email,
          name: existing.name,
          role: existing.role,
          restaurantId: existing.restaurantId,
          restaurantSlug: existing.restaurantSlug,
        }
      : {
          id:
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `demo-user-${Date.now()}`,
          email,
          name: email.split("@")[0] || "Demo User",
          role: input.role ?? "owner",
          restaurantId: SEED_IDS.zaika.restaurant,
          restaurantSlug: "zaika",
        };

    writeLocalSession(demoUser);
    setUser(demoUser);
    return demoUser;
  }, []);

  const signUp = useCallback(async (input: SignUpInput): Promise<AuthUser> => {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          emailRedirectTo: `${getAppUrl()}/onboarding`,
          data: {
            full_name: input.name,
            name: input.name,
            role: input.role,
          },
        },
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? "Sign up failed.");
      }
      const nextUser: AuthUser = {
        id: data.user.id,
        email: data.user.email ?? input.email,
        name: input.name,
        role: input.role,
      };
      setUser(nextUser);
      return nextUser;
    }

    const email = input.email.trim().toLowerCase();
    const users = readDemoUsers();
    const created: StoredDemoUser = {
      id:
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `demo-user-${Date.now()}`,
      email,
      name: input.name.trim() || email.split("@")[0] || "Owner",
      role: input.role,
      password: input.password,
    };
    const filtered = users.filter((u) => u.email !== email);
    writeDemoUsers([...filtered, created]);

    const sessionUser: AuthUser = {
      id: created.id,
      email: created.email,
      name: created.name,
      role: created.role,
    };
    writeLocalSession(sessionUser);
    setUser(sessionUser);
    return sessionUser;
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    writeLocalSession(null);
    setUser(null);
  }, []);

  const loginAsDemoOwner = useCallback(
    async (slug: "zaika" | "bella-napoli"): Promise<AuthUser> => {
      const demoUser: AuthUser =
        slug === "zaika"
          ? {
              id: SEED_IDS.zaika.owner,
              email: "owner@zaika.demo",
              name: "Chef Vikram (Zaika)",
              role: "owner",
              restaurantId: SEED_IDS.zaika.restaurant,
              restaurantSlug: "zaika",
            }
          : {
              id: SEED_IDS.bellaNapoli.owner,
              email: "owner@bellanapoli.demo",
              name: "Marco Rossi (Bella Napoli)",
              role: "owner",
              restaurantId: SEED_IDS.bellaNapoli.restaurant,
              restaurantSlug: "bella-napoli",
            };

      writeLocalSession(demoUser);
      setUser(demoUser);
      return demoUser;
    },
    []
  );

  const attachRestaurantToUser = useCallback(
    (restaurantId: string, restaurantSlug: string) => {
      const supabase = getSupabaseClient();
      if (supabase) {
        void supabase.auth.updateUser({
          data: {
            restaurant_id: restaurantId,
            restaurant_slug: restaurantSlug,
          },
        });
      }
      setUser((prev) => {
        if (!prev) return prev;
        const next: AuthUser = { ...prev, restaurantId, restaurantSlug };
        writeLocalSession(next);
        return next;
      });
    },
    []
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      mode,
      signIn,
      signUp,
      signOut,
      loginAsDemoOwner,
      attachRestaurantToUser,
    }),
    [
      user,
      loading,
      mode,
      signIn,
      signUp,
      signOut,
      loginAsDemoOwner,
      attachRestaurantToUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}

export function RequireAuth({
  children,
  allowedRoles,
}: {
  children: ReactNode;
  allowedRoles?: MemberRole[];
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const isDisallowedRole = Boolean(
    !loading && user && allowedRoles && !allowedRoles.includes(user.role)
  );

  useEffect(() => {
    if (!loading && !user) {
      const next = encodeURIComponent(pathname || "/onboarding");
      router.replace(`/auth?next=${next}`);
      return;
    }

    if (isDisallowedRole && user) {
      // Redirect staff/kitchen straight to their own station route
      const slugFromPath = pathname?.split("/").filter(Boolean)[0];
      const targetSlug = user.restaurantSlug || slugFromPath;
      router.replace(getRoleHomePath(user.role, targetSlug));
    }
  }, [loading, user, isDisallowedRole, router, pathname]);

  if (loading || !user || isDisallowedRole) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
        {isDisallowedRole ? "Redirecting to your station..." : "Checking session..."}
      </div>
    );
  }

  return <>{children}</>;
}
