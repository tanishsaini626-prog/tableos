import type { DataMode, MemberRole } from "../types";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: MemberRole;
  restaurantId?: string;
  restaurantSlug?: string;
}

export interface SignInInput {
  email: string;
  password: string;
  role?: MemberRole;
}

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  role: MemberRole;
}

export interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  mode: DataMode;
  signIn: (input: SignInInput) => Promise<AuthUser>;
  signUp: (input: SignUpInput) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  loginAsDemoOwner: (slug: "zaika" | "bella-napoli") => Promise<AuthUser>;
  attachRestaurantToUser: (restaurantId: string, restaurantSlug: string) => void;
}
