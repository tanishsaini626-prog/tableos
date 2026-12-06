import type {
  BillingProvider,
  Customer,
  DataMode,
  FloorTable,
  GameScores,
  GameSession,
  GameSessionStatus,
  KitchenStation,
  MemberRole,
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
  OrderItemSize,
  OrderItemStatus,
  OrderStatus,
  PlanTier,
  RealtimeMessage,
  Restaurant,
  RestaurantMember,
  Review,
  SubscriptionStatus,
  TableShape,
  TableStatus,
  TenantSnapshot,
} from "../types";

export type StarterMenuTemplate = "indian" | "cafe" | "italian" | "blank";

export interface CreateTenantInput {
  owner_id: string | null;
  name: string;
  slug: string;
  brand_color: string;
  currency: string;
  tax_rate?: number;
  wifi_ssid?: string | null;
  wifi_password?: string | null;
  plan_tier: PlanTier;
  subscription_status: SubscriptionStatus;
  billing_provider?: BillingProvider | null;
  provider_customer_id?: string | null;
  provider_subscription_id?: string | null;
  current_period_end?: string | null;
  stations: string[];
  tableCount: number;
  menuTemplate: StarterMenuTemplate;
}

export interface CreateOrderItemInput {
  menu_item_id: string;
  station_id: string | null;
  guest_name: string;
  quantity: number;
  size: OrderItemSize;
  spice_level?: string | null;
  unit_price: number;
}

export interface CreateOrderInput {
  restaurant_id: string;
  table_id: string;
  items: CreateOrderItemInput[];
  tip_amount?: number;
  status?: OrderStatus;
}

export interface CreateTableInput {
  restaurant_id: string;
  table_number: number;
  label: string;
  capacity: number;
  shape: TableShape;
  pos_x: number;
  pos_y: number;
}

export interface CreateStationInput {
  restaurant_id: string;
  name: string;
  sort_order: number;
}

export interface CreateTeamMemberInput {
  restaurant_id: string;
  user_id?: string | null;
  name: string;
  email: string;
  role: MemberRole;
  pin_code: string | null;
  is_active?: boolean;
}

export interface CaptureCustomerInput {
  restaurant_id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  marketing_opt_in: boolean;
  spent_delta?: number;
}

export interface CreateMenuCategoryInput {
  restaurant_id: string;
  name: string;
  sort_order: number;
}

export interface CreateMenuItemInput {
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

export interface CreateReviewInput {
  restaurant_id: string;
  order_id?: string | null;
  table_id?: string | null;
  rating: number;
  tags: string[];
  comment: string;
}

export interface CreateGameSessionInput {
  restaurant_id: string;
  table_id: string;
  opponent_table_id?: string | null;
  scores_json?: GameScores;
  status?: GameSessionStatus;
}

export interface PayOrderInput {
  restaurant_id: string;
  order_id: string;
  table_id: string;
  tip_amount: number;
  total_amount: number;
  payment_method: string;
}

export interface RequestCashPaymentInput {
  restaurant_id: string;
  order_id: string;
  table_id: string;
  tip_amount: number;
  total_amount: number;
}

export interface SubmitGameScoreInput {
  restaurant_id: string;
  session_id: string;
  participant_key: string;
  player_name: string;
  score: number;
  streak?: number;
  answered?: number;
  status?: GameSessionStatus;
}

export type RealtimeUnsubscribe = () => void;

export interface RestaurantDataClient {
  readonly mode: DataMode;

  // Restaurants
  listRestaurants(): Promise<Restaurant[]>;
  getRestaurantBySlug(slug: string): Promise<Restaurant | null>;
  getRestaurantById(restaurantId: string): Promise<Restaurant | null>;
  isSlugAvailable(slug: string): Promise<boolean>;
  createTenant(input: CreateTenantInput): Promise<TenantSnapshot>;
  updateRestaurant(
    restaurantId: string,
    patch: Partial<Omit<Restaurant, "id" | "created_at">>
  ): Promise<Restaurant>;

  // Full tenant snapshot
  getTenantSnapshot(restaurantId: string): Promise<TenantSnapshot | null>;
  getTenantSnapshotBySlug(slug: string): Promise<TenantSnapshot | null>;

  // Kitchen Stations
  listKitchenStations(restaurantId: string): Promise<KitchenStation[]>;
  createKitchenStation(input: CreateStationInput): Promise<KitchenStation>;
  updateKitchenStation(
    restaurantId: string,
    stationId: string,
    patch: Partial<Omit<KitchenStation, "id" | "restaurant_id">>
  ): Promise<KitchenStation>;
  deleteKitchenStation(restaurantId: string, stationId: string): Promise<void>;

  // Team Members & Tablet PIN Access
  listTeamMembers(restaurantId: string): Promise<RestaurantMember[]>;
  createTeamMember(input: CreateTeamMemberInput): Promise<RestaurantMember>;
  updateTeamMember(
    restaurantId: string,
    memberId: string,
    patch: Partial<Omit<RestaurantMember, "id" | "restaurant_id">>
  ): Promise<RestaurantMember>;
  deleteTeamMember(restaurantId: string, memberId: string): Promise<void>;
  verifyMemberPin(
    restaurantId: string,
    pin: string,
    allowedRoles: MemberRole[]
  ): Promise<RestaurantMember | null>;

  // Floor Tables
  listFloorTables(restaurantId: string): Promise<FloorTable[]>;
  createFloorTable(input: CreateTableInput): Promise<FloorTable>;
  updateFloorTable(
    restaurantId: string,
    tableId: string,
    patch: Partial<Omit<FloorTable, "id" | "restaurant_id">>
  ): Promise<FloorTable>;
  deleteFloorTable(restaurantId: string, tableId: string): Promise<void>;
  callWaiter(restaurantId: string, tableId: string, needsWaiter: boolean): Promise<FloorTable>;
  acknowledgeWaiterCall(restaurantId: string, tableId: string): Promise<FloorTable>;
  setTableStatus(restaurantId: string, tableId: string, status: TableStatus): Promise<FloorTable>;
  resetTable(restaurantId: string, tableId: string): Promise<FloorTable>;

  // Menu
  listMenuCategories(restaurantId: string): Promise<MenuCategory[]>;
  createMenuCategory(input: CreateMenuCategoryInput): Promise<MenuCategory>;
  updateMenuCategory(
    restaurantId: string,
    categoryId: string,
    patch: Partial<Omit<MenuCategory, "id" | "restaurant_id">>
  ): Promise<MenuCategory>;
  reorderMenuCategories(restaurantId: string, orderedIds: string[]): Promise<MenuCategory[]>;
  deleteMenuCategory(restaurantId: string, categoryId: string): Promise<void>;

  listMenuItems(restaurantId: string): Promise<MenuItem[]>;
  createMenuItem(input: CreateMenuItemInput): Promise<MenuItem>;
  updateMenuItem(
    restaurantId: string,
    menuItemId: string,
    patch: Partial<Omit<MenuItem, "id" | "restaurant_id">>
  ): Promise<MenuItem>;
  deleteMenuItem(restaurantId: string, menuItemId: string): Promise<void>;
  toggleMenuItemAvailability(
    restaurantId: string,
    menuItemId: string,
    isAvailable: boolean
  ): Promise<MenuItem>;

  // Orders & Order Items
  listOrders(restaurantId: string): Promise<Order[]>;
  listOrderItems(restaurantId: string, orderId?: string): Promise<OrderItem[]>;
  createOrder(input: CreateOrderInput): Promise<{ order: Order; items: OrderItem[] }>;
  placeOrder(input: CreateOrderInput): Promise<{ order: Order; items: OrderItem[] }>;
  sendOrderToKitchen(restaurantId: string, orderId: string): Promise<Order>;
  markOrderServed(restaurantId: string, orderId: string): Promise<Order>;
  requestCashPayment(input: RequestCashPaymentInput): Promise<Order>;
  payOrder(input: PayOrderInput): Promise<Order>;
  updateOrderStatus(
    restaurantId: string,
    orderId: string,
    status: OrderStatus,
    extra?: Partial<Pick<Order, "payment_method" | "tip_amount" | "total_amount">>
  ): Promise<Order>;
  updateOrderItemStatus(
    restaurantId: string,
    orderItemId: string,
    status: OrderItemStatus
  ): Promise<OrderItem>;
  toggleOrderItemStatus(
    restaurantId: string,
    orderItemId: string,
    status: OrderItemStatus
  ): Promise<OrderItem>;
  markStationTicketReady(
    restaurantId: string,
    orderId: string,
    stationId: string | null
  ): Promise<void>;

  // Reviews
  listReviews(restaurantId: string): Promise<Review[]>;
  createReview(input: CreateReviewInput): Promise<Review>;
  submitReview(input: CreateReviewInput): Promise<Review>;

  // Customers CRM
  listCustomers(restaurantId: string): Promise<Customer[]>;
  captureCustomer(input: CaptureCustomerInput): Promise<void>;
  deleteCustomer(restaurantId: string, customerId: string): Promise<void>;

  // Engagement Hub: Game Sessions
  listGameSessions(restaurantId: string): Promise<GameSession[]>;
  createGameSession(input: CreateGameSessionInput): Promise<GameSession>;
  upsertGameSession(input: CreateGameSessionInput): Promise<GameSession>;
  submitGameScore(input: SubmitGameScoreInput): Promise<GameSession>;
  updateGameSession(
    restaurantId: string,
    sessionId: string,
    patch: Partial<Omit<GameSession, "id" | "restaurant_id">>
  ): Promise<GameSession>;

  // Realtime subscription strictly scoped to restaurantId
  subscribeToRestaurant(
    restaurantId: string,
    onEvent: (event: RealtimeMessage) => void
  ): RealtimeUnsubscribe;

  // Demo utilities (no-op in Supabase mode)
  resetDemoData?(): void;
}
