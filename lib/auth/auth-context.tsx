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
import { getAppUrl } from "../env";
import { getSupabaseClient, isSupabaseConfigured } from "../store/supabase";
import { SEED_IDS } from "../store/seed";
import type { MemberRole } from "../types";
import type { AuthContextValue, AuthUser, SignInInput, SignUpInput } from "./types";

const AUTH_STORAGE_KEY = "tableos:auth:v1";
const DEMO_USERS_STORAGE_KEY = "tableos:demo-users:v1";

interface StoredDemoUser extends AuthUser {
  password: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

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
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const sbUser = data.session?.user;
      if (sbUser) {
        setUser({
          id: sbUser.id,
          email: sbUser.email ?? "",
          name: (sbUser.user_metadata?.name as string | undefined) ?? "Owner",
          role: (sbUser.user_metadata?.role as MemberRole | undefined) ?? "owner",
          restaurantId: sbUser.user_metadata?.restaurant_id as string | undefined,
          restaurantSlug: sbUser.user_metadata?.restaurant_slug as string | undefined,
        });
      }
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const sbUser = session?.user;
      if (sbUser) {
        setUser({
          id: sbUser.id,
          email: sbUser.email ?? "",
          name: (sbUser.user_metadata?.name as string | undefined) ?? "Owner",
          role: (sbUser.user_metadata?.role as MemberRole | undefined) ?? "owner",
          restaurantId: sbUser.user_metadata?.restaurant_id as string | undefined,
          restaurantSlug: sbUser.user_metadata?.restaurant_slug as string | undefined,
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
        email: input.email,
        password: input.password,
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? "Sign in failed.");
      }

      let restaurantId = data.user.user_metadata?.restaurant_id as string | undefined;
      let restaurantSlug = data.user.user_metadata?.restaurant_slug as string | undefined;

      // Resolve owned or member restaurant from DB if metadata hasn't been stamped yet
      if (!restaurantSlug) {
        const { data: owned } = await supabase
          .from("restaurants")
          .select("id, slug")
          .eq("owner_id", data.user.id)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();

        if (owned) {
          restaurantId = owned.id as string;
          restaurantSlug = owned.slug as string;
        }
      }

      const nextUser: AuthUser = {
        id: data.user.id,
        email: data.user.email ?? input.email,
        name:
          (data.user.user_metadata?.name as string | undefined) ??
          input.email.split("@")[0],
        role:
          (data.user.user_metadata?.role as MemberRole | undefined) ??
          input.role ??
          "owner",
        restaurantId,
        restaurantSlug,
      };
      setUser(nextUser);
      return nextUser;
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
          role: input.role ?? existing.role,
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
        email: input.email,
        password: input.password,
        options: {
          emailRedirectTo: `${getAppUrl()}/onboarding`,
          data: {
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

  useEffect(() => {
    if (!loading && !user) {
      const next = encodeURIComponent(pathname || "/onboarding");
      router.replace(`/auth?next=${next}`);
    }
  }, [loading, user, router, pathname]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
        Checking session...
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface-canvas p-6 text-center">
        <p className="text-base font-bold text-ink-primary">Access Restricted</p>
        <p className="max-w-md text-xs text-ink-secondary">
          Your current role (<span className="font-semibold">{user.role}</span>) does not
          have permission to view this console.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
