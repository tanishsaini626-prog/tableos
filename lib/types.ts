export type PlanTier = "free" | "pro" | "enterprise";

export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled";

export type BillingProvider = "razorpay" | "stripe";

export type MemberRole = "owner" | "staff" | "kitchen";

export type TableShape = "square" | "round" | "rect";

export type TableStatus =
  | "available"
  | "idle"
  | "occupied"
  | "ordering"
  | "cooking"
  | "ready"
  | "serving"
  | "served"
  | "needs_bill";

export type OrderStatus =
  | "pending_staff"
  | "cooking"
  | "ready"
  | "served"
  | "paid";

export type OrderItemSize = "half" | "full";

export type OrderItemStatus = "queued" | "preparing" | "ready";

export type GameSessionStatus = "waiting" | "active" | "completed";

export interface EnabledFeatures {
  wifi_share?: boolean;
  rewards?: boolean;
  spice_quiz_games?: boolean;
  split_billing?: boolean;
  custom_branding?: boolean;
  receipt_emails?: boolean;
  [key: string]: boolean | undefined;
}

export interface Restaurant {
  id: string;
  owner_id: string | null;
  name: string;
  slug: string;
  brand_color: string;
  logo_url: string | null;
  currency: string;
  tax_rate: number;
  wifi_ssid: string | null;
  wifi_password: string | null;
  enabled_features_json: EnabledFeatures;
  plan_tier: PlanTier;
  subscription_status: SubscriptionStatus;
  billing_provider: BillingProvider | null;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
  current_period_end: string | null;
  created_at: string;
}

export interface RestaurantMember {
  id: string;
  restaurant_id: string;
  user_id: string | null;
  name: string;
  email: string;
  role: MemberRole;
  pin_code: string | null;
  is_active: boolean;
  created_at?: string;
}

export interface KitchenStation {
  id: string;
  restaurant_id: string;
  name: string;
  sort_order: number;
}

export interface FloorTable {
  id: string;
  restaurant_id: string;
  table_number: number;
  label: string;
  capacity: number;
  shape: TableShape;
  pos_x: number;
  pos_y: number;
  status: TableStatus;
  needs_waiter: boolean;
  waiter_called_at: string | null;
}

export interface MenuCategory {
  id: string;
  restaurant_id: string;
  name: string;
  sort_order: number;
}

export interface MenuItem {
  id: string;
  restaurant_id: string;
  category_id: string;
  station_id: string | null;
  name: string;
  description: string;
  price_half: number | null;
  price_full: number;
  allergens: string[];
  spice_options: string[];
  image_url: string | null;
  is_deal: boolean;
  is_available: boolean;
}

export interface Order {
  id: string;
  restaurant_id: string;
  table_id: string;
  status: OrderStatus;
  subtotal: number;
  tax_amount: number;
  tip_amount: number;
  total_amount: number;
  payment_method: string | null;
  created_at: string;
  sent_to_kitchen_at: string | null;
  ready_at?: string | null;
  served_at?: string | null;
}

export interface OrderItem {
  id: string;
  restaurant_id: string;
  order_id: string;
  menu_item_id: string;
  station_id: string | null;
  guest_name: string;
  quantity: number;
  size: OrderItemSize;
  spice_level: string | null;
  unit_price: number;
  status: OrderItemStatus;
}

export interface Review {
  id: string;
  restaurant_id: string;
  order_id: string | null;
  table_id: string | null;
  rating: number;
  tags: string[];
  comment: string;
  created_at: string;
}

export interface GameScores {
  [tableIdOrPlayer: string]: {
    playerName?: string;
    score: number;
    streak?: number;
    answered?: number;
  };
}

export interface GameSession {
  id: string;
  restaurant_id: string;
  table_id: string;
  opponent_table_id: string | null;
  scores_json: GameScores;
  status: GameSessionStatus;
}

export interface Customer {
  id: string;
  restaurant_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  marketing_opt_in: boolean;
  visit_count: number;
  total_spent: number;
  last_visit_at: string;
  created_at: string;
}

export interface TenantSnapshot {
  restaurant: Restaurant;
  members: RestaurantMember[];
  stations: KitchenStation[];
  tables: FloorTable[];
  categories: MenuCategory[];
  menuItems: MenuItem[];
  orders: Order[];
  orderItems: OrderItem[];
  reviews: Review[];
  gameSessions: GameSession[];
  customers: Customer[];
}

export type RealtimeEntity =
  | "restaurants"
  | "kitchen_stations"
  | "floor_tables"
  | "menu_categories"
  | "menu_items"
  | "orders"
  | "order_items"
  | "reviews"
  | "game_sessions"
  | "customers";

export interface RealtimeMessage {
  restaurantId: string;
  entity: RealtimeEntity;
  eventType: "INSERT" | "UPDATE" | "DELETE" | "SYNC";
  recordId?: string;
  timestamp: number;
}

export type DataMode = "supabase" | "local-demo";
