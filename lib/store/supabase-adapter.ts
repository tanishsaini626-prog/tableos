import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Customer,
  FloorTable,
  GameSession,
  KitchenStation,
  MemberRole,
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
  OrderItemStatus,
  OrderStatus,
  RealtimeEntity,
  RealtimeMessage,
  Restaurant,
  RestaurantMember,
  Review,
  TableStatus,
  TenantSnapshot,
} from "../types";
import { buildStarterMenu } from "./templates";
import type {
  CaptureCustomerInput,
  CreateGameSessionInput,
  CreateMenuCategoryInput,
  CreateMenuItemInput,
  CreateOrderInput,
  CreateReviewInput,
  CreateStationInput,
  CreateTableInput,
  CreateTeamMemberInput,
  CreateTenantInput,
  PayOrderInput,
  RealtimeUnsubscribe,
  RequestCashPaymentInput,
  RestaurantDataClient,
  SubmitGameScoreInput,
} from "./types";

const REALTIME_TABLES: RealtimeEntity[] = [
  "restaurants",
  "kitchen_stations",
  "floor_tables",
  "menu_categories",
  "menu_items",
  "orders",
  "order_items",
  "reviews",
  "game_sessions",
  "customers",
];

export class SupabaseAdapter implements RestaurantDataClient {
  readonly mode = "supabase" as const;

  constructor(private readonly client: SupabaseClient) {}

  async listRestaurants(): Promise<Restaurant[]> {
    const { data, error } = await this.client
      .from("restaurants")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as Restaurant[];
  }

  async getRestaurantBySlug(slug: string): Promise<Restaurant | null> {
    const { data, error } = await this.client
      .from("restaurants")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();
    if (error) throw error;
    return (data as Restaurant | null) ?? null;
  }

  async getRestaurantById(restaurantId: string): Promise<Restaurant | null> {
    const { data, error } = await this.client
      .from("restaurants")
      .select("*")
      .eq("id", restaurantId)
      .maybeSingle();
    if (error) throw error;
    return (data as Restaurant | null) ?? null;
  }

  async isSlugAvailable(slug: string): Promise<boolean> {
    const normalized = slug.trim().toLowerCase();
    if (!normalized || !/^[a-z0-9-]+$/.test(normalized)) return false;
    const existing = await this.getRestaurantBySlug(normalized);
    return existing === null;
  }

  async createTenant(input: CreateTenantInput): Promise<TenantSnapshot> {
    const normalizedSlug = input.slug.trim().toLowerCase();
    const trialEnd =
      input.current_period_end ??
      new Date(Date.now() + 14 * 24 * 60 * 60_000).toISOString();

    const { data: restaurantData, error: restaurantError } = await this.client
      .from("restaurants")
      .insert({
        owner_id: input.owner_id,
        name: input.name.trim(),
        slug: normalizedSlug,
        brand_color: input.brand_color || "#F25C2A",
        currency: input.currency || "₹",
        tax_rate: input.tax_rate ?? (input.currency === "₹" ? 0.05 : 0.085),
        wifi_ssid: input.wifi_ssid?.trim() || null,
        wifi_password: input.wifi_password?.trim() || null,
        enabled_features_json: {
          wifi_share: Boolean(input.wifi_ssid),
          rewards: input.plan_tier !== "free",
          spice_quiz_games: input.plan_tier !== "free",
          split_billing: input.plan_tier !== "free",
          custom_branding: input.plan_tier !== "free",
          receipt_emails: input.plan_tier === "enterprise",
        },
        plan_tier: input.plan_tier,
        subscription_status: input.subscription_status,
        billing_provider: input.billing_provider ?? null,
        provider_customer_id: input.provider_customer_id ?? null,
        provider_subscription_id: input.provider_subscription_id ?? null,
        current_period_end: trialEnd,
      })
      .select("*")
      .single();

    if (restaurantError) throw restaurantError;
    const restaurant = restaurantData as Restaurant;

    if (input.owner_id) {
      await this.client.from("restaurant_members").insert({
        restaurant_id: restaurant.id,
        user_id: input.owner_id,
        name: "Owner",
        email: "",
        role: "owner",
        pin_code: "0000",
        is_active: true,
      });
    }

    const stationNames =
      input.stations.filter((s) => s.trim().length > 0).length > 0
        ? input.stations.filter((s) => s.trim().length > 0)
        : ["Main Kitchen"];

    const { data: stationsData, error: stationsError } = await this.client
      .from("kitchen_stations")
      .insert(
        stationNames.map((name, idx) => ({
          restaurant_id: restaurant.id,
          name: name.trim(),
          sort_order: idx + 1,
        }))
      )
      .select("*");
    if (stationsError) throw stationsError;
    const stations = (stationsData ?? []) as KitchenStation[];

    const clampedTables = Math.max(1, Math.min(25, input.tableCount));
    const shapes: Array<"round" | "square" | "rect"> = ["round", "square", "rect"];
    const { data: tablesData, error: tablesError } = await this.client
      .from("floor_tables")
      .insert(
        Array.from({ length: clampedTables }, (_, i) => {
          const col = i % 4;
          const row = Math.floor(i / 4);
          const shape = shapes[i % shapes.length];
          return {
            restaurant_id: restaurant.id,
            table_number: i + 1,
            label: `T${i + 1}`,
            capacity: shape === "round" ? 2 : shape === "square" ? 4 : 6,
            shape,
            pos_x: 80 + col * 180,
            pos_y: 80 + row * 160,
            status: "available",
            needs_waiter: false,
            waiter_called_at: null,
          };
        })
      )
      .select("*");
    if (tablesError) throw tablesError;
    const tables = (tablesData ?? []) as FloorTable[];

    const makeId = () => crypto.randomUUID();
    const { categories, menuItems } = buildStarterMenu(
      restaurant.id,
      restaurant.currency,
      stations,
      input.menuTemplate,
      makeId
    );

    if (categories.length > 0) {
      const { error: catErr } = await this.client
        .from("menu_categories")
        .insert(categories);
      if (catErr) throw catErr;
    }

    if (menuItems.length > 0) {
      const { error: itemErr } = await this.client
        .from("menu_items")
        .insert(menuItems);
      if (itemErr) throw itemErr;
    }

    return {
      restaurant,
      members: input.owner_id
        ? [
            {
              id: makeId(),
              restaurant_id: restaurant.id,
              user_id: input.owner_id,
              name: "Owner",
              email: "",
              role: "owner",
              pin_code: "0000",
              is_active: true,
            },
          ]
        : [],
      stations,
      tables,
      categories,
      menuItems,
      orders: [],
      orderItems: [],
      reviews: [],
      gameSessions: [],
      customers: [],
    };
  }

  async updateRestaurant(
    restaurantId: string,
    patch: Partial<Omit<Restaurant, "id" | "created_at">>
  ): Promise<Restaurant> {
    const { data, error } = await this.client
      .from("restaurants")
      .update(patch)
      .eq("id", restaurantId)
      .select("*")
      .single();
    if (error) throw error;
    return data as Restaurant;
  }

  async getTenantSnapshot(restaurantId: string): Promise<TenantSnapshot | null> {
    const restaurant = await this.getRestaurantById(restaurantId);
    if (!restaurant) return null;

    const [
      membersRes,
      stations,
      tables,
      categories,
      menuItems,
      orders,
      orderItems,
      reviews,
      gameSessions,
      customers,
    ] = await Promise.all([
      this.client
        .from("restaurant_members")
        .select("*")
        .eq("restaurant_id", restaurantId),
      this.listKitchenStations(restaurantId),
      this.listFloorTables(restaurantId),
      this.listMenuCategories(restaurantId),
      this.listMenuItems(restaurantId),
      this.listOrders(restaurantId),
      this.listOrderItems(restaurantId),
      this.listReviews(restaurantId),
      this.listGameSessions(restaurantId),
      this.listCustomers(restaurantId).catch(() => [] as Customer[]),
    ]);

    return {
      restaurant,
      members: (membersRes.data ?? []) as RestaurantMember[],
      stations,
      tables,
      categories,
      menuItems,
      orders,
      orderItems,
      reviews,
      gameSessions,
      customers,
    };
  }

  async getTenantSnapshotBySlug(slug: string): Promise<TenantSnapshot | null> {
    const restaurant = await this.getRestaurantBySlug(slug);
    if (!restaurant) return null;
    return this.getTenantSnapshot(restaurant.id);
  }

  async listKitchenStations(restaurantId: string): Promise<KitchenStation[]> {
    const { data, error } = await this.client
      .from("kitchen_stations")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    return (data ?? []) as KitchenStation[];
  }

  async createKitchenStation(input: CreateStationInput): Promise<KitchenStation> {
    const { data, error } = await this.client
      .from("kitchen_stations")
      .insert(input)
      .select("*")
      .single();
    if (error) throw error;
    return data as KitchenStation;
  }

  async updateKitchenStation(
    restaurantId: string,
    stationId: string,
    patch: Partial<Omit<KitchenStation, "id" | "restaurant_id">>
  ): Promise<KitchenStation> {
    const { data, error } = await this.client
      .from("kitchen_stations")
      .update(patch)
      .eq("restaurant_id", restaurantId)
      .eq("id", stationId)
      .select("*")
      .single();
    if (error) throw error;
    return data as KitchenStation;
  }

  async deleteKitchenStation(restaurantId: string, stationId: string): Promise<void> {
    const { error } = await this.client
      .from("kitchen_stations")
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("id", stationId);
    if (error) throw error;
  }

  async listTeamMembers(restaurantId: string): Promise<RestaurantMember[]> {
    const { data, error } = await this.client
      .from("restaurant_members")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as RestaurantMember[];
  }

  async createTeamMember(input: CreateTeamMemberInput): Promise<RestaurantMember> {
    const { data, error } = await this.client
      .from("restaurant_members")
      .insert({
        restaurant_id: input.restaurant_id,
        user_id: input.user_id ?? null,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        role: input.role,
        pin_code: input.pin_code?.trim() || null,
        is_active: input.is_active ?? true,
      })
      .select("*")
      .single();
    if (error) throw error;
    return data as RestaurantMember;
  }

  async updateTeamMember(
    restaurantId: string,
    memberId: string,
    patch: Partial<Omit<RestaurantMember, "id" | "restaurant_id">>
  ): Promise<RestaurantMember> {
    const { data, error } = await this.client
      .from("restaurant_members")
      .update(patch)
      .eq("restaurant_id", restaurantId)
      .eq("id", memberId)
      .select("*")
      .single();
    if (error) throw error;
    return data as RestaurantMember;
  }

  async deleteTeamMember(restaurantId: string, memberId: string): Promise<void> {
    const { error } = await this.client
      .from("restaurant_members")
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("id", memberId);
    if (error) throw error;
  }

  async verifyMemberPin(
    restaurantId: string,
    pin: string,
    allowedRoles: MemberRole[]
  ): Promise<RestaurantMember | null> {
    const cleaned = pin.trim();
    if (!/^\d{4}$/.test(cleaned)) return null;

    // Always verify PIN server-side so restaurant_members.pin_code is never readable by anon
    const res = await fetch("/api/ops/verify-pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restaurantId,
        pin: cleaned,
        allowedRoles,
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      member?: {
        id: string;
        restaurant_id: string;
        name: string;
        role: MemberRole;
        is_active: boolean;
      };
    };

    if (!data.ok || !data.member) return null;
    return {
      id: data.member.id,
      restaurant_id: data.member.restaurant_id,
      user_id: null,
      name: data.member.name,
      email: "",
      role: data.member.role,
      pin_code: null,
      is_active: data.member.is_active,
    };
  }

  async listFloorTables(restaurantId: string): Promise<FloorTable[]> {
    const { data, error } = await this.client
      .from("floor_tables")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("table_number", { ascending: true });
    if (error) throw error;
    return (data ?? []) as FloorTable[];
  }

  async createFloorTable(input: CreateTableInput): Promise<FloorTable> {
    const { data, error } = await this.client
      .from("floor_tables")
      .insert({
        ...input,
        status: "available",
        needs_waiter: false,
        waiter_called_at: null,
      })
      .select("*")
      .single();
    if (error) throw error;
    return data as FloorTable;
  }

  async updateFloorTable(
    restaurantId: string,
    tableId: string,
    patch: Partial<Omit<FloorTable, "id" | "restaurant_id">>
  ): Promise<FloorTable> {
    const { data, error } = await this.client
      .from("floor_tables")
      .update(patch)
      .eq("restaurant_id", restaurantId)
      .eq("id", tableId)
      .select("*")
      .single();
    if (error) throw error;
    return data as FloorTable;
  }

  async deleteFloorTable(restaurantId: string, tableId: string): Promise<void> {
    const { error } = await this.client
      .from("floor_tables")
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("id", tableId);
    if (error) throw error;
  }

  async callWaiter(
    restaurantId: string,
    tableId: string,
    needsWaiter: boolean
  ): Promise<FloorTable> {
    return this.updateFloorTable(restaurantId, tableId, {
      needs_waiter: needsWaiter,
      waiter_called_at: needsWaiter ? new Date().toISOString() : null,
    });
  }

  async acknowledgeWaiterCall(
    restaurantId: string,
    tableId: string
  ): Promise<FloorTable> {
    return this.callWaiter(restaurantId, tableId, false);
  }

  async setTableStatus(
    restaurantId: string,
    tableId: string,
    status: TableStatus
  ): Promise<FloorTable> {
    return this.updateFloorTable(restaurantId, tableId, { status });
  }

  async resetTable(restaurantId: string, tableId: string): Promise<FloorTable> {
    return this.updateFloorTable(restaurantId, tableId, {
      status: "idle",
      needs_waiter: false,
      waiter_called_at: null,
    });
  }

  async listMenuCategories(restaurantId: string): Promise<MenuCategory[]> {
    const { data, error } = await this.client
      .from("menu_categories")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    return (data ?? []) as MenuCategory[];
  }

  async createMenuCategory(input: CreateMenuCategoryInput): Promise<MenuCategory> {
    const { data, error } = await this.client
      .from("menu_categories")
      .insert(input)
      .select("*")
      .single();
    if (error) throw error;
    return data as MenuCategory;
  }

  async updateMenuCategory(
    restaurantId: string,
    categoryId: string,
    patch: Partial<Omit<MenuCategory, "id" | "restaurant_id">>
  ): Promise<MenuCategory> {
    const { data, error } = await this.client
      .from("menu_categories")
      .update(patch)
      .eq("restaurant_id", restaurantId)
      .eq("id", categoryId)
      .select("*")
      .single();
    if (error) throw error;
    return data as MenuCategory;
  }

  async reorderMenuCategories(
    restaurantId: string,
    orderedIds: string[]
  ): Promise<MenuCategory[]> {
    await Promise.all(
      orderedIds.map((id, idx) =>
        this.client
          .from("menu_categories")
          .update({ sort_order: idx + 1 })
          .eq("restaurant_id", restaurantId)
          .eq("id", id)
      )
    );
    return this.listMenuCategories(restaurantId);
  }

  async deleteMenuCategory(restaurantId: string, categoryId: string): Promise<void> {
    const { error } = await this.client
      .from("menu_categories")
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("id", categoryId);
    if (error) throw error;
  }

  async listMenuItems(restaurantId: string): Promise<MenuItem[]> {
    const { data, error } = await this.client
      .from("menu_items")
      .select("*")
      .eq("restaurant_id", restaurantId);
    if (error) throw error;
    return (data ?? []) as MenuItem[];
  }

  async createMenuItem(input: CreateMenuItemInput): Promise<MenuItem> {
    const { data, error } = await this.client
      .from("menu_items")
      .insert(input)
      .select("*")
      .single();
    if (error) throw error;
    return data as MenuItem;
  }

  async updateMenuItem(
    restaurantId: string,
    menuItemId: string,
    patch: Partial<Omit<MenuItem, "id" | "restaurant_id">>
  ): Promise<MenuItem> {
    const { data, error } = await this.client
      .from("menu_items")
      .update(patch)
      .eq("restaurant_id", restaurantId)
      .eq("id", menuItemId)
      .select("*")
      .single();
    if (error) throw error;
    return data as MenuItem;
  }

  async deleteMenuItem(restaurantId: string, menuItemId: string): Promise<void> {
    const { error } = await this.client
      .from("menu_items")
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("id", menuItemId);
    if (error) throw error;
  }

  async toggleMenuItemAvailability(
    restaurantId: string,
    menuItemId: string,
    isAvailable: boolean
  ): Promise<MenuItem> {
    const { data, error } = await this.client
      .from("menu_items")
      .update({ is_available: isAvailable })
      .eq("restaurant_id", restaurantId)
      .eq("id", menuItemId)
      .select("*")
      .single();
    if (error) throw error;
    return data as MenuItem;
  }

  async listOrders(restaurantId: string): Promise<Order[]> {
    const { data, error } = await this.client
      .from("orders")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Order[];
  }

  async listOrderItems(restaurantId: string, orderId?: string): Promise<OrderItem[]> {
    let query = this.client
      .from("order_items")
      .select("*")
      .eq("restaurant_id", restaurantId);
    if (orderId) {
      query = query.eq("order_id", orderId);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as OrderItem[];
  }

  async createOrder(
    input: CreateOrderInput
  ): Promise<{ order: Order; items: OrderItem[] }> {
    const restaurant = await this.getRestaurantById(input.restaurant_id);
    if (!restaurant) {
      throw new Error(`Restaurant not found: ${input.restaurant_id}`);
    }

    const subtotal = input.items.reduce(
      (sum, item) => sum + item.unit_price * item.quantity,
      0
    );
    const taxAmount = Number((subtotal * restaurant.tax_rate).toFixed(2));
    const tipAmount = input.tip_amount ?? 0;
    const totalAmount = Number((subtotal + taxAmount + tipAmount).toFixed(2));
    const status: OrderStatus = input.status ?? "pending_staff";

    const { data: orderData, error: orderError } = await this.client
      .from("orders")
      .insert({
        restaurant_id: input.restaurant_id,
        table_id: input.table_id,
        status,
        subtotal,
        tax_amount: taxAmount,
        tip_amount: tipAmount,
        total_amount: totalAmount,
        sent_to_kitchen_at: status === "cooking" ? new Date().toISOString() : null,
      })
      .select("*")
      .single();

    if (orderError) throw orderError;
    const order = orderData as Order;

    const itemRows = input.items.map((item) => ({
      restaurant_id: input.restaurant_id,
      order_id: order.id,
      menu_item_id: item.menu_item_id,
      station_id: item.station_id,
      guest_name: item.guest_name,
      quantity: item.quantity,
      size: item.size,
      spice_level: item.spice_level ?? null,
      unit_price: item.unit_price,
      status: "queued" as const,
    }));

    const { data: itemsData, error: itemsError } = await this.client
      .from("order_items")
      .insert(itemRows)
      .select("*");

    if (itemsError) throw itemsError;

    return { order, items: (itemsData ?? []) as OrderItem[] };
  }

  async placeOrder(
    input: CreateOrderInput
  ): Promise<{ order: Order; items: OrderItem[] }> {
    const result = await this.createOrder({
      ...input,
      status: "pending_staff",
    });
    await this.setTableStatus(input.restaurant_id, input.table_id, "ordering");
    return result;
  }

  async sendOrderToKitchen(restaurantId: string, orderId: string): Promise<Order> {
    const order = await this.updateOrderStatus(restaurantId, orderId, "cooking");
    const { error: itemsErr } = await this.client
      .from("order_items")
      .update({ status: "preparing" })
      .eq("restaurant_id", restaurantId)
      .eq("order_id", orderId);
    if (itemsErr) throw itemsErr;

    await this.setTableStatus(restaurantId, order.table_id, "cooking");
    return order;
  }

  async markOrderServed(restaurantId: string, orderId: string): Promise<Order> {
    const order = await this.updateOrderStatus(restaurantId, orderId, "served");
    await this.setTableStatus(restaurantId, order.table_id, "served");
    return order;
  }

  async requestCashPayment(input: RequestCashPaymentInput): Promise<Order> {
    const { data, error } = await this.client
      .from("orders")
      .update({
        tip_amount: input.tip_amount,
        total_amount: input.total_amount,
        payment_method: "Cash (Pending)",
      })
      .eq("restaurant_id", input.restaurant_id)
      .eq("id", input.order_id)
      .select("*")
      .single();
    if (error) throw error;

    await this.updateFloorTable(input.restaurant_id, input.table_id, {
      status: "needs_bill",
      needs_waiter: true,
      waiter_called_at: new Date().toISOString(),
    });
    return data as Order;
  }

  async payOrder(input: PayOrderInput): Promise<Order> {
    const order = await this.updateOrderStatus(
      input.restaurant_id,
      input.order_id,
      "paid",
      {
        tip_amount: input.tip_amount,
        total_amount: input.total_amount,
        payment_method: input.payment_method,
      }
    );
    await this.updateFloorTable(input.restaurant_id, input.table_id, {
      status: "available",
      needs_waiter: false,
      waiter_called_at: null,
    });
    return order;
  }

  async updateOrderStatus(
    restaurantId: string,
    orderId: string,
    status: OrderStatus,
    extra?: Partial<Pick<Order, "payment_method" | "tip_amount" | "total_amount">>
  ): Promise<Order> {
    const patch: Record<string, unknown> = { status, ...extra };
    if (status === "cooking") {
      patch.sent_to_kitchen_at = new Date().toISOString();
    } else if (status === "ready") {
      patch.ready_at = new Date().toISOString();
    } else if (status === "served") {
      patch.served_at = new Date().toISOString();
    }
    const { data, error } = await this.client
      .from("orders")
      .update(patch)
      .eq("restaurant_id", restaurantId)
      .eq("id", orderId)
      .select("*")
      .single();
    if (error) throw error;
    return data as Order;
  }

  async updateOrderItemStatus(
    restaurantId: string,
    orderItemId: string,
    status: OrderItemStatus
  ): Promise<OrderItem> {
    const { data, error } = await this.client
      .from("order_items")
      .update({ status })
      .eq("restaurant_id", restaurantId)
      .eq("id", orderItemId)
      .select("*")
      .single();
    if (error) throw error;
    const updatedItem = data as OrderItem;

    const siblings = await this.listOrderItems(restaurantId, updatedItem.order_id);
    if (siblings.length > 0 && siblings.every((i) => i.status === "ready")) {
      const order = await this.updateOrderStatus(
        restaurantId,
        updatedItem.order_id,
        "ready"
      );
      await this.setTableStatus(restaurantId, order.table_id, "ready");
    }

    return updatedItem;
  }

  async toggleOrderItemStatus(
    restaurantId: string,
    orderItemId: string,
    status: OrderItemStatus
  ): Promise<OrderItem> {
    return this.updateOrderItemStatus(restaurantId, orderItemId, status);
  }

  async markStationTicketReady(
    restaurantId: string,
    orderId: string,
    stationId: string | null
  ): Promise<void> {
    let query = this.client
      .from("order_items")
      .update({ status: "ready" })
      .eq("restaurant_id", restaurantId)
      .eq("order_id", orderId);

    query =
      stationId === null ? query.is("station_id", null) : query.eq("station_id", stationId);

    const { error } = await query;
    if (error) throw error;

    const siblings = await this.listOrderItems(restaurantId, orderId);
    if (siblings.length > 0 && siblings.every((i) => i.status === "ready")) {
      const order = await this.updateOrderStatus(restaurantId, orderId, "ready");
      await this.setTableStatus(restaurantId, order.table_id, "ready");
    }
  }

  async listReviews(restaurantId: string): Promise<Review[]> {
    const { data, error } = await this.client
      .from("reviews")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Review[];
  }

  async createReview(input: CreateReviewInput): Promise<Review> {
    const { data, error } = await this.client
      .from("reviews")
      .insert(input)
      .select("*")
      .single();
    if (error) throw error;
    return data as Review;
  }

  async submitReview(input: CreateReviewInput): Promise<Review> {
    return this.createReview(input);
  }

  async listCustomers(restaurantId: string): Promise<Customer[]> {
    const { data, error } = await this.client
      .from("customers")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("last_visit_at", { ascending: false });
    if (error) return [];
    return ((data ?? []) as Customer[]).map((c) => ({
      ...c,
      total_spent: Number(c.total_spent) || 0,
    }));
  }

  async captureCustomer(input: CaptureCustomerInput): Promise<void> {
    // Capture via server-only API route so anon guests never read/write customers directly
    await fetch("/api/customers/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restaurantId: input.restaurant_id,
        name: input.name,
        email: input.email ?? undefined,
        phone: input.phone ?? undefined,
        marketingOptIn: input.marketing_opt_in,
        spentDelta: input.spent_delta ?? 0,
      }),
    });
  }

  async deleteCustomer(restaurantId: string, customerId: string): Promise<void> {
    const { error } = await this.client
      .from("customers")
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("id", customerId);
    if (error) throw error;
  }

  async listGameSessions(restaurantId: string): Promise<GameSession[]> {
    const { data, error } = await this.client
      .from("game_sessions")
      .select("*")
      .eq("restaurant_id", restaurantId);
    if (error) throw error;
    return (data ?? []) as GameSession[];
  }

  async createGameSession(input: CreateGameSessionInput): Promise<GameSession> {
    const { data, error } = await this.client
      .from("game_sessions")
      .insert({
        restaurant_id: input.restaurant_id,
        table_id: input.table_id,
        opponent_table_id: input.opponent_table_id ?? null,
        scores_json: input.scores_json ?? {},
        status: input.status ?? "waiting",
      })
      .select("*")
      .single();
    if (error) throw error;
    return data as GameSession;
  }

  async upsertGameSession(input: CreateGameSessionInput): Promise<GameSession> {
    const sessions = await this.listGameSessions(input.restaurant_id);
    const existing = sessions.find(
      (g) =>
        g.status !== "completed" &&
        ((g.table_id === input.table_id &&
          g.opponent_table_id === (input.opponent_table_id ?? null)) ||
          (input.opponent_table_id &&
            g.table_id === input.opponent_table_id &&
            g.opponent_table_id === input.table_id))
    );
    if (existing) {
      return this.updateGameSession(input.restaurant_id, existing.id, {
        status: input.status ?? existing.status,
        scores_json: { ...existing.scores_json, ...(input.scores_json ?? {}) },
      });
    }
    return this.createGameSession(input);
  }

  async submitGameScore(input: SubmitGameScoreInput): Promise<GameSession> {
    const { data: current, error: fetchErr } = await this.client
      .from("game_sessions")
      .select("*")
      .eq("restaurant_id", input.restaurant_id)
      .eq("id", input.session_id)
      .single();
    if (fetchErr) throw fetchErr;
    const session = current as GameSession;

    return this.updateGameSession(input.restaurant_id, session.id, {
      status: input.status ?? "active",
      scores_json: {
        ...session.scores_json,
        [input.participant_key]: {
          playerName: input.player_name,
          score: input.score,
          streak: input.streak ?? 0,
          answered: input.answered ?? 0,
        },
      },
    });
  }

  async updateGameSession(
    restaurantId: string,
    sessionId: string,
    patch: Partial<Omit<GameSession, "id" | "restaurant_id">>
  ): Promise<GameSession> {
    const { data, error } = await this.client
      .from("game_sessions")
      .update(patch)
      .eq("restaurant_id", restaurantId)
      .eq("id", sessionId)
      .select("*")
      .single();
    if (error) throw error;
    return data as GameSession;
  }

  subscribeToRestaurant(
    restaurantId: string,
    onEvent: (event: RealtimeMessage) => void
  ): RealtimeUnsubscribe {
    const suffix = Math.random().toString(36).slice(2, 8);
    const channel = this.client.channel(`restaurant:${restaurantId}:${suffix}`);

    for (const table of REALTIME_TABLES) {
      const filter =
        table === "restaurants"
          ? `id=eq.${restaurantId}`
          : `restaurant_id=eq.${restaurantId}`;

      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          filter,
        },
        (payload) => {
          const record = (payload.new ?? payload.old) as { id?: string } | undefined;
          onEvent({
            restaurantId,
            entity: table,
            eventType: payload.eventType as RealtimeMessage["eventType"],
            recordId: record?.id,
            timestamp: Date.now(),
          });
        }
      );
    }

    channel.subscribe();

    return () => {
      void this.client.removeChannel(channel);
    };
  }
}
