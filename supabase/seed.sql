-- ============================================================================
-- TableOS — Demo Tenants Seed Script (Zaika & Bella Napoli)
-- Run AFTER supabase/schema.sql on a fresh Supabase PostgreSQL instance.
-- Safe to re-run (uses ON CONFLICT DO NOTHING).
-- ============================================================================

-- 1. RESTAURANTS
INSERT INTO public.restaurants (
  id, owner_id, name, slug, brand_color, logo_url, currency, tax_rate,
  wifi_ssid, wifi_password, enabled_features_json, plan_tier,
  subscription_status, billing_provider, provider_customer_id,
  provider_subscription_id, current_period_end
) VALUES
(
  '11111111-1111-4111-8111-111111111101',
  NULL,
  'Zaika',
  'zaika',
  '#F25C2A',
  NULL,
  '₹',
  0.0500,
  'Zaika-Guest-5G',
  'spice2026',
  '{"wifi_share":true,"rewards":true,"spice_quiz_games":true,"split_billing":true,"custom_branding":true}'::jsonb,
  'pro',
  'active',
  'razorpay',
  'cust_zaika_demo',
  'sub_zaika_pro_demo',
  now() + interval '30 days'
),
(
  '22222222-2222-4222-8222-222222222101',
  NULL,
  'Bella Napoli',
  'bella-napoli',
  '#D9381E',
  NULL,
  '$',
  0.0850,
  'BellaNapoli-Guest',
  'forno1988',
  '{"wifi_share":true,"rewards":true,"spice_quiz_games":true,"split_billing":true,"custom_branding":true}'::jsonb,
  'pro',
  'active',
  'stripe',
  'cus_bella_demo',
  'sub_bella_pro_demo',
  now() + interval '30 days'
)
ON CONFLICT (id) DO NOTHING;

-- 2. KITCHEN STATIONS
INSERT INTO public.kitchen_stations (id, restaurant_id, name, sort_order) VALUES
  -- Zaika
  ('11111111-1111-4111-8111-111111111201', '11111111-1111-4111-8111-111111111101', 'Tandoor', 1),
  ('11111111-1111-4111-8111-111111111202', '11111111-1111-4111-8111-111111111101', 'Curry', 2),
  ('11111111-1111-4111-8111-111111111203', '11111111-1111-4111-8111-111111111101', 'Drinks', 3),
  -- Bella Napoli
  ('22222222-2222-4222-8222-222222222201', '22222222-2222-4222-8222-222222222101', 'Wood Oven', 1),
  ('22222222-2222-4222-8222-222222222202', '22222222-2222-4222-8222-222222222101', 'Pasta', 2),
  ('22222222-2222-4222-8222-222222222203', '22222222-2222-4222-8222-222222222101', 'Bar', 3)
ON CONFLICT (id) DO NOTHING;

-- 3. FLOOR TABLES
INSERT INTO public.floor_tables (
  id, restaurant_id, table_number, label, capacity, shape, pos_x, pos_y, status, needs_waiter, waiter_called_at
) VALUES
  -- Zaika (6 tables)
  ('11111111-1111-4111-8111-111111111401', '11111111-1111-4111-8111-111111111101', 1, 'T1 · Window', 2, 'round', 80, 80, 'available', false, NULL),
  ('11111111-1111-4111-8111-111111111402', '11111111-1111-4111-8111-111111111101', 2, 'T2 · Courtyard', 4, 'square', 280, 80, 'cooking', false, NULL),
  ('11111111-1111-4111-8111-111111111403', '11111111-1111-4111-8111-111111111101', 3, 'T3 · Center', 4, 'square', 480, 80, 'ordering', true, now() - interval '2 minutes'),
  ('11111111-1111-4111-8111-111111111404', '11111111-1111-4111-8111-111111111101', 4, 'T4 · Family Booth', 6, 'rect', 120, 260, 'occupied', false, NULL),
  ('11111111-1111-4111-8111-111111111405', '11111111-1111-4111-8111-111111111101', 5, 'T5 · Tandoor View', 4, 'round', 340, 260, 'needs_bill', false, NULL),
  ('11111111-1111-4111-8111-111111111406', '11111111-1111-4111-8111-111111111101', 6, 'T6 · Chef''s Table', 8, 'rect', 540, 260, 'available', false, NULL),
  -- Bella Napoli (6 tables)
  ('22222222-2222-4222-8222-222222222401', '22222222-2222-4222-8222-222222222101', 1, 'T1 · Patio', 2, 'round', 80, 80, 'cooking', false, NULL),
  ('22222222-2222-4222-8222-222222222402', '22222222-2222-4222-8222-222222222101', 2, 'T2 · Oven Side', 4, 'square', 280, 80, 'available', false, NULL),
  ('22222222-2222-4222-8222-222222222403', '22222222-2222-4222-8222-222222222101', 3, 'T3 · Wine Wall', 4, 'square', 480, 80, 'occupied', false, NULL),
  ('22222222-2222-4222-8222-222222222404', '22222222-2222-4222-8222-222222222101', 4, 'T4 · Piazza', 6, 'rect', 120, 260, 'ordering', true, now() - interval '1 minute'),
  ('22222222-2222-4222-8222-222222222405', '22222222-2222-4222-8222-222222222101', 5, 'T5 · Corner Bistro', 2, 'round', 340, 260, 'available', false, NULL),
  ('22222222-2222-4222-8222-222222222406', '22222222-2222-4222-8222-222222222101', 6, 'T6 · La Famiglia', 8, 'rect', 540, 260, 'available', false, NULL)
ON CONFLICT (id) DO NOTHING;

-- 4. MENU CATEGORIES
INSERT INTO public.menu_categories (id, restaurant_id, name, sort_order) VALUES
  -- Zaika
  ('11111111-1111-4111-8111-111111111301', '11111111-1111-4111-8111-111111111101', 'Tandoor Starters', 1),
  ('11111111-1111-4111-8111-111111111302', '11111111-1111-4111-8111-111111111101', 'Signature Curries', 2),
  ('11111111-1111-4111-8111-111111111303', '11111111-1111-4111-8111-111111111101', 'Artisan Breads', 3),
  ('11111111-1111-4111-8111-111111111304', '11111111-1111-4111-8111-111111111101', 'Drinks & Desserts', 4),
  -- Bella Napoli
  ('22222222-2222-4222-8222-222222222301', '22222222-2222-4222-8222-222222222101', 'Antipasti', 1),
  ('22222222-2222-4222-8222-222222222302', '22222222-2222-4222-8222-222222222101', 'Neapolitan Pizza', 2),
  ('22222222-2222-4222-8222-222222222303', '22222222-2222-4222-8222-222222222101', 'Handmade Pasta', 3),
  ('22222222-2222-4222-8222-222222222304', '22222222-2222-4222-8222-222222222101', 'Dolci & Bar', 4)
ON CONFLICT (id) DO NOTHING;

-- 5. MENU ITEMS
INSERT INTO public.menu_items (
  id, restaurant_id, category_id, station_id, name, description, price_half, price_full, allergens, spice_options, is_deal, is_available
) VALUES
  -- Zaika Indian Menu
  ('11111111-1111-4111-8111-111111111501', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111301', '11111111-1111-4111-8111-111111111201', 'Tandoori Paneer Tikka', 'Char-grilled cottage cheese marinated in hung curd, Kashmiri chili & ajwain.', 210, 360, ARRAY['Dairy'], ARRAY['Mild','Medium','Spicy'], false, true),
  ('11111111-1111-4111-8111-111111111502', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111301', '11111111-1111-4111-8111-111111111201', 'Smoked Murgh Malai Tikka', 'Velvety cardamom-cream chicken morsels finished in the clay oven.', 240, 420, ARRAY['Dairy','Nuts'], ARRAY['Mild','Medium'], true, true),
  ('11111111-1111-4111-8111-111111111503', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111302', '11111111-1111-4111-8111-111111111202', 'Paneer Makhani', 'Silky heirloom tomato & cashew makhani gravy simmered with fenugreek and butter.', 240, 395, ARRAY['Dairy','Nuts'], ARRAY['Mild','Medium','Spicy'], true, true),
  ('11111111-1111-4111-8111-111111111504', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111302', '11111111-1111-4111-8111-111111111202', 'Dal Makhani', '24-hour slow-simmered black urad lentils finished with white butter and cream.', 195, 345, ARRAY['Dairy'], ARRAY['Mild','Medium'], false, true),
  ('11111111-1111-4111-8111-111111111505', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111302', '11111111-1111-4111-8111-111111111202', 'Old Delhi Butter Chicken', 'Tandoor-roasted chicken tikka folded into tangy charred-tomato velvet gravy.', 275, 465, ARRAY['Dairy','Nuts'], ARRAY['Mild','Medium','Spicy'], false, true),
  ('11111111-1111-4111-8111-111111111507', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111303', '11111111-1111-4111-8111-111111111201', 'Garlic Naan', 'Blistered sourdough naan brushed with roasted garlic confit and coriander butter.', NULL, 95, ARRAY['Gluten','Dairy'], ARRAY[]::text[], false, true),
  ('11111111-1111-4111-8111-111111111508', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111303', '11111111-1111-4111-8111-111111111201', 'Tandoori Roti', 'Crisp whole-wheat flatbread baked against blazing clay tandoor walls.', NULL, 55, ARRAY['Gluten'], ARRAY[]::text[], false, true),
  ('11111111-1111-4111-8111-111111111509', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111304', '11111111-1111-4111-8111-111111111203', 'Mango Lassi', 'Alphonso mango churned with house-set yogurt, saffron strands & pistachio dust.', NULL, 165, ARRAY['Dairy','Nuts'], ARRAY[]::text[], true, true),
  ('11111111-1111-4111-8111-111111111510', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111304', '11111111-1111-4111-8111-111111111203', 'Gulab Jamun', 'Warm khoya dumplings steeped in rose-cardamom syrup (2 pcs).', NULL, 145, ARRAY['Dairy','Gluten','Nuts'], ARRAY[]::text[], false, true),
  -- Bella Napoli Italian Menu
  ('22222222-2222-4222-8222-222222222501', '22222222-2222-4222-8222-222222222101', '22222222-2222-4222-8222-222222222301', '22222222-2222-4222-8222-222222222201', 'Burrata & Heirloom Bruschetta', 'Wood-charred sourdough topped with Pugliese burrata, basil oil & sweet cherry tomatoes.', NULL, 14, ARRAY['Gluten','Dairy'], ARRAY[]::text[], false, true),
  ('22222222-2222-4222-8222-222222222502', '22222222-2222-4222-8222-222222222101', '22222222-2222-4222-8222-222222222302', '22222222-2222-4222-8222-222222222201', 'Margherita Verace DOP', 'San Marzano tomatoes, fior di latte mozzarella, fresh basil & cold-pressed olive oil.', NULL, 18, ARRAY['Gluten','Dairy'], ARRAY['Mild','Spicy'], true, true),
  ('22222222-2222-4222-8222-222222222503', '22222222-2222-4222-8222-222222222101', '22222222-2222-4222-8222-222222222302', '22222222-2222-4222-8222-222222222201', 'Diavola Piccante', 'Spicy Calabrian salami, smoked provola, crushed chili flakes & wild oregano.', NULL, 21, ARRAY['Gluten','Dairy'], ARRAY['Medium','Spicy'], false, true),
  ('22222222-2222-4222-8222-222222222505', '22222222-2222-4222-8222-222222222101', '22222222-2222-4222-8222-222222222303', '22222222-2222-4222-8222-222222222202', 'Cacio e Pepe', 'Bronze-die tonnarelli tossed in emulsified 24-month Pecorino Romano & cracked pepper.', 13, 20, ARRAY['Gluten','Dairy'], ARRAY['Mild','Medium'], false, true),
  ('22222222-2222-4222-8222-222222222508', '22222222-2222-4222-8222-222222222101', '22222222-2222-4222-8222-222222222304', '22222222-2222-4222-8222-222222222203', 'Classic Tiramisu', 'Espresso-soaked savoiardi layered with whipped mascarpone and dark cocoa.', NULL, 11, ARRAY['Gluten','Dairy'], ARRAY[]::text[], false, true),
  ('22222222-2222-4222-8222-222222222509', '22222222-2222-4222-8222-222222222101', '22222222-2222-4222-8222-222222222304', '22222222-2222-4222-8222-222222222203', 'Aperol Spritz', 'Venetian Aperol, Valdobbiadene Prosecco, splash of soda & fresh blood orange.', NULL, 13, ARRAY[]::text[], ARRAY[]::text[], true, true)
ON CONFLICT (id) DO NOTHING;

-- 6. SAMPLE ACTIVE ORDERS & ITEMS
INSERT INTO public.orders (
  id, restaurant_id, table_id, status, subtotal, tax_amount, tip_amount, total_amount, payment_method, created_at, sent_to_kitchen_at
) VALUES
  ('11111111-1111-4111-8111-111111111601', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111402', 'cooking', 1095, 54.75, 0, 1149.75, NULL, now() - interval '14 minutes', now() - interval '12 minutes'),
  ('22222222-2222-4222-8222-222222222601', '22222222-2222-4222-8222-222222222101', '22222222-2222-4222-8222-222222222401', 'cooking', 51, 4.34, 0, 55.34, NULL, now() - interval '9 minutes', now() - interval '8 minutes')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.order_items (
  id, restaurant_id, order_id, menu_item_id, station_id, guest_name, quantity, size, spice_level, unit_price, status
) VALUES
  ('11111111-1111-4111-8111-111111111701', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111601', '11111111-1111-4111-8111-111111111503', '11111111-1111-4111-8111-111111111202', 'Aarav', 1, 'full', 'Medium', 395, 'preparing'),
  ('11111111-1111-4111-8111-111111111702', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111601', '11111111-1111-4111-8111-111111111504', '11111111-1111-4111-8111-111111111202', 'Meera', 1, 'full', 'Mild', 345, 'preparing'),
  ('11111111-1111-4111-8111-111111111703', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111601', '11111111-1111-4111-8111-111111111507', '11111111-1111-4111-8111-111111111201', 'Aarav', 2, 'full', NULL, 95, 'ready'),
  ('11111111-1111-4111-8111-111111111704', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111601', '11111111-1111-4111-8111-111111111509', '11111111-1111-4111-8111-111111111203', 'Meera', 1, 'full', NULL, 165, 'ready'),
  ('22222222-2222-4222-8222-222222222701', '22222222-2222-4222-8222-222222222101', '22222222-2222-4222-8222-222222222601', '22222222-2222-4222-8222-222222222502', '22222222-2222-4222-8222-222222222201', 'Marco', 1, 'full', 'Mild', 18, 'preparing'),
  ('22222222-2222-4222-8222-222222222702', '22222222-2222-4222-8222-222222222101', '22222222-2222-4222-8222-222222222601', '22222222-2222-4222-8222-222222222505', '22222222-2222-4222-8222-222222222202', 'Elena', 1, 'full', 'Mild', 20, 'queued'),
  ('22222222-2222-4222-8222-222222222703', '22222222-2222-4222-8222-222222222101', '22222222-2222-4222-8222-222222222601', '22222222-2222-4222-8222-222222222509', '22222222-2222-4222-8222-222222222203', 'Elena', 1, 'full', NULL, 13, 'ready')
ON CONFLICT (id) DO NOTHING;

-- 7. SAMPLE REVIEWS
INSERT INTO public.reviews (id, restaurant_id, order_id, table_id, rating, tags, comment) VALUES
  ('11111111-1111-4111-8111-111111111801', '11111111-1111-4111-8111-111111111101', NULL, '11111111-1111-4111-8111-111111111405', 5, ARRAY['Great Food','Fast Service'], 'Dal Makhani and Garlic Naan were piping hot. Loved ordering right from the table!'),
  ('22222222-2222-4222-8222-222222222801', '22222222-2222-4222-8222-222222222101', NULL, '22222222-2222-4222-8222-222222222403', 5, ARRAY['Great Food','Cozy Vibe'], 'Best Neapolitan crust in town and the Aperol Spritz arrived in 3 minutes.')
ON CONFLICT (id) DO NOTHING;

-- 8. SAMPLE TEAM MEMBERS (WITH 4-DIGIT TABLET PIN ACCESS)
INSERT INTO public.restaurant_members (id, restaurant_id, user_id, name, email, role, pin_code, is_active) VALUES
  ('11111111-1111-4111-8111-111111111902', '11111111-1111-4111-8111-111111111101', NULL, 'Priya Sharma', 'priya@zaika.demo', 'staff', '1234', true),
  ('11111111-1111-4111-8111-111111111903', '11111111-1111-4111-8111-111111111101', NULL, 'Chef Arjun', 'arjun@zaika.demo', 'kitchen', '5678', true),
  ('22222222-2222-4222-8222-222222222902', '22222222-2222-4222-8222-222222222101', NULL, 'Sofia Conti', 'sofia@bellanapoli.demo', 'staff', '1111', true),
  ('22222222-2222-4222-8222-222222222903', '22222222-2222-4222-8222-222222222101', NULL, 'Chef Luca', 'luca@bellanapoli.demo', 'kitchen', '2222', true)
ON CONFLICT (id) DO NOTHING;

-- 9. SAMPLE CUSTOMERS FOR OWNER CRM DEMO
INSERT INTO public.customers (id, restaurant_id, name, email, phone, marketing_opt_in, visit_count, total_spent) VALUES
  ('11111111-1111-4111-8111-111111111951', '11111111-1111-4111-8111-111111111101', 'Aarav Mehta', 'aarav.mehta@example.com', '+91 98765 43210', true, 4, 4820),
  ('11111111-1111-4111-8111-111111111952', '11111111-1111-4111-8111-111111111101', 'Meera Kapoor', 'meera.k@example.com', '+91 98111 22334', true, 2, 2190),
  ('22222222-2222-4222-8222-222222222951', '22222222-2222-4222-8222-222222222101', 'Elena Rossi', 'elena.rossi@example.com', '+1 415 555 0198', true, 3, 194.50)
ON CONFLICT (id) DO NOTHING;
