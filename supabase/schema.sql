-- ============================================================================
-- TableOS — Multi-Tenant Restaurant Operating System SaaS
-- Supabase PostgreSQL Schema & Strict Row Level Security (RLS) Migration
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. CORE TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.restaurants (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id                 UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name                     TEXT NOT NULL,
  slug                     TEXT NOT NULL UNIQUE,
  brand_color              TEXT NOT NULL DEFAULT '#F25C2A',
  logo_url                 TEXT,
  currency                 TEXT NOT NULL DEFAULT '₹',
  tax_rate                 NUMERIC(5, 4) NOT NULL DEFAULT 0.0500,
  wifi_ssid                TEXT,
  wifi_password            TEXT,
  enabled_features_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
  plan_tier                TEXT NOT NULL DEFAULT 'free'
                           CHECK (plan_tier IN ('free', 'pro', 'enterprise')),
  subscription_status      TEXT NOT NULL DEFAULT 'trialing'
                           CHECK (subscription_status IN ('trialing', 'active', 'past_due', 'canceled')),
  billing_provider         TEXT CHECK (billing_provider IN ('razorpay', 'stripe')),
  provider_customer_id     TEXT,
  provider_subscription_id TEXT,
  current_period_end       TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.restaurant_members (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  user_id        UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name           TEXT NOT NULL DEFAULT 'Team Member',
  email          TEXT NOT NULL DEFAULT '',
  role           TEXT NOT NULL CHECK (role IN ('owner', 'staff', 'kitchen')),
  pin_code       TEXT CHECK (pin_code IS NULL OR pin_code ~ '^[0-9]{4}$'),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.restaurant_members
  ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT 'Team Member',
  ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS pin_code TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.restaurant_members
  ALTER COLUMN user_id DROP NOT NULL;

CREATE TABLE IF NOT EXISTS public.kitchen_stations (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  sort_order     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.floor_tables (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id    UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_number     INTEGER NOT NULL,
  label            TEXT NOT NULL,
  capacity         INTEGER NOT NULL DEFAULT 4 CHECK (capacity > 0),
  shape            TEXT NOT NULL DEFAULT 'square'
                   CHECK (shape IN ('square', 'round', 'rect')),
  pos_x            NUMERIC(7, 2) NOT NULL DEFAULT 0,
  pos_y            NUMERIC(7, 2) NOT NULL DEFAULT 0,
  status           TEXT NOT NULL DEFAULT 'available'
                   CHECK (status IN ('available', 'idle', 'occupied', 'ordering', 'cooking', 'ready', 'serving', 'served', 'needs_bill')),
  needs_waiter     BOOLEAN NOT NULL DEFAULT false,
  waiter_called_at TIMESTAMPTZ,
  UNIQUE (restaurant_id, table_number)
);

CREATE TABLE IF NOT EXISTS public.menu_categories (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  sort_order     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.menu_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category_id    UUID NOT NULL REFERENCES public.menu_categories(id) ON DELETE CASCADE,
  station_id     UUID REFERENCES public.kitchen_stations(id) ON DELETE SET NULL,
  name           TEXT NOT NULL,
  description    TEXT NOT NULL DEFAULT '',
  price_half     NUMERIC(10, 2),
  price_full     NUMERIC(10, 2) NOT NULL CHECK (price_full >= 0),
  allergens      TEXT[] NOT NULL DEFAULT '{}',
  spice_options  TEXT[] NOT NULL DEFAULT '{}',
  image_url      TEXT,
  is_deal        BOOLEAN NOT NULL DEFAULT false,
  is_available   BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.orders (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id      UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_id           UUID NOT NULL REFERENCES public.floor_tables(id) ON DELETE CASCADE,
  status             TEXT NOT NULL DEFAULT 'pending_staff'
                     CHECK (status IN ('pending_staff', 'cooking', 'ready', 'served', 'paid')),
  subtotal           NUMERIC(10, 2) NOT NULL DEFAULT 0,
  tax_amount         NUMERIC(10, 2) NOT NULL DEFAULT 0,
  tip_amount         NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_amount       NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_method     TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_to_kitchen_at TIMESTAMPTZ,
  ready_at           TIMESTAMPTZ,
  served_at          TIMESTAMPTZ
);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS ready_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS served_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.order_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id       UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id   UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
  station_id     UUID REFERENCES public.kitchen_stations(id) ON DELETE SET NULL,
  guest_name     TEXT NOT NULL DEFAULT 'Guest',
  quantity       INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  size           TEXT NOT NULL DEFAULT 'full' CHECK (size IN ('half', 'full')),
  spice_level    TEXT,
  unit_price     NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  status         TEXT NOT NULL DEFAULT 'queued'
                 CHECK (status IN ('queued', 'preparing', 'ready'))
);

-- Idempotent migration so deleting a menu_item never fails with FK violation (23503)
ALTER TABLE public.order_items
  ALTER COLUMN menu_item_id DROP NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'order_items'
      AND constraint_name = 'order_items_menu_item_id_fkey'
  ) THEN
    ALTER TABLE public.order_items DROP CONSTRAINT order_items_menu_item_id_fkey;
  END IF;
  ALTER TABLE public.order_items
    ADD CONSTRAINT order_items_menu_item_id_fkey
    FOREIGN KEY (menu_item_id) REFERENCES public.menu_items(id) ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.reviews (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id       UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  table_id       UUID REFERENCES public.floor_tables(id) ON DELETE SET NULL,
  rating         INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  tags           TEXT[] NOT NULL DEFAULT '{}',
  comment        TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.game_sessions (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id      UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_id           UUID NOT NULL REFERENCES public.floor_tables(id) ON DELETE CASCADE,
  opponent_table_id  UUID REFERENCES public.floor_tables(id) ON DELETE SET NULL,
  scores_json        JSONB NOT NULL DEFAULT '{}'::jsonb,
  status             TEXT NOT NULL DEFAULT 'waiting'
                     CHECK (status IN ('waiting', 'active', 'completed'))
);

CREATE TABLE IF NOT EXISTS public.customers (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id     UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  email             TEXT,
  phone             TEXT,
  marketing_opt_in  BOOLEAN NOT NULL DEFAULT true,
  visit_count       INTEGER NOT NULL DEFAULT 1,
  total_spent       NUMERIC(10, 2) NOT NULL DEFAULT 0,
  last_visit_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Dedicated server-only payment credentials table (never exposed on public `restaurants`)
CREATE TABLE IF NOT EXISTS public.restaurant_payment_configs (
  restaurant_id           UUID PRIMARY KEY REFERENCES public.restaurants(id) ON DELETE CASCADE,
  razorpay_key_id         TEXT,
  razorpay_key_secret_enc TEXT,
  online_payments_enabled BOOLEAN NOT NULL DEFAULT false,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. INDEXES FOR MULTI-TENANT PERFORMANCE
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_restaurants_slug ON public.restaurants(slug);
CREATE INDEX IF NOT EXISTS idx_restaurants_owner ON public.restaurants(owner_id);

CREATE INDEX IF NOT EXISTS idx_restaurant_members_restaurant ON public.restaurant_members(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_members_user ON public.restaurant_members(user_id);

CREATE INDEX IF NOT EXISTS idx_kitchen_stations_restaurant ON public.kitchen_stations(restaurant_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_floor_tables_restaurant ON public.floor_tables(restaurant_id, table_number);
CREATE INDEX IF NOT EXISTS idx_menu_categories_restaurant ON public.menu_categories(restaurant_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant ON public.menu_items(restaurant_id, category_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_station ON public.menu_items(restaurant_id, station_id);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status ON public.orders(restaurant_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_table ON public.orders(restaurant_id, table_id);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_items_restaurant_order ON public.order_items(restaurant_id, order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_restaurant_station ON public.order_items(restaurant_id, station_id, status);

CREATE INDEX IF NOT EXISTS idx_reviews_restaurant ON public.reviews(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_sessions_restaurant ON public.game_sessions(restaurant_id, status);
CREATE INDEX IF NOT EXISTS idx_customers_restaurant ON public.customers(restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_restaurant_email
  ON public.customers(restaurant_id, lower(email))
  WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_restaurant_phone
  ON public.customers(restaurant_id, phone)
  WHERE phone IS NOT NULL;

-- ============================================================================
-- 3. RLS HELPER FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_restaurant_member(p_restaurant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.restaurant_members rm
    WHERE rm.restaurant_id = p_restaurant_id
      AND rm.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.restaurants r
    WHERE r.id = p_restaurant_id
      AND r.owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_restaurant_role(p_restaurant_id UUID, p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.restaurant_members rm
    WHERE rm.restaurant_id = p_restaurant_id
      AND rm.user_id = auth.uid()
      AND rm.role = ANY(p_roles)
  )
  OR (
    'owner' = ANY(p_roles)
    AND EXISTS (
      SELECT 1
      FROM public.restaurants r
      WHERE r.id = p_restaurant_id
        AND r.owner_id = auth.uid()
    )
  );
$$;

-- ============================================================================
-- 4. ENABLE STRICT ROW LEVEL SECURITY (RLS) ON ALL TABLES
-- ============================================================================

ALTER TABLE public.restaurants        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_stations   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.floor_tables       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_sessions              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_payment_configs ENABLE ROW LEVEL SECURITY;

-- Base schema & table grants so fresh Supabase projects never hit 42501 permission denied
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON public.restaurants, public.kitchen_stations, public.menu_categories, public.menu_items TO anon;
GRANT SELECT, INSERT, UPDATE ON public.floor_tables, public.orders, public.order_items, public.game_sessions TO anon;
GRANT SELECT, INSERT ON public.reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

-- Strictly deny all anon & direct browser access to restaurant_payment_configs (service_role API routes only)
REVOKE ALL ON public.restaurant_payment_configs FROM anon, authenticated;
GRANT ALL ON public.restaurant_payment_configs TO service_role;

-- ----------------------------------------------------------------------------
-- restaurants
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "restaurants_public_read_by_slug" ON public.restaurants;
CREATE POLICY "restaurants_public_read_by_slug"
  ON public.restaurants FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "restaurants_owner_insert" ON public.restaurants;
CREATE POLICY "restaurants_owner_insert"
  ON public.restaurants FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS "restaurants_owner_update" ON public.restaurants;
CREATE POLICY "restaurants_owner_update"
  ON public.restaurants FOR UPDATE
  USING (public.has_restaurant_role(id, ARRAY['owner']))
  WITH CHECK (public.has_restaurant_role(id, ARRAY['owner']));

DROP POLICY IF EXISTS "restaurants_owner_delete" ON public.restaurants;
CREATE POLICY "restaurants_owner_delete"
  ON public.restaurants FOR DELETE
  USING (public.has_restaurant_role(id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- restaurant_members (strictly hidden from anon — PIN verification is server-only)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "members_select_same_restaurant" ON public.restaurant_members;
CREATE POLICY "members_select_same_restaurant"
  ON public.restaurant_members FOR SELECT
  USING (public.is_restaurant_member(restaurant_id));

DROP POLICY IF EXISTS "members_owner_manage" ON public.restaurant_members;
CREATE POLICY "members_owner_manage"
  ON public.restaurant_members FOR ALL
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.has_restaurant_role(restaurant_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- kitchen_stations
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "kitchen_stations_read" ON public.kitchen_stations;
CREATE POLICY "kitchen_stations_read"
  ON public.kitchen_stations FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "kitchen_stations_owner_manage" ON public.kitchen_stations;
CREATE POLICY "kitchen_stations_owner_manage"
  ON public.kitchen_stations FOR ALL
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.has_restaurant_role(restaurant_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- floor_tables
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "floor_tables_read" ON public.floor_tables;
CREATE POLICY "floor_tables_read"
  ON public.floor_tables FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "floor_tables_owner_insert_delete" ON public.floor_tables;
CREATE POLICY "floor_tables_owner_insert_delete"
  ON public.floor_tables FOR INSERT
  WITH CHECK (public.has_restaurant_role(restaurant_id, ARRAY['owner']));

DROP POLICY IF EXISTS "floor_tables_owner_delete" ON public.floor_tables;
CREATE POLICY "floor_tables_owner_delete"
  ON public.floor_tables FOR DELETE
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']));

DROP POLICY IF EXISTS "floor_tables_staff_or_guest_update" ON public.floor_tables;
CREATE POLICY "floor_tables_staff_or_guest_update"
  ON public.floor_tables FOR UPDATE
  USING (
    public.has_restaurant_role(restaurant_id, ARRAY['owner', 'staff'])
    OR auth.role() = 'anon'
  )
  WITH CHECK (
    public.has_restaurant_role(restaurant_id, ARRAY['owner', 'staff'])
    OR auth.role() = 'anon'
  );

-- ----------------------------------------------------------------------------
-- menu_categories
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "menu_categories_public_read" ON public.menu_categories;
CREATE POLICY "menu_categories_public_read"
  ON public.menu_categories FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "menu_categories_owner_manage" ON public.menu_categories;
CREATE POLICY "menu_categories_owner_manage"
  ON public.menu_categories FOR ALL
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.has_restaurant_role(restaurant_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- menu_items
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "menu_items_public_read" ON public.menu_items;
CREATE POLICY "menu_items_public_read"
  ON public.menu_items FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "menu_items_staff_manage" ON public.menu_items;
CREATE POLICY "menu_items_staff_manage"
  ON public.menu_items FOR ALL
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner', 'staff']))
  WITH CHECK (public.has_restaurant_role(restaurant_id, ARRAY['owner', 'staff']));

-- ----------------------------------------------------------------------------
-- orders
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "orders_select_tenant" ON public.orders;
CREATE POLICY "orders_select_tenant"
  ON public.orders FOR SELECT
  USING (
    public.is_restaurant_member(restaurant_id)
    OR auth.role() = 'anon'
  );

DROP POLICY IF EXISTS "orders_insert_tenant" ON public.orders;
CREATE POLICY "orders_insert_tenant"
  ON public.orders FOR INSERT
  WITH CHECK (
    public.is_restaurant_member(restaurant_id)
    OR auth.role() = 'anon'
  );

DROP POLICY IF EXISTS "orders_update_staff_or_guest" ON public.orders;
CREATE POLICY "orders_update_staff_or_guest"
  ON public.orders FOR UPDATE
  USING (
    public.has_restaurant_role(restaurant_id, ARRAY['owner', 'staff', 'kitchen'])
    OR (auth.role() = 'anon' AND status <> 'paid')
  )
  WITH CHECK (
    public.has_restaurant_role(restaurant_id, ARRAY['owner', 'staff', 'kitchen'])
    OR (auth.role() = 'anon' AND status <> 'paid')
  );

DROP POLICY IF EXISTS "orders_delete_owner" ON public.orders;
CREATE POLICY "orders_delete_owner"
  ON public.orders FOR DELETE
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- order_items
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "order_items_select_tenant" ON public.order_items;
CREATE POLICY "order_items_select_tenant"
  ON public.order_items FOR SELECT
  USING (
    public.is_restaurant_member(restaurant_id)
    OR auth.role() = 'anon'
  );

DROP POLICY IF EXISTS "order_items_insert_tenant" ON public.order_items;
CREATE POLICY "order_items_insert_tenant"
  ON public.order_items FOR INSERT
  WITH CHECK (
    public.is_restaurant_member(restaurant_id)
    OR auth.role() = 'anon'
  );

DROP POLICY IF EXISTS "order_items_update_tenant" ON public.order_items;
CREATE POLICY "order_items_update_tenant"
  ON public.order_items FOR UPDATE
  USING (
    public.has_restaurant_role(restaurant_id, ARRAY['owner', 'staff', 'kitchen'])
    OR auth.role() = 'anon'
  )
  WITH CHECK (
    public.has_restaurant_role(restaurant_id, ARRAY['owner', 'staff', 'kitchen'])
    OR auth.role() = 'anon'
  );

DROP POLICY IF EXISTS "order_items_delete_staff" ON public.order_items;
CREATE POLICY "order_items_delete_staff"
  ON public.order_items FOR DELETE
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner', 'staff']));

-- ----------------------------------------------------------------------------
-- reviews
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "reviews_select_tenant" ON public.reviews;
CREATE POLICY "reviews_select_tenant"
  ON public.reviews FOR SELECT
  USING (
    public.is_restaurant_member(restaurant_id)
    OR auth.role() = 'anon'
  );

DROP POLICY IF EXISTS "reviews_insert_guest" ON public.reviews;
CREATE POLICY "reviews_insert_guest"
  ON public.reviews FOR INSERT
  WITH CHECK (
    public.is_restaurant_member(restaurant_id)
    OR auth.role() = 'anon'
  );

DROP POLICY IF EXISTS "reviews_delete_owner" ON public.reviews;
CREATE POLICY "reviews_delete_owner"
  ON public.reviews FOR DELETE
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- game_sessions
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "game_sessions_select_tenant" ON public.game_sessions;
CREATE POLICY "game_sessions_select_tenant"
  ON public.game_sessions FOR SELECT
  USING (
    public.is_restaurant_member(restaurant_id)
    OR auth.role() = 'anon'
  );

DROP POLICY IF EXISTS "game_sessions_insert_tenant" ON public.game_sessions;
CREATE POLICY "game_sessions_insert_tenant"
  ON public.game_sessions FOR INSERT
  WITH CHECK (
    public.is_restaurant_member(restaurant_id)
    OR auth.role() = 'anon'
  );

DROP POLICY IF EXISTS "game_sessions_update_tenant" ON public.game_sessions;
CREATE POLICY "game_sessions_update_tenant"
  ON public.game_sessions FOR UPDATE
  USING (
    public.is_restaurant_member(restaurant_id)
    OR auth.role() = 'anon'
  )
  WITH CHECK (
    public.is_restaurant_member(restaurant_id)
    OR auth.role() = 'anon'
  );

-- ----------------------------------------------------------------------------
-- customers (STRICTLY owner-only; anon guests capture via /api/customers/capture)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "customers_owner_select" ON public.customers;
CREATE POLICY "customers_owner_select"
  ON public.customers FOR SELECT
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']));

DROP POLICY IF EXISTS "customers_owner_update" ON public.customers;
CREATE POLICY "customers_owner_update"
  ON public.customers FOR UPDATE
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.has_restaurant_role(restaurant_id, ARRAY['owner']));

DROP POLICY IF EXISTS "customers_owner_delete" ON public.customers;
CREATE POLICY "customers_owner_delete"
  ON public.customers FOR DELETE
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- restaurant_payment_configs (STRICTLY server-only via service_role; deny all browser access)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "restaurant_payment_configs_deny_all" ON public.restaurant_payment_configs;
CREATE POLICY "restaurant_payment_configs_deny_all"
  ON public.restaurant_payment_configs FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

-- ============================================================================
-- 4B. COLUMN-LEVEL ANON GUARD TRIGGERS (prevent guest tampering)
-- ============================================================================

-- Prevent anon guests from modifying floor table layout/metadata (only waiter calls & status allowed)
CREATE OR REPLACE FUNCTION public.guard_anon_floor_table_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.role() = 'anon' THEN
    IF NEW.restaurant_id IS DISTINCT FROM OLD.restaurant_id
       OR NEW.table_number IS DISTINCT FROM OLD.table_number
       OR NEW.label IS DISTINCT FROM OLD.label
       OR NEW.capacity IS DISTINCT FROM OLD.capacity
       OR NEW.shape IS DISTINCT FROM OLD.shape
       OR NEW.pos_x IS DISTINCT FROM OLD.pos_x
       OR NEW.pos_y IS DISTINCT FROM OLD.pos_y THEN
      RAISE EXCEPTION 'Guests cannot modify floor table layout or metadata';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_anon_floor_table_update ON public.floor_tables;
CREATE TRIGGER trg_guard_anon_floor_table_update
  BEFORE UPDATE ON public.floor_tables
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_anon_floor_table_update();

-- Prevent anon guests from directly marking orders paid or tampering with subtotal/tax
CREATE OR REPLACE FUNCTION public.guard_anon_order_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.role() = 'anon' THEN
    IF NEW.status = 'paid'
       OR NEW.restaurant_id IS DISTINCT FROM OLD.restaurant_id
       OR NEW.table_id IS DISTINCT FROM OLD.table_id
       OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
       OR NEW.tax_amount IS DISTINCT FROM OLD.tax_amount THEN
      RAISE EXCEPTION 'Guests cannot mark orders paid or modify authoritative totals';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_anon_order_update ON public.orders;
CREATE TRIGGER trg_guard_anon_order_update
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_anon_order_update();

-- ============================================================================
-- 5. SUPABASE REALTIME PUBLICATION (idempotent per table)
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
  realtime_tables TEXT[] := ARRAY[
    'restaurants',
    'kitchen_stations',
    'floor_tables',
    'menu_categories',
    'menu_items',
    'orders',
    'order_items',
    'reviews',
    'game_sessions',
    'customers'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY realtime_tables LOOP
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END;
    END LOOP;
  END IF;
END $$;
