-- Function ACL and search_path assertions for SECURITY DEFINER RPCs.
-- Runs against a disposable PostgreSQL 17 test database only. No production data.
BEGIN;

DO $$
DECLARE
  fn record;
  expected_count integer := 0;
BEGIN
  FOR fn IN
    SELECT n.nspname AS schema_name, p.proname AS function_name, p.proconfig
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE (n.nspname = 'public' AND p.proname IN (
        'create_restaurant', 'set_restaurant_member', 'submit_order', 'transition_order_status'))
       OR (n.nspname = 'dawqly_private' AND p.proname IN (
        'has_restaurant_role', 'is_platform_admin'))
  LOOP
    expected_count := expected_count + 1;
    IF NOT EXISTS (
      SELECT 1 FROM unnest(coalesce(fn.proconfig, ARRAY[]::text[])) AS cfg
      WHERE cfg LIKE 'search_path=%'
    ) THEN
      RAISE EXCEPTION 'Function %.% must have a fixed search_path', fn.schema_name, fn.function_name;
    END IF;
  END LOOP;
  IF expected_count <> 6 THEN
    RAISE EXCEPTION 'Expected 6 hardened RPC/helper functions, found %', expected_count;
  END IF;

  IF has_function_privilege('anon', 'public.create_restaurant(text,text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute create_restaurant';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.create_restaurant(text,text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must execute create_restaurant';
  END IF;

  IF has_function_privilege('anon', 'public.set_restaurant_member(uuid,uuid,public.restaurant_role)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute set_restaurant_member';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.set_restaurant_member(uuid,uuid,public.restaurant_role)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must execute set_restaurant_member';
  END IF;

  IF has_function_privilege('anon', 'public.submit_order(uuid,uuid,uuid,text,text,text,text,jsonb,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute submit_order';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.submit_order(uuid,uuid,uuid,text,text,text,text,jsonb,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must execute submit_order';
  END IF;

  IF has_function_privilege('anon', 'public.transition_order_status(uuid,public.order_status)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute transition_order_status';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.transition_order_status(uuid,public.order_status)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must execute transition_order_status';
  END IF;

  IF has_function_privilege('anon', 'dawqly_private.has_restaurant_role(uuid,public.restaurant_role[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute has_restaurant_role';
  END IF;
  IF has_function_privilege('anon', 'dawqly_private.is_platform_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute is_platform_admin';
  END IF;

  IF has_table_privilege('authenticated', 'public.orders', 'INSERT')
     OR has_table_privilege('authenticated', 'public.orders', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.orders', 'DELETE') THEN
    RAISE EXCEPTION 'authenticated must not write orders directly';
  END IF;
  IF has_table_privilege('authenticated', 'public.restaurant_memberships', 'INSERT')
     OR has_table_privilege('authenticated', 'public.restaurant_memberships', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.restaurant_memberships', 'DELETE') THEN
    RAISE EXCEPTION 'authenticated must not write restaurant_memberships directly';
  END IF;
  IF has_table_privilege('authenticated', 'public.user_roles', 'INSERT')
     OR has_table_privilege('authenticated', 'public.user_roles', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.user_roles', 'DELETE') THEN
    RAISE EXCEPTION 'authenticated must not write user_roles directly';
  END IF;
END $$;

ROLLBACK;
SELECT 'function ACL and search_path checks passed' AS result;
