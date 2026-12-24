-- Synthetic fixture for the local Supabase Auth + PostgREST HTTP integration test.
-- Use only a disposable local stack. Never run against production.
-- Identity variables are real auth.users rows created by local GoTrue signup:
--   customer_id, customer2_id, owner_a_id, manager_a_id, editor_a_id, owner_b_id, admin_id

-- Clear only the fixed synthetic tenants used by this test so reruns stay clean.
-- Replica mode skips audit triggers so fixture rows can be replaced on rerun.
SET session_replication_role = replica;
DELETE FROM public.audit_events
WHERE restaurant_id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
DELETE FROM public.order_items
WHERE restaurant_id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
DELETE FROM public.orders
WHERE restaurant_id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
DELETE FROM public.restaurant_memberships
WHERE restaurant_id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
DELETE FROM public.user_roles WHERE user_id = :'admin_id';
DELETE FROM public.menu_item_modifier_groups
WHERE restaurant_id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
DELETE FROM public.modifier_options
WHERE restaurant_id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
DELETE FROM public.modifier_groups
WHERE restaurant_id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
DELETE FROM public.menu_items
WHERE restaurant_id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
DELETE FROM public.delivery_zones
WHERE restaurant_id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
DELETE FROM public.categories
WHERE restaurant_id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
DELETE FROM public.branches
WHERE restaurant_id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
DELETE FROM public.restaurants
WHERE id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001'
);
SET session_replication_role = origin;

INSERT INTO public.restaurants (id, slug, name_ar, name_en, description_ar, description_en, currency_code, is_published)
VALUES
  ('a1000000-0000-4000-8000-000000000001', 'http-tenant-a', 'مطعم أ', 'Tenant A', 'وصف أ', 'Tenant A description', 'ILS', false),
  ('b1000000-0000-4000-8000-000000000001', 'http-tenant-b', 'مطعم ب', 'Tenant B', 'وصف ب', 'Tenant B description', 'ILS', false),
  ('c1000000-0000-4000-8000-000000000001', 'http-tenant-c-draft', 'مطعم ج', 'Tenant C Draft', '', 'Draft tenant', 'ILS', false);

INSERT INTO public.restaurant_memberships (restaurant_id, user_id, role)
VALUES
  ('a1000000-0000-4000-8000-000000000001', :'owner_a_id', 'owner'),
  ('a1000000-0000-4000-8000-000000000001', :'manager_a_id', 'manager'),
  ('a1000000-0000-4000-8000-000000000001', :'editor_a_id', 'editor'),
  ('b1000000-0000-4000-8000-000000000001', :'owner_b_id', 'owner');

INSERT INTO public.user_roles (user_id, role) VALUES (:'admin_id', 'admin');

INSERT INTO public.branches (id, restaurant_id, name_ar, name_en, timezone, service_area, is_published)
VALUES
  ('a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'فرع غزة', 'Gaza Branch', 'Asia/Gaza', 'gaza', true),
  ('b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'فرع الشمال', 'North Gaza Branch', 'Asia/Gaza', 'north-gaza', true),
  ('a2000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 'فرع خان يونس', 'Khan Yunis Branch', 'Asia/Gaza', 'khan-yunis', true),
  ('a2000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000001', 'فرع رفح', 'Rafah Branch', 'Asia/Gaza', 'rafah', true),
  ('b2000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000001', 'فرع دير البلح', 'Deir al-Balah Branch', 'Asia/Gaza', 'deir-al-balah', true);

INSERT INTO public.categories (id, restaurant_id, name_ar, name_en, is_published)
VALUES
  ('a3000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'وجبات', 'Meals', true),
  ('b3000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'وجبات', 'Meals', true);

INSERT INTO public.delivery_zones (id, restaurant_id, branch_id, name_ar, name_en, delivery_fee, minimum_order, is_published)
VALUES
  ('a4000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'منطقة أ', 'Zone A', 5.00, 10.00, true),
  ('b4000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'منطقة ب', 'Zone B', 6.00, 10.00, true);

INSERT INTO public.menu_items (id, restaurant_id, category_id, name_ar, name_en, price, is_available, is_published)
VALUES
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'وجبة أ', 'Meal A', 25.00, true, true),
  ('b5000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'b3000000-0000-4000-8000-000000000001', 'وجبة ب', 'Meal B', 30.00, true, true);

-- Publish each complete tenant only after its public branch, category and menu item exist.
UPDATE public.restaurants
SET is_published = true
WHERE id IN (
  'a1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000001'
);

INSERT INTO public.modifier_groups (id, restaurant_id, name_ar, name_en, min_selections, max_selections, is_published)
VALUES
  ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'إضافات', 'Extras', 1, 1, true);

INSERT INTO public.modifier_options (id, restaurant_id, modifier_group_id, name_ar, name_en, price_delta, is_available, is_published)
VALUES
  ('a7000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001', 'خيار أ١', 'Option A1', 2.50, true, true);

INSERT INTO public.menu_item_modifier_groups (restaurant_id, menu_item_id, modifier_group_id, is_published)
VALUES
  ('a1000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001', true);
