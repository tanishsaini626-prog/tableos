import { canAddKitchenStation, canAddTable } from "../plans";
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
import { createSeedTenants } from "./seed";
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

const STORAGE_KEY = "tableos:demo:v1";

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `demo-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export class LocalDemoAdapter implements RestaurantDataClient {
  readonly mode = "local-demo" as const;

  private memoryStore: Record<string, TenantSnapshot> | null = null;
  private localListeners = new Map<string, Set<(event: RealtimeMessage) => void>>();
  private channels = new Map<string, BroadcastChannel>();

  private isBrowser(): boolean {
    return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
  }

  private readStore(): Record<string, TenantSnapshot> {
    if (this.isBrowser()) {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, TenantSnapshot>;
          if (parsed && Object.keys(parsed).length > 0) {
            return parsed;
          }
        }
      } catch {
        // Fall through to seed
      }
      const seeded = createSeedTenants();
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      } catch {
        // Ignore quota errors in private mode
      }
      return seeded;
    }

    if (!this.memoryStore) {
      this.memoryStore = createSeedTenants();
    }
    return this.memoryStore;
  }

  private writeStore(store: Record<string, TenantSnapshot>): void {
    if (this.isBrowser()) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      } catch {
        // Ignore storage write errors
      }
    } else {
      this.memoryStore = store;
    }
  }

  private getChannel(restaurantId: string): BroadcastChannel | null {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
      return null;
    }
    const channelName = `tableos:restaurant:${restaurantId}`;
    let channel = this.channels.get(channelName);
    if (!channel) {
      channel = new BroadcastChannel(channelName);
      channel.onmessage = (msg: MessageEvent<RealtimeMessage>) => {
        if (!msg.data || msg.data.restaurantId !== restaurantId) return;
        this.dispatchLocal(restaurantId, msg.data);
      };
      this.channels.set(channelName, channel);
    }
    return channel;
  }

  private dispatchLocal(restaurantId: string, event: RealtimeMessage): void {
    const listeners = this.localListeners.get(restaurantId);
    if (!listeners) return;
    listeners.forEach((cb) => cb(event));
  }

  private broadcast(
    restaurantId: string,
    entity: RealtimeEntity,
    eventType: RealtimeMessage["eventType"],
    recordId?: string
  ): void {
    const event: RealtimeMessage = {
      restaurantId,
      entity,
      eventType,
      recordId,
      timestamp: Date.now(),
    };
    this.dispatchLocal(restaurantId, event);
    const channel = this.getChannel(restaurantId);
    if (channel) {
      channel.postMessage(event);
    }
  }

  private requireTenant(
    store: Record<string, TenantSnapshot>,
    restaurantId: string
  ): TenantSnapshot {
    const tenant = store[restaurantId];
    if (!tenant) {
      throw new Error(`Restaurant not found: ${restaurantId}`);
    }
    return tenant;
  }

  resetDemoData(): void {
    const seeded = createSeedTenants();
    this.writeStore(seeded);
    Object.keys(seeded).forEach((restaurantId) => {
      this.broadcast(restaurantId, "restaurants", "SYNC");
    });
  }

  async listRestaurants(): Promise<Restaurant[]> {
    const store = this.readStore();
    return Object.values(store).map((t) => clone(t.restaurant));
  }

  async getRestaurantBySlug(slug: string): Promise<Restaurant | null> {
    const store = this.readStore();
    const match = Object.values(store).find((t) => t.restaurant.slug === slug);
    return match ? clone(match.restaurant) : null;
  }

  async getRestaurantById(restaurantId: string): Promise<Restaurant | null> {
    const store = this.readStore();
    return store[restaurantId] ? clone(store[restaurantId].restaurant) : null;
  }

  async isSlugAvailable(slug: string): Promise<boolean> {
    const normalized = slug.trim().toLowerCase();
    if (!normalized || !/^[a-z0-9-]+$/.test(normalized)) return false;
    const store = this.readStore();
    return !Object.values(store).some((t) => t.restaurant.slug === normalized);
  }

  async createTenant(input: CreateTenantInput): Promise<TenantSnapshot> {
    const store = this.readStore();
    const normalizedSlug = input.slug.trim().toLowerCase();
    if (Object.values(store).some((t) => t.restaurant.slug === normalizedSlug)) {
      throw new Error(`Slug "${normalizedSlug}" is already taken.`);
    }

    const restaurantId = generateId();
    const nowIso = new Date().toISOString();
    const trialEnd =
      input.current_period_end ??
      new Date(Date.now() + 14 * 24 * 60 * 60_000).toISOString();

    const restaurant: Restaurant = {
      id: restaurantId,
      owner_id: input.owner_id,
      name: input.name.trim(),
      slug: normalizedSlug,
      brand_color: input.brand_color || "#F25C2A",
      logo_url: null,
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
      created_at: nowIso,
    };

    const stationNames =
      input.stations.filter((s) => s.trim().length > 0).length > 0
        ? input.stations.filter((s) => s.trim().length > 0)
        : ["Main Kitchen"];

    const stations: KitchenStation[] = stationNames.map((name, idx) => ({
      id: generateId(),
      restaurant_id: restaurantId,
      name: name.trim(),
      sort_order: idx + 1,
    }));

    const clampedTables = Math.max(1, Math.min(25, input.tableCount));
    const shapes: Array<"round" | "square" | "rect"> = ["round", "square", "rect"];
    const tables: FloorTable[] = Array.from({ length: clampedTables }, (_, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const shape = shapes[i % shapes.length];
      return {
        id: generateId(),
        restaurant_id: restaurantId,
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
    });

    const { categories, menuItems } = buildStarterMenu(
      restaurantId,
      restaurant.currency,
      stations,
      input.menuTemplate,
      generateId
    );

    const snapshot: TenantSnapshot = {
      restaurant,
      members: input.owner_id
        ? [
            {
              id: generateId(),
              restaurant_id: restaurantId,
              user_id: input.owner_id,
              name: "Owner",
              email: "",
              role: "owner",
              pin_code: "0000",
              is_active: true,
              created_at: nowIso,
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

    store[restaurantId] = snapshot;
    this.writeStore(store);
    this.broadcast(restaurantId, "restaurants", "INSERT", restaurantId);
    return clone(snapshot);
  }

  async updateRestaurant(
    restaurantId: string,
    patch: Partial<Omit<Restaurant, "id" | "created_at">>
  ): Promise<Restaurant> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    tenant.restaurant = { ...tenant.restaurant, ...patch };
    this.writeStore(store);
    this.broadcast(restaurantId, "restaurants", "UPDATE", restaurantId);
    return clone(tenant.restaurant);
  }

  async getTenantSnapshot(restaurantId: string): Promise<TenantSnapshot | null> {
    const store = this.readStore();
    if (!store[restaurantId]) return null;
    const snap = clone(store[restaurantId]);
    if (!Array.isArray(snap.customers)) snap.customers = [];
    return snap;
  }

  async getTenantSnapshotBySlug(slug: string): Promise<TenantSnapshot | null> {
    const store = this.readStore();
    const match = Object.values(store).find((t) => t.restaurant.slug === slug);
    if (!match) return null;
    const snap = clone(match);
    if (!Array.isArray(snap.customers)) snap.customers = [];
    return snap;
  }

  async listKitchenStations(restaurantId: string): Promise<KitchenStation[]> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    return clone(tenant.stations).sort((a, b) => a.sort_order - b.sort_order);
  }

  async createKitchenStation(input: CreateStationInput): Promise<KitchenStation> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    const check = canAddKitchenStation(tenant.restaurant, tenant.stations.length);
    if (!check.allowed) {
      throw new Error(check.reason ?? "Kitchen station limit reached.");
    }
    const station: KitchenStation = {
      id: generateId(),
      restaurant_id: input.restaurant_id,
      name: input.name,
      sort_order: input.sort_order,
    };
    tenant.stations.push(station);
    this.writeStore(store);
    this.broadcast(input.restaurant_id, "kitchen_stations", "INSERT", station.id);
    return clone(station);
  }

  async updateKitchenStation(
    restaurantId: string,
    stationId: string,
    patch: Partial<Omit<KitchenStation, "id" | "restaurant_id">>
  ): Promise<KitchenStation> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const index = tenant.stations.findIndex((s) => s.id === stationId);
    if (index === -1) throw new Error(`Station not found: ${stationId}`);
    tenant.stations[index] = { ...tenant.stations[index], ...patch };
    this.writeStore(store);
    this.broadcast(restaurantId, "kitchen_stations", "UPDATE", stationId);
    return clone(tenant.stations[index]);
  }

  async deleteKitchenStation(restaurantId: string, stationId: string): Promise<void> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    tenant.stations = tenant.stations.filter((s) => s.id !== stationId);
    tenant.menuItems = tenant.menuItems.map((m) =>
      m.station_id === stationId ? { ...m, station_id: null } : m
    );
    this.writeStore(store);
    this.broadcast(restaurantId, "kitchen_stations", "DELETE", stationId);
  }

  async listTeamMembers(restaurantId: string): Promise<RestaurantMember[]> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    return clone(tenant.members);
  }

  async createTeamMember(input: CreateTeamMemberInput): Promise<RestaurantMember> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    const member: RestaurantMember = {
      id: generateId(),
      restaurant_id: input.restaurant_id,
      user_id: input.user_id ?? null,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      role: input.role,
      pin_code: input.pin_code?.trim() || null,
      is_active: input.is_active ?? true,
      created_at: new Date().toISOString(),
    };
    tenant.members.push(member);
    this.writeStore(store);
    this.broadcast(input.restaurant_id, "restaurants", "UPDATE", member.id);
    return clone(member);
  }

  async updateTeamMember(
    restaurantId: string,
    memberId: string,
    patch: Partial<Omit<RestaurantMember, "id" | "restaurant_id">>
  ): Promise<RestaurantMember> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const idx = tenant.members.findIndex((m) => m.id === memberId);
    if (idx === -1) throw new Error(`Team member not found: ${memberId}`);
    tenant.members[idx] = { ...tenant.members[idx], ...patch };
    this.writeStore(store);
    this.broadcast(restaurantId, "restaurants", "UPDATE", memberId);
    return clone(tenant.members[idx]);
  }

  async deleteTeamMember(restaurantId: string, memberId: string): Promise<void> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    tenant.members = tenant.members.filter((m) => m.id !== memberId);
    this.writeStore(store);
    this.broadcast(restaurantId, "restaurants", "UPDATE", memberId);
  }

  async verifyMemberPin(
    restaurantId: string,
    pin: string,
    allowedRoles: MemberRole[]
  ): Promise<RestaurantMember | null> {
    const cleaned = pin.trim();
    if (!cleaned) return null;
    const store = this.readStore();
    const tenant = store[restaurantId];
    if (!tenant) return null;
    const match = tenant.members.find(
      (m) =>
        m.is_active &&
        m.pin_code === cleaned &&
        allowedRoles.includes(m.role)
    );
    return match ? clone(match) : null;
  }

  async listFloorTables(restaurantId: string): Promise<FloorTable[]> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    return clone(tenant.tables).sort((a, b) => a.table_number - b.table_number);
  }

  async createFloorTable(input: CreateTableInput): Promise<FloorTable> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    const check = canAddTable(tenant.restaurant, tenant.tables.length);
    if (!check.allowed) {
      throw new Error(check.reason ?? "Table limit reached.");
    }
    const table: FloorTable = {
      id: generateId(),
      restaurant_id: input.restaurant_id,
      table_number: input.table_number,
      label: input.label,
      capacity: input.capacity,
      shape: input.shape,
      pos_x: input.pos_x,
      pos_y: input.pos_y,
      status: "available",
      needs_waiter: false,
      waiter_called_at: null,
    };
    tenant.tables.push(table);
    this.writeStore(store);
    this.broadcast(input.restaurant_id, "floor_tables", "INSERT", table.id);
    return clone(table);
  }

  async updateFloorTable(
    restaurantId: string,
    tableId: string,
    patch: Partial<Omit<FloorTable, "id" | "restaurant_id">>
  ): Promise<FloorTable> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const index = tenant.tables.findIndex((t) => t.id === tableId);
    if (index === -1) throw new Error(`Table not found: ${tableId}`);
    tenant.tables[index] = { ...tenant.tables[index], ...patch };
    this.writeStore(store);
    this.broadcast(restaurantId, "floor_tables", "UPDATE", tableId);
    return clone(tenant.tables[index]);
  }

  async deleteFloorTable(restaurantId: string, tableId: string): Promise<void> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    tenant.tables = tenant.tables.filter((t) => t.id !== tableId);
    this.writeStore(store);
    this.broadcast(restaurantId, "floor_tables", "DELETE", tableId);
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
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    return clone(tenant.categories).sort((a, b) => a.sort_order - b.sort_order);
  }

  async createMenuCategory(input: CreateMenuCategoryInput): Promise<MenuCategory> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    const category: MenuCategory = {
      id: generateId(),
      restaurant_id: input.restaurant_id,
      name: input.name.trim(),
      sort_order: input.sort_order,
    };
    tenant.categories.push(category);
    this.writeStore(store);
    this.broadcast(input.restaurant_id, "menu_categories", "INSERT", category.id);
    return clone(category);
  }

  async updateMenuCategory(
    restaurantId: string,
    categoryId: string,
    patch: Partial<Omit<MenuCategory, "id" | "restaurant_id">>
  ): Promise<MenuCategory> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const index = tenant.categories.findIndex((c) => c.id === categoryId);
    if (index === -1) throw new Error(`Category not found: ${categoryId}`);
    tenant.categories[index] = { ...tenant.categories[index], ...patch };
    this.writeStore(store);
    this.broadcast(restaurantId, "menu_categories", "UPDATE", categoryId);
    return clone(tenant.categories[index]);
  }

  async reorderMenuCategories(
    restaurantId: string,
    orderedIds: string[]
  ): Promise<MenuCategory[]> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
    tenant.categories = tenant.categories
      .map((c) => ({
        ...c,
        sort_order: orderMap.get(c.id) ?? c.sort_order,
      }))
      .sort((a, b) => a.sort_order - b.sort_order);
    this.writeStore(store);
    this.broadcast(restaurantId, "menu_categories", "UPDATE");
    return clone(tenant.categories);
  }

  async deleteMenuCategory(restaurantId: string, categoryId: string): Promise<void> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    tenant.categories = tenant.categories.filter((c) => c.id !== categoryId);
    tenant.menuItems = tenant.menuItems.filter((m) => m.category_id !== categoryId);
    this.writeStore(store);
    this.broadcast(restaurantId, "menu_categories", "DELETE", categoryId);
    this.broadcast(restaurantId, "menu_items", "SYNC");
  }

  async listMenuItems(restaurantId: string): Promise<MenuItem[]> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    return clone(tenant.menuItems);
  }

  async createMenuItem(input: CreateMenuItemInput): Promise<MenuItem> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    const item: MenuItem = {
      id: generateId(),
      ...input,
      name: input.name.trim(),
    };
    tenant.menuItems.push(item);
    this.writeStore(store);
    this.broadcast(input.restaurant_id, "menu_items", "INSERT", item.id);
    return clone(item);
  }

  async updateMenuItem(
    restaurantId: string,
    menuItemId: string,
    patch: Partial<Omit<MenuItem, "id" | "restaurant_id">>
  ): Promise<MenuItem> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const index = tenant.menuItems.findIndex((m) => m.id === menuItemId);
    if (index === -1) throw new Error(`Menu item not found: ${menuItemId}`);
    tenant.menuItems[index] = { ...tenant.menuItems[index], ...patch };
    this.writeStore(store);
    this.broadcast(restaurantId, "menu_items", "UPDATE", menuItemId);
    return clone(tenant.menuItems[index]);
  }

  async deleteMenuItem(restaurantId: string, menuItemId: string): Promise<void> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    tenant.menuItems = tenant.menuItems.filter((m) => m.id !== menuItemId);
    this.writeStore(store);
    this.broadcast(restaurantId, "menu_items", "DELETE", menuItemId);
  }

  async toggleMenuItemAvailability(
    restaurantId: string,
    menuItemId: string,
    isAvailable: boolean
  ): Promise<MenuItem> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const index = tenant.menuItems.findIndex((m) => m.id === menuItemId);
    if (index === -1) throw new Error(`Menu item not found: ${menuItemId}`);
    tenant.menuItems[index] = {
      ...tenant.menuItems[index],
      is_available: isAvailable,
    };
    this.writeStore(store);
    this.broadcast(restaurantId, "menu_items", "UPDATE", menuItemId);
    return clone(tenant.menuItems[index]);
  }

  async listOrders(restaurantId: string): Promise<Order[]> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    return clone(tenant.orders).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  async listOrderItems(restaurantId: string, orderId?: string): Promise<OrderItem[]> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const items = orderId
      ? tenant.orderItems.filter((i) => i.order_id === orderId)
      : tenant.orderItems;
    return clone(items);
  }

  async createOrder(
    input: CreateOrderInput
  ): Promise<{ order: Order; items: OrderItem[] }> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);

    const subtotal = input.items.reduce(
      (sum, item) => sum + item.unit_price * item.quantity,
      0
    );
    const taxAmount = Number((subtotal * tenant.restaurant.tax_rate).toFixed(2));
    const tipAmount = input.tip_amount ?? 0;
    const totalAmount = Number((subtotal + taxAmount + tipAmount).toFixed(2));
    const status: OrderStatus = input.status ?? "pending_staff";
    const nowIso = new Date().toISOString();

    const order: Order = {
      id: generateId(),
      restaurant_id: input.restaurant_id,
      table_id: input.table_id,
      status,
      subtotal,
      tax_amount: taxAmount,
      tip_amount: tipAmount,
      total_amount: totalAmount,
      payment_method: null,
      created_at: nowIso,
      sent_to_kitchen_at: status === "cooking" ? nowIso : null,
    };

    const orderItems: OrderItem[] = input.items.map((item) => ({
      id: generateId(),
      restaurant_id: input.restaurant_id,
      order_id: order.id,
      menu_item_id: item.menu_item_id,
      station_id: item.station_id,
      guest_name: item.guest_name,
      quantity: item.quantity,
      size: item.size,
      spice_level: item.spice_level ?? null,
      unit_price: item.unit_price,
      status: "queued",
    }));

    tenant.orders.unshift(order);
    tenant.orderItems.push(...orderItems);

    const tbl = tenant.tables.find((t) => t.id === input.table_id);
    if (tbl) {
      tbl.status = status === "cooking" ? "serving" : "ordering";
    }

    this.writeStore(store);
    this.broadcast(input.restaurant_id, "orders", "INSERT", order.id);
    this.broadcast(input.restaurant_id, "order_items", "INSERT", order.id);
    if (tbl) {
      this.broadcast(input.restaurant_id, "floor_tables", "UPDATE", tbl.id);
    }

    return { order: clone(order), items: clone(orderItems) };
  }

  async placeOrder(
    input: CreateOrderInput
  ): Promise<{ order: Order; items: OrderItem[] }> {
    return this.createOrder({
      ...input,
      status: "pending_staff",
    });
  }

  async sendOrderToKitchen(restaurantId: string, orderId: string): Promise<Order> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const orderIdx = tenant.orders.findIndex((o) => o.id === orderId);
    if (orderIdx === -1) throw new Error(`Order not found: ${orderId}`);

    const nowIso = new Date().toISOString();
    const updatedOrder: Order = {
      ...tenant.orders[orderIdx],
      status: "cooking",
      sent_to_kitchen_at: nowIso,
    };
    tenant.orders[orderIdx] = updatedOrder;

    tenant.orderItems = tenant.orderItems.map((item) =>
      item.order_id === orderId ? { ...item, status: "preparing" } : item
    );

    const tableIdx = tenant.tables.findIndex((t) => t.id === updatedOrder.table_id);
    if (tableIdx !== -1) {
      tenant.tables[tableIdx] = {
        ...tenant.tables[tableIdx],
        status: "cooking",
      };
    }

    this.writeStore(store);
    this.broadcast(restaurantId, "orders", "UPDATE", orderId);
    this.broadcast(restaurantId, "order_items", "UPDATE", orderId);
    if (tableIdx !== -1) {
      this.broadcast(restaurantId, "floor_tables", "UPDATE", updatedOrder.table_id);
    }
    return clone(updatedOrder);
  }

  async markOrderServed(restaurantId: string, orderId: string): Promise<Order> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const orderIdx = tenant.orders.findIndex((o) => o.id === orderId);
    if (orderIdx === -1) throw new Error(`Order not found: ${orderId}`);

    const updatedOrder: Order = {
      ...tenant.orders[orderIdx],
      status: "served",
      served_at: new Date().toISOString(),
    };
    tenant.orders[orderIdx] = updatedOrder;

    const tableIdx = tenant.tables.findIndex((t) => t.id === updatedOrder.table_id);
    if (tableIdx !== -1) {
      tenant.tables[tableIdx] = {
        ...tenant.tables[tableIdx],
        status: "served",
      };
    }

    this.writeStore(store);
    this.broadcast(restaurantId, "orders", "UPDATE", orderId);
    if (tableIdx !== -1) {
      this.broadcast(restaurantId, "floor_tables", "UPDATE", updatedOrder.table_id);
    }
    return clone(updatedOrder);
  }

  async requestCashPayment(input: RequestCashPaymentInput): Promise<Order> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    const orderIdx = tenant.orders.findIndex((o) => o.id === input.order_id);
    if (orderIdx === -1) throw new Error(`Order not found: ${input.order_id}`);

    const updatedOrder: Order = {
      ...tenant.orders[orderIdx],
      tip_amount: input.tip_amount,
      total_amount: input.total_amount,
      payment_method: "Cash (Pending)",
    };
    tenant.orders[orderIdx] = updatedOrder;

    const tableIdx = tenant.tables.findIndex((t) => t.id === input.table_id);
    if (tableIdx !== -1) {
      tenant.tables[tableIdx] = {
        ...tenant.tables[tableIdx],
        status: "needs_bill",
        needs_waiter: true,
        waiter_called_at: new Date().toISOString(),
      };
    }

    this.writeStore(store);
    this.broadcast(input.restaurant_id, "orders", "UPDATE", updatedOrder.id);
    if (tableIdx !== -1) {
      this.broadcast(input.restaurant_id, "floor_tables", "UPDATE", input.table_id);
    }
    return clone(updatedOrder);
  }

  async payOrder(input: PayOrderInput): Promise<Order> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    const orderIdx = tenant.orders.findIndex((o) => o.id === input.order_id);
    if (orderIdx === -1) throw new Error(`Order not found: ${input.order_id}`);

    const updatedOrder: Order = {
      ...tenant.orders[orderIdx],
      tip_amount: input.tip_amount,
      total_amount: input.total_amount,
      payment_method: input.payment_method,
      status: "paid",
    };
    tenant.orders[orderIdx] = updatedOrder;

    const tableIdx = tenant.tables.findIndex((t) => t.id === input.table_id);
    if (tableIdx !== -1) {
      tenant.tables[tableIdx] = {
        ...tenant.tables[tableIdx],
        status: "available",
        needs_waiter: false,
        waiter_called_at: null,
      };
    }

    this.writeStore(store);
    this.broadcast(input.restaurant_id, "orders", "UPDATE", updatedOrder.id);
    if (tableIdx !== -1) {
      this.broadcast(input.restaurant_id, "floor_tables", "UPDATE", input.table_id);
    }
    return clone(updatedOrder);
  }

  async updateOrderStatus(
    restaurantId: string,
    orderId: string,
    status: OrderStatus,
    extra?: Partial<Pick<Order, "payment_method" | "tip_amount" | "total_amount">>
  ): Promise<Order> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const index = tenant.orders.findIndex((o) => o.id === orderId);
    if (index === -1) throw new Error(`Order not found: ${orderId}`);

    const current = tenant.orders[index];
    const updated: Order = {
      ...current,
      ...extra,
      status,
      sent_to_kitchen_at:
        status === "cooking" && !current.sent_to_kitchen_at
          ? new Date().toISOString()
          : current.sent_to_kitchen_at,
    };
    tenant.orders[index] = updated;
    this.writeStore(store);
    this.broadcast(restaurantId, "orders", "UPDATE", orderId);
    return clone(updated);
  }

  async updateOrderItemStatus(
    restaurantId: string,
    orderItemId: string,
    status: OrderItemStatus
  ): Promise<OrderItem> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const index = tenant.orderItems.findIndex((i) => i.id === orderItemId);
    if (index === -1) throw new Error(`Order item not found: ${orderItemId}`);

    tenant.orderItems[index] = { ...tenant.orderItems[index], status };
    const parentOrderId = tenant.orderItems[index].order_id;
    const siblingItems = tenant.orderItems.filter((i) => i.order_id === parentOrderId);
    if (siblingItems.length > 0 && siblingItems.every((i) => i.status === "ready")) {
      const orderIdx = tenant.orders.findIndex((o) => o.id === parentOrderId);
      if (orderIdx !== -1 && tenant.orders[orderIdx].status === "cooking") {
        tenant.orders[orderIdx] = {
          ...tenant.orders[orderIdx],
          status: "ready",
          ready_at: new Date().toISOString(),
        };
        const tblIdx = tenant.tables.findIndex(
          (t) => t.id === tenant.orders[orderIdx].table_id
        );
        if (tblIdx !== -1) {
          tenant.tables[tblIdx] = { ...tenant.tables[tblIdx], status: "ready" };
          this.broadcast(restaurantId, "floor_tables", "UPDATE", tenant.tables[tblIdx].id);
        }
        this.broadcast(restaurantId, "orders", "UPDATE", parentOrderId);
      }
    }

    this.writeStore(store);
    this.broadcast(restaurantId, "order_items", "UPDATE", orderItemId);
    return clone(tenant.orderItems[index]);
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
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);

    tenant.orderItems = tenant.orderItems.map((item) =>
      item.order_id === orderId && item.station_id === stationId
        ? { ...item, status: "ready" }
        : item
    );

    const siblingItems = tenant.orderItems.filter((i) => i.order_id === orderId);
    if (siblingItems.length > 0 && siblingItems.every((i) => i.status === "ready")) {
      const orderIdx = tenant.orders.findIndex((o) => o.id === orderId);
      if (orderIdx !== -1 && tenant.orders[orderIdx].status === "cooking") {
        tenant.orders[orderIdx] = {
          ...tenant.orders[orderIdx],
          status: "ready",
          ready_at: new Date().toISOString(),
        };
        const tblIdx = tenant.tables.findIndex(
          (t) => t.id === tenant.orders[orderIdx].table_id
        );
        if (tblIdx !== -1) {
          tenant.tables[tblIdx] = { ...tenant.tables[tblIdx], status: "ready" };
          this.broadcast(restaurantId, "floor_tables", "UPDATE", tenant.tables[tblIdx].id);
        }
        this.broadcast(restaurantId, "orders", "UPDATE", orderId);
      }
    }

    this.writeStore(store);
    this.broadcast(restaurantId, "order_items", "UPDATE", orderId);
  }

  async listReviews(restaurantId: string): Promise<Review[]> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    return clone(tenant.reviews).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  async createReview(input: CreateReviewInput): Promise<Review> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    const review: Review = {
      id: generateId(),
      restaurant_id: input.restaurant_id,
      order_id: input.order_id ?? null,
      table_id: input.table_id ?? null,
      rating: input.rating,
      tags: input.tags,
      comment: input.comment,
      created_at: new Date().toISOString(),
    };
    tenant.reviews.unshift(review);
    this.writeStore(store);
    this.broadcast(input.restaurant_id, "reviews", "INSERT", review.id);
    return clone(review);
  }

  async submitReview(input: CreateReviewInput): Promise<Review> {
    return this.createReview(input);
  }

  async listCustomers(restaurantId: string): Promise<Customer[]> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const list = Array.isArray(tenant.customers) ? tenant.customers : [];
    return clone(list).sort(
      (a, b) => new Date(b.last_visit_at).getTime() - new Date(a.last_visit_at).getTime()
    );
  }

  async captureCustomer(input: CaptureCustomerInput): Promise<void> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    if (!Array.isArray(tenant.customers)) tenant.customers = [];

    const normEmail = input.email?.trim().toLowerCase() || null;
    const normPhone = input.phone?.trim() || null;
    if (!normEmail && !normPhone) return;

    const nowIso = new Date().toISOString();
    const spentDelta = Math.max(0, Number(input.spent_delta) || 0);

    const existing = tenant.customers.find(
      (c) =>
        (normEmail && c.email?.toLowerCase() === normEmail) ||
        (normPhone && c.phone === normPhone)
    );

    if (existing) {
      if (input.name.trim()) existing.name = input.name.trim();
      if (normEmail) existing.email = normEmail;
      if (normPhone) existing.phone = normPhone;
      existing.marketing_opt_in = input.marketing_opt_in;
      if (spentDelta > 0) {
        existing.total_spent = Number((existing.total_spent + spentDelta).toFixed(2));
      } else {
        existing.visit_count += 1;
      }
      existing.last_visit_at = nowIso;
    } else {
      tenant.customers.unshift({
        id: generateId(),
        restaurant_id: input.restaurant_id,
        name: input.name.trim() || "Guest",
        email: normEmail,
        phone: normPhone,
        marketing_opt_in: input.marketing_opt_in,
        visit_count: 1,
        total_spent: spentDelta,
        last_visit_at: nowIso,
        created_at: nowIso,
      });
    }

    this.writeStore(store);
    this.broadcast(input.restaurant_id, "customers", "UPDATE");
  }

  async deleteCustomer(restaurantId: string, customerId: string): Promise<void> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    if (!Array.isArray(tenant.customers)) tenant.customers = [];
    tenant.customers = tenant.customers.filter((c) => c.id !== customerId);
    this.writeStore(store);
    this.broadcast(restaurantId, "customers", "DELETE", customerId);
  }

  async listGameSessions(restaurantId: string): Promise<GameSession[]> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    return clone(tenant.gameSessions);
  }

  async createGameSession(input: CreateGameSessionInput): Promise<GameSession> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    const session: GameSession = {
      id: generateId(),
      restaurant_id: input.restaurant_id,
      table_id: input.table_id,
      opponent_table_id: input.opponent_table_id ?? null,
      scores_json: input.scores_json ?? {},
      status: input.status ?? "waiting",
    };
    tenant.gameSessions.push(session);
    this.writeStore(store);
    this.broadcast(input.restaurant_id, "game_sessions", "INSERT", session.id);
    return clone(session);
  }

  async upsertGameSession(input: CreateGameSessionInput): Promise<GameSession> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    const existing = tenant.gameSessions.find(
      (g) =>
        g.status !== "completed" &&
        ((g.table_id === input.table_id &&
          g.opponent_table_id === (input.opponent_table_id ?? null)) ||
          (input.opponent_table_id &&
            g.table_id === input.opponent_table_id &&
            g.opponent_table_id === input.table_id))
    );

    if (existing) {
      existing.status = input.status ?? existing.status;
      if (input.scores_json) {
        existing.scores_json = { ...existing.scores_json, ...input.scores_json };
      }
      this.writeStore(store);
      this.broadcast(input.restaurant_id, "game_sessions", "UPDATE", existing.id);
      return clone(existing);
    }

    return this.createGameSession(input);
  }

  async submitGameScore(input: SubmitGameScoreInput): Promise<GameSession> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, input.restaurant_id);
    const index = tenant.gameSessions.findIndex((g) => g.id === input.session_id);
    if (index === -1) throw new Error(`Game session not found: ${input.session_id}`);

    const session = tenant.gameSessions[index];
    const updated: GameSession = {
      ...session,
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
    };
    tenant.gameSessions[index] = updated;
    this.writeStore(store);
    this.broadcast(input.restaurant_id, "game_sessions", "UPDATE", updated.id);
    return clone(updated);
  }

  async updateGameSession(
    restaurantId: string,
    sessionId: string,
    patch: Partial<Omit<GameSession, "id" | "restaurant_id">>
  ): Promise<GameSession> {
    const store = this.readStore();
    const tenant = this.requireTenant(store, restaurantId);
    const index = tenant.gameSessions.findIndex((g) => g.id === sessionId);
    if (index === -1) throw new Error(`Game session not found: ${sessionId}`);
    tenant.gameSessions[index] = { ...tenant.gameSessions[index], ...patch };
    this.writeStore(store);
    this.broadcast(restaurantId, "game_sessions", "UPDATE", sessionId);
    return clone(tenant.gameSessions[index]);
  }

  subscribeToRestaurant(
    restaurantId: string,
    onEvent: (event: RealtimeMessage) => void
  ): RealtimeUnsubscribe {
    let listeners = this.localListeners.get(restaurantId);
    if (!listeners) {
      listeners = new Set();
      this.localListeners.set(restaurantId, listeners);
    }
    listeners.add(onEvent);

    // Ensure BroadcastChannel is open for cross-tab sync keyed by restaurant_id
    this.getChannel(restaurantId);

    return () => {
      const current = this.localListeners.get(restaurantId);
      if (!current) return;
      current.delete(onEvent);
      if (current.size === 0) {
        this.localListeners.delete(restaurantId);
        const channelKey = `tableos:restaurant:${restaurantId}`;
        const ch = this.channels.get(channelKey);
        if (ch) {
          ch.close();
          this.channels.delete(channelKey);
        }
      }
    };
  }
}
