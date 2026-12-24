-- Formal SECURITY DEFINER review checks for the seven authenticated-callable RPCs
-- reported by the Supabase Security Advisor on DAWQLY-Staging:
--   admin_list_restaurants, admin_set_restaurant_publication, create_restaurant,
--   set_restaurant_member, submit_order, submit_dine_in_order,
--   transition_order_status
-- It also asserts the private helper and trigger routines cannot be called
-- directly by client roles.
--
-- Disposable/local/Staging database only. All synthetic records are rolled back.
BEGIN;

-- 1. Catalog invariants ---------------------------------------------------------
DO $catalog$
DECLARE
  v_definer_count integer;
  v_authenticated_count integer;
  -- Signatures use pg_get_function_identity_arguments output (parameter names included).
  v_expected_authenticated text[] := ARRAY[
    'dawqly_private.has_restaurant_role(p_restaurant_id uuid, p_roles restaurant_role[])',
    'dawqly_private.is_platform_admin()',
    'public.admin_grant_platform_admin(p_user_id uuid)',
    'public.admin_list_restaurants(p_status text, p_search text, p_limit integer, p_offset integer)',
    'public.admin_operational_overview()',
    'public.admin_list_users(p_search text, p_limit integer, p_offset integer)',
    'public.admin_revoke_platform_admin(p_user_id uuid)',
    'public.admin_set_restaurant_publication(p_restaurant_id uuid, p_is_published boolean)',
    'public.create_restaurant(p_slug text, p_name_ar text, p_name_en text, p_currency_code text)',
    'public.set_restaurant_member(p_restaurant_id uuid, p_user_id uuid, p_role restaurant_role)',
    'public.submit_dine_in_order(p_restaurant_id uuid, p_branch_id uuid, p_customer_name text, p_customer_phone text, p_customer_note text, p_items jsonb, p_request_key uuid)',
    'public.submit_order(p_restaurant_id uuid, p_branch_id uuid, p_delivery_zone_id uuid, p_customer_name text, p_customer_phone text, p_delivery_address text, p_customer_note text, p_items jsonb, p_request_key uuid)',
    'public.transition_order_status(p_order_id uuid, p_next_status order_status)'
  ];
  v_fn record;
BEGIN
  -- Every SECURITY DEFINER function in the application schemas must have a fixed
  -- empty search_path, a non-client owner and no PUBLIC/anon EXECUTE grant.
  FOR v_fn IN
    SELECT
      n.nspname AS schema_name,
      p.proname AS function_name,
      p.oid,
      p.proconfig,
      pg_get_userbyid(p.proowner) AS owner_name,
      has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
      (SELECT count(*)
         FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) AS a
        WHERE a.grantee = 0) AS public_grants
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE p.prosecdef
      AND n.nspname IN ('public', 'dawqly_private')
  LOOP
    IF NOT ('search_path=""' = ANY(coalesce(v_fn.proconfig, ARRAY[]::text[]))) THEN
      RAISE EXCEPTION 'SECURITY DEFINER %.% must set search_path = ""',
        v_fn.schema_name, v_fn.function_name;
    END IF;
    IF v_fn.owner_name IN ('anon', 'authenticated') THEN
      RAISE EXCEPTION 'SECURITY DEFINER %.% must not be owned by a client role',
        v_fn.schema_name, v_fn.function_name;
    END IF;
    IF v_fn.anon_exec THEN
      RAISE EXCEPTION 'SECURITY DEFINER %.% must not be executable by anon',
        v_fn.schema_name, v_fn.function_name;
    END IF;
    IF v_fn.public_grants > 0 THEN
      RAISE EXCEPTION 'SECURITY DEFINER %.% must not grant EXECUTE to PUBLIC',
        v_fn.schema_name, v_fn.function_name;
    END IF;

    -- Only documented entrypoints/helpers may be callable by authenticated.
    IF has_function_privilege('authenticated', v_fn.oid, 'EXECUTE') THEN
      IF NOT ((v_fn.schema_name || '.' || v_fn.function_name || '(' ||
               pg_get_function_identity_arguments(v_fn.oid) || ')') = ANY(v_expected_authenticated)) THEN
        RAISE EXCEPTION 'Unexpected authenticated EXECUTE grant on SECURITY DEFINER %.%',
          v_fn.schema_name, v_fn.function_name;
      END IF;
    END IF;
  END LOOP;

  SELECT count(*) INTO v_definer_count
  FROM pg_catalog.pg_proc AS p
  JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
  WHERE p.prosecdef AND n.nspname IN ('public', 'dawqly_private');
  IF v_definer_count <> 20 THEN
    RAISE EXCEPTION 'Expected 20 reviewed SECURITY DEFINER functions, found %', v_definer_count;
  END IF;

  SELECT count(*) INTO v_authenticated_count
  FROM pg_catalog.pg_proc AS p
  JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
  WHERE p.prosecdef
    AND n.nspname IN ('public', 'dawqly_private')
    AND has_function_privilege('authenticated', p.oid, 'EXECUTE');
  IF v_authenticated_count <> array_length(v_expected_authenticated, 1) THEN
    RAISE EXCEPTION 'Expected % authenticated-callable SECURITY DEFINER functions, found %',
      array_length(v_expected_authenticated, 1), v_authenticated_count;
  END IF;
END
$catalog$;

-- 2. Synthetic tenants and identities ------------------------------------------
INSERT INTO auth.users(id, email, is_anonymous) VALUES
  ('c1000000-0000-4000-8000-000000000001', 'review-admin@example.invalid', false),
  ('c1000000-0000-4000-8000-000000000002', 'review-owner-a@example.invalid', false),
  ('c1000000-0000-4000-8000-000000000003', 'review-customer@example.invalid', false),
  ('c1000000-0000-4000-8000-000000000004', NULL, true),
  ('c1000000-0000-4000-8000-000000000005', 'review-editor-a@example.invalid', false),
  ('c1000000-0000-4000-8000-000000000006', 'review-owner-b@example.invalid', false);

INSERT INTO public.user_roles(user_id, role) VALUES
  ('c1000000-0000-4000-8000-000000000001', 'admin');

INSERT INTO public.restaurants(id, slug, name_ar, name_en, currency_code, is_published) VALUES
  ('c2000000-0000-4000-8000-000000000001', 'review-tenant-a', 'مطعم أ', 'Review Tenant A', 'ILS', true),
  ('c2000000-0000-4000-8000-000000000002', 'review-tenant-b', 'مطعم ب', 'Review Tenant B', 'ILS', true);

INSERT INTO public.restaurant_memberships(restaurant_id, user_id, role) VALUES
  ('c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000002', 'owner'),
  ('c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000005', 'editor'),
  ('c2000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000006', 'owner');

INSERT INTO public.branches(id, restaurant_id, name_ar, name_en, timezone, service_area, is_published) VALUES
  ('c3000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'فرع أ', 'Branch A', 'Asia/Gaza', 'gaza', true),
  ('c3000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000002', 'فرع ب', 'Branch B', 'Asia/Gaza', 'north-gaza', true);

INSERT INTO public.categories(id, restaurant_id, name_ar, name_en, is_published) VALUES
  ('c4000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'وجبات', 'Meals', true);

INSERT INTO public.menu_items(id, restaurant_id, category_id, name_ar, name_en, price, is_available, is_published) VALUES
  ('c5000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001',
   'c4000000-0000-4000-8000-000000000001', 'وجبة مراجعة', 'Review Meal', 20, true, true);

INSERT INTO public.delivery_zones(id, restaurant_id, branch_id, name_ar, name_en, delivery_fee, minimum_order, is_published) VALUES
  ('c6000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001',
   'c3000000-0000-4000-8000-000000000001', 'منطقة أ', 'Zone A', 3, 0, true),
  ('c6000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000002',
   'c3000000-0000-4000-8000-000000000002', 'منطقة ب', 'Zone B', 3, 0, true);

-- 3. anon database role cannot execute any reviewed RPC -----------------------
SET LOCAL ROLE anon;
DO $anon_role$
DECLARE
  v_rejected boolean;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_restaurants('all', null, 10, 0);
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed admin_list_restaurants'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_set_restaurant_publication('c2000000-0000-4000-8000-000000000001', false);
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed admin_set_restaurant_publication'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_users(null, 10, 0);
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed admin_list_users'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin('c1000000-0000-4000-8000-000000000002');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed admin_grant_platform_admin'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_revoke_platform_admin('c1000000-0000-4000-8000-000000000001');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed admin_revoke_platform_admin'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.create_restaurant('anon-review','س','A','ILS');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed create_restaurant'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member('c2000000-0000-4000-8000-000000000001',
      'c1000000-0000-4000-8000-000000000003', 'editor');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed set_restaurant_member'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.submit_order('c2000000-0000-4000-8000-000000000001',
      'c3000000-0000-4000-8000-000000000001', 'c6000000-0000-4000-8000-000000000001',
      'Anon','0599000000','Gaza','', '[{"menu_item_id":"c5000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
      'c7000000-0000-4000-8000-000000000001');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed submit_order'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.submit_dine_in_order('c2000000-0000-4000-8000-000000000001',
      'c3000000-0000-4000-8000-000000000001',
      'Anon','0599000000','', '[{"menu_item_id":"c5000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
      'c7000000-0000-4000-8000-000000000002');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed submit_dine_in_order'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.transition_order_status(gen_random_uuid(), 'accepted');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed transition_order_status'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM dawqly_private.has_restaurant_role('c2000000-0000-4000-8000-000000000001', ARRAY['owner']::public.restaurant_role[]);
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed has_restaurant_role'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM dawqly_private.is_platform_admin();
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon executed is_platform_admin'; END IF;
END
$anon_role$;
RESET ROLE;

-- 4. Missing auth subject is rejected by every identity-bound RPC --------------
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated"}', true);
DO $no_subject$
DECLARE
  v_rejected boolean;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_restaurants('all', null, 10, 0);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'admin_list_restaurants accepted a missing subject'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_users(null, 10, 0);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'admin_list_users accepted a missing subject'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_operational_overview();
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'admin_operational_overview accepted a missing subject'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin('c1000000-0000-4000-8000-000000000002');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'admin_grant_platform_admin accepted a missing subject'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_revoke_platform_admin('c1000000-0000-4000-8000-000000000001');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'admin_revoke_platform_admin accepted a missing subject'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.create_restaurant('review-no-subject','س','No Subject','ILS');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'create_restaurant accepted a missing subject'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member('c2000000-0000-4000-8000-000000000001',
      'c1000000-0000-4000-8000-000000000003', 'editor');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'set_restaurant_member accepted a missing subject'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.submit_order('c2000000-0000-4000-8000-000000000001',
      'c3000000-0000-4000-8000-000000000001', 'c6000000-0000-4000-8000-000000000001',
      'No Subject','0599000000','Gaza','', '[{"menu_item_id":"c5000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
      'c7000000-0000-4000-8000-000000000003');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'submit_order accepted a missing subject'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.submit_dine_in_order('c2000000-0000-4000-8000-000000000001',
      'c3000000-0000-4000-8000-000000000001',
      'No Subject','0599000000','', '[{"menu_item_id":"c5000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
      'c7000000-0000-4000-8000-000000000004');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'submit_dine_in_order accepted a missing subject'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.transition_order_status(gen_random_uuid(), 'accepted');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'transition_order_status accepted a missing subject'; END IF;
END
$no_subject$;

-- 5. Anonymous Auth identity is denied restaurant/admin capabilities -----------
SELECT set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"c1000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":true}', true);
DO $anonymous$
DECLARE
  v_rejected boolean;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_restaurants('all', null, 10, 0);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous Auth identity listed restaurants as admin'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_set_restaurant_publication('c2000000-0000-4000-8000-000000000001', false);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous Auth identity changed publication'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_users(null, 10, 0);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous Auth identity listed platform users'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin('c1000000-0000-4000-8000-000000000003');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous Auth identity granted a platform role'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_revoke_platform_admin('c1000000-0000-4000-8000-000000000001');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous Auth identity revoked a platform role'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.create_restaurant('review-anon','س','Anon','ILS');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous Auth identity created a restaurant'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member('c2000000-0000-4000-8000-000000000001',
      'c1000000-0000-4000-8000-000000000003', 'editor');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous Auth identity managed memberships'; END IF;
END
$anonymous$;

-- 6. Authenticated non-admin, editor, cross-tenant and customer denials ---------
SELECT set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"c1000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}', true);
DO $customer$
DECLARE
  v_rejected boolean;
  v_order_id uuid;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_restaurants('all', null, 10, 0);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Non-admin customer listed restaurants as admin'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_set_restaurant_publication('c2000000-0000-4000-8000-000000000001', false);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Non-admin customer changed publication'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_users(null, 10, 0);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Non-admin customer listed platform users'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_operational_overview();
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Non-admin customer read the operational overview'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin('c1000000-0000-4000-8000-000000000003');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Non-admin customer granted a platform role'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_revoke_platform_admin('c1000000-0000-4000-8000-000000000001');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Non-admin customer revoked a platform role'; END IF;

  -- A delivery zone from another tenant must be rejected even with a valid cart.
  v_rejected := false;
  BEGIN
    PERFORM public.submit_order('c2000000-0000-4000-8000-000000000001',
      'c3000000-0000-4000-8000-000000000001', 'c6000000-0000-4000-8000-000000000002',
      'Customer','0599000000','Gaza','', '[{"menu_item_id":"c5000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
      'c7000000-0000-4000-8000-000000000005');
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'submit_order accepted a cross-tenant delivery zone'; END IF;

  v_order_id := public.submit_order('c2000000-0000-4000-8000-000000000001',
    'c3000000-0000-4000-8000-000000000001', 'c6000000-0000-4000-8000-000000000001',
    'Customer','0599000000','Gaza','', '[{"menu_item_id":"c5000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
    'c7000000-0000-4000-8000-000000000006');
  -- Share the generated order id with later role switches in this transaction.
  PERFORM set_config('review.order_id', v_order_id::text, true);

  -- The customer cannot perform a restaurant-controlled status transition.
  v_rejected := false;
  BEGIN
    PERFORM public.transition_order_status(v_order_id, 'accepted');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Customer changed their own order status'; END IF;
END
$customer$;

-- Editor of tenant A cannot change order status or manage members.
SELECT set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000005', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"c1000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}', true);
DO $editor$
DECLARE
  v_rejected boolean;
  v_order_id uuid;
BEGIN
  v_order_id := current_setting('review.order_id')::uuid;

  v_rejected := false;
  BEGIN
    PERFORM public.transition_order_status(v_order_id, 'accepted');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Editor changed order status'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member('c2000000-0000-4000-8000-000000000001',
      'c1000000-0000-4000-8000-000000000005', 'manager');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Editor promoted itself to manager'; END IF;
END
$editor$;

-- Owner A can run valid transitions but cannot jump states or touch tenant B.
SELECT set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"c1000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}', true);
DO $owner_a$
DECLARE
  v_rejected boolean;
  v_order_id uuid;
BEGIN
  v_order_id := current_setting('review.order_id')::uuid;

  PERFORM public.transition_order_status(v_order_id, 'accepted');
  IF (SELECT status FROM public.orders WHERE id = v_order_id) <> 'accepted' THEN
    RAISE EXCEPTION 'Owner A could not accept a pending order';
  END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.transition_order_status(v_order_id, 'completed');
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Owner A skipped required order states'; END IF;
END
$owner_a$;

-- Owner B cannot read or advance tenant A's order.
SELECT set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000006', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"c1000000-0000-4000-8000-000000000006","role":"authenticated","is_anonymous":false}', true);
DO $owner_b$
DECLARE
  v_rejected boolean;
  v_order_id uuid;
BEGIN
  v_order_id := current_setting('review.order_id')::uuid;

  -- Depending on RLS, the row may be invisible; either way no transition is allowed.
  v_rejected := false;
  BEGIN
    PERFORM public.transition_order_status(v_order_id, 'preparing');
  EXCEPTION WHEN SQLSTATE '42501' OR SQLSTATE 'P0002' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Owner B changed tenant A order status'; END IF;
END
$owner_b$;

RESET ROLE;
ROLLBACK;
SELECT 'SECURITY DEFINER function-by-function review checks passed' AS result;
