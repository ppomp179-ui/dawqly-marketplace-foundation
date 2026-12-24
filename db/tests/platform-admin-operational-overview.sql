-- Platform-admin operational overview: aggregate-only counters, access boundaries.
-- Run only on disposable/local/Staging databases. Synthetic data is rolled back.
BEGIN;

INSERT INTO auth.users(id, email, is_anonymous) VALUES
  ('b2100000-0000-4000-8000-000000000001', 'ops-admin@example.invalid', false);

INSERT INTO public.user_roles(user_id, role)
VALUES ('b2100000-0000-4000-8000-000000000001', 'admin');

-- Capture any pre-existing rows (for example, rows left by earlier integration
-- tests on the local Supabase stack) so assertions check exact deltas.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b2100000-0000-4000-8000-000000000001', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"b2100000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',
  true
);
CREATE TEMP TABLE ops_baseline AS SELECT * FROM public.admin_operational_overview();
RESET ROLE;

INSERT INTO auth.users(id, email, is_anonymous) VALUES
  ('b2100000-0000-4000-8000-000000000002', 'ops-customer@example.invalid', false),
  ('b2100000-0000-4000-8000-000000000003', 'ops-customer-2@example.invalid', false),
  ('b2100000-0000-4000-8000-000000000004', NULL, true);

INSERT INTO public.restaurants(id, slug, name_ar, name_en, currency_code, is_published) VALUES
  ('b2200000-0000-4000-8000-000000000001', 'ops-published', 'منشور', 'Published', 'ILS', true),
  ('b2200000-0000-4000-8000-000000000002', 'ops-ready', 'جاهز', 'Ready', 'ILS', false),
  ('b2200000-0000-4000-8000-000000000003', 'ops-draft', 'مسودة', 'Draft', 'ILS', false);

INSERT INTO public.branches(id, restaurant_id, name_ar, name_en, timezone, service_area, is_published, accepts_dine_in) VALUES
  ('b2300000-0000-4000-8000-000000000001', 'b2200000-0000-4000-8000-000000000001', 'فرع', 'Branch', 'Asia/Gaza', 'gaza', true, true),
  ('b2300000-0000-4000-8000-000000000002', 'b2200000-0000-4000-8000-000000000002', 'فرع', 'Branch', 'Asia/Gaza', 'north-gaza', true, false);

INSERT INTO public.categories(id, restaurant_id, name_ar, name_en, is_published) VALUES
  ('b2400000-0000-4000-8000-000000000001', 'b2200000-0000-4000-8000-000000000001', 'أقسام', 'Items', true),
  ('b2400000-0000-4000-8000-000000000002', 'b2200000-0000-4000-8000-000000000002', 'أقسام', 'Items', true);

INSERT INTO public.menu_items(id, restaurant_id, category_id, name_ar, name_en, price, is_available, is_published) VALUES
  ('b2500000-0000-4000-8000-000000000001', 'b2200000-0000-4000-8000-000000000001',
   'b2400000-0000-4000-8000-000000000001', 'وجبة', 'Meal', 20, true, true),
  ('b2500000-0000-4000-8000-000000000002', 'b2200000-0000-4000-8000-000000000002',
   'b2400000-0000-4000-8000-000000000002', 'وجبة', 'Meal', 20, true, true);

INSERT INTO public.delivery_zones(id, restaurant_id, branch_id, name_ar, name_en, delivery_fee, minimum_order, is_published) VALUES
  ('b2600000-0000-4000-8000-000000000001', 'b2200000-0000-4000-8000-000000000001',
   'b2300000-0000-4000-8000-000000000001', 'منطقة', 'Zone', 3, 0, true);

INSERT INTO public.orders(
  id, customer_id, restaurant_id, branch_id, delivery_zone_id, fulfillment_type,
  request_key, request_fingerprint, status, currency_code,
  customer_name, customer_phone, delivery_address, subtotal, delivery_fee, total, created_at
) VALUES
  ('b2700000-0000-4000-8000-000000000001', 'b2100000-0000-4000-8000-000000000002',
   'b2200000-0000-4000-8000-000000000001', 'b2300000-0000-4000-8000-000000000001',
   'b2600000-0000-4000-8000-000000000001', 'delivery',
   'b2800000-0000-4000-8000-000000000001', md5('ops-o1'), 'pending', 'ILS',
   'Ops Customer', '0599000101', 'Gaza', 20, 3, 23, now()),
  ('b2700000-0000-4000-8000-000000000002', 'b2100000-0000-4000-8000-000000000003',
   'b2200000-0000-4000-8000-000000000001', 'b2300000-0000-4000-8000-000000000001',
   NULL, 'dine_in',
   'b2800000-0000-4000-8000-000000000002', md5('ops-o2'), 'accepted', 'ILS',
   'Ops Customer 2', '0599000102', '', 20, 0, 20, now()),
  ('b2700000-0000-4000-8000-000000000003', 'b2100000-0000-4000-8000-000000000002',
   'b2200000-0000-4000-8000-000000000001', 'b2300000-0000-4000-8000-000000000001',
   'b2600000-0000-4000-8000-000000000001', 'delivery',
   'b2800000-0000-4000-8000-000000000003', md5('ops-o3'), 'completed', 'ILS',
   'Ops Customer', '0599000101', 'Gaza', 20, 3, 23, now() - interval '30 days'),
  ('b2700000-0000-4000-8000-000000000004', 'b2100000-0000-4000-8000-000000000003',
   'b2200000-0000-4000-8000-000000000001', 'b2300000-0000-4000-8000-000000000001',
   'b2600000-0000-4000-8000-000000000001', 'delivery',
   'b2800000-0000-4000-8000-000000000004', md5('ops-o4'), 'cancelled', 'ILS',
   'Ops Customer 2', '0599000102', 'Gaza', 20, 3, 23, now()),
  ('b2700000-0000-4000-8000-000000000005', 'b2100000-0000-4000-8000-000000000002',
   'b2200000-0000-4000-8000-000000000001', 'b2300000-0000-4000-8000-000000000001',
   NULL, 'dine_in',
   'b2800000-0000-4000-8000-000000000005', md5('ops-o5'), 'out_for_delivery', 'ILS',
   'Ops Customer', '0599000101', '', 20, 0, 20, now());

-- Platform admin gets exact aggregate counters with no personal data.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b2100000-0000-4000-8000-000000000001', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"b2100000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',
  true
);

DO $admin$
DECLARE
  v_row record;
  v_base record;
BEGIN
  SELECT * INTO v_base FROM ops_baseline;
  SELECT * INTO v_row FROM public.admin_operational_overview();
  IF v_row.generated_at IS NULL OR v_row.generated_at > now() THEN
    RAISE EXCEPTION 'Operational overview must expose a valid generation time';
  END IF;
  IF v_row.registered_users <> v_base.registered_users + 2
     OR v_row.guest_accounts <> v_base.guest_accounts + 1
     OR v_row.platform_admins <> v_base.platform_admins THEN
    RAISE EXCEPTION 'Unexpected user counters: % (base %) / % (base %) / % (base %)',
      v_row.registered_users, v_base.registered_users,
      v_row.guest_accounts, v_base.guest_accounts,
      v_row.platform_admins, v_base.platform_admins;
  END IF;
  IF v_row.restaurants_total <> v_base.restaurants_total + 3
     OR v_row.restaurants_published <> v_base.restaurants_published + 1
     OR v_row.restaurants_unpublished <> v_base.restaurants_unpublished + 2
     OR v_row.restaurants_ready_to_publish <> v_base.restaurants_ready_to_publish + 1 THEN
    RAISE EXCEPTION 'Unexpected restaurant counters: % (base %) / % (base %) / % (base %) / % (base %)',
      v_row.restaurants_total, v_base.restaurants_total,
      v_row.restaurants_published, v_base.restaurants_published,
      v_row.restaurants_unpublished, v_base.restaurants_unpublished,
      v_row.restaurants_ready_to_publish, v_base.restaurants_ready_to_publish;
  END IF;
  IF v_row.orders_total <> v_base.orders_total + 5
     OR v_row.orders_pending <> v_base.orders_pending + 1
     OR v_row.orders_in_progress <> v_base.orders_in_progress + 2
     OR v_row.orders_completed <> v_base.orders_completed + 1
     OR v_row.orders_cancelled <> v_base.orders_cancelled + 1
     OR v_row.orders_last_24h <> v_base.orders_last_24h + 4
     OR v_row.orders_delivery <> v_base.orders_delivery + 3
     OR v_row.orders_dine_in <> v_base.orders_dine_in + 2 THEN
    RAISE EXCEPTION 'Unexpected order counters: % / % / % / % / % / % / % / % (base %)',
      v_row.orders_total, v_row.orders_pending, v_row.orders_in_progress,
      v_row.orders_completed, v_row.orders_cancelled, v_row.orders_last_24h,
      v_row.orders_delivery, v_row.orders_dine_in, v_base.orders_total;
  END IF;
END
$admin$;

-- An ordinary permanent account is denied.
SELECT set_config('request.jwt.claim.sub', 'b2100000-0000-4000-8000-000000000002', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"b2100000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',
  true
);
DO $customer$
DECLARE
  v_rejected boolean := false;
BEGIN
  BEGIN
    PERFORM * FROM public.admin_operational_overview();
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Ordinary user read operational overview'; END IF;
END
$customer$;

-- Anonymous identity is denied even if a role row was mis-seeded.
RESET ROLE;
INSERT INTO public.user_roles(user_id, role)
VALUES ('b2100000-0000-4000-8000-000000000004', 'admin');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b2100000-0000-4000-8000-000000000004', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"b2100000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":true}',
  true
);
DO $anonymous$
DECLARE
  v_rejected boolean := false;
BEGIN
  BEGIN
    PERFORM * FROM public.admin_operational_overview();
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous identity read operational overview'; END IF;
END
$anonymous$;

-- Missing auth subject is denied.
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated"}', true);
DO $no_subject$
DECLARE
  v_rejected boolean := false;
BEGIN
  BEGIN
    PERFORM * FROM public.admin_operational_overview();
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Missing subject read operational overview'; END IF;
END
$no_subject$;
RESET ROLE;

SET LOCAL ROLE anon;
DO $anon_role$
DECLARE
  v_rejected boolean := false;
BEGIN
  BEGIN
    PERFORM * FROM public.admin_operational_overview();
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed admin_operational_overview'; END IF;
END
$anon_role$;
RESET ROLE;

ROLLBACK;
SELECT 'platform admin operational overview aggregate and access tests passed' AS result;
