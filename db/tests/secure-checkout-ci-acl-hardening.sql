-- F22 assertions for effective ACLs and defaults; disposable PostgreSQL only.
-- Requires migrations 0001 -> 0005 and local-auth-bootstrap.sql.
BEGIN;

DO $acl$
DECLARE
  v_expected record;
  v_relation oid;
  v_function oid;
BEGIN
  -- Exact effective table ACL matrix. RLS is not a substitute for these grants.
  FOR v_expected IN
    SELECT * FROM (VALUES
      ('currencies', true, false, false, false),
      ('restaurants', true, false, true, false),
      ('profiles', false, true, true, false),
      ('user_roles', false, false, false, false),
      ('restaurant_memberships', false, false, false, false),
      ('branches', true, true, true, true),
      ('categories', true, true, true, true),
      ('menu_items', true, true, true, true),
      ('ingredients', true, true, true, true),
      ('modifier_groups', true, true, true, true),
      ('modifier_options', true, true, true, true),
      ('menu_item_ingredients', true, true, true, true),
      ('menu_item_modifier_groups', true, true, true, true),
      ('business_hours', true, true, true, true),
      ('delivery_zones', true, true, true, true),
      ('audit_events', false, false, false, false),
      ('orders', false, false, false, false),
      ('order_items', false, false, false, false),
      ('platform_role_audit', false, false, false, false)
    ) AS expected(table_name, anon_select, auth_insert, auth_update, auth_delete)
  LOOP
    v_relation := to_regclass(format('public.%I', v_expected.table_name));
    IF v_relation IS NULL THEN
      RAISE EXCEPTION 'F22 expected table public.% is missing', v_expected.table_name;
    END IF;

    IF has_table_privilege('anon', v_relation, 'SELECT') IS DISTINCT FROM v_expected.anon_select THEN
      RAISE EXCEPTION 'F22 anon SELECT ACL mismatch on public.%', v_expected.table_name;
    END IF;
    IF has_table_privilege('anon', v_relation, 'INSERT')
       OR has_table_privilege('anon', v_relation, 'UPDATE')
       OR has_table_privilege('anon', v_relation, 'DELETE')
       OR has_table_privilege('anon', v_relation, 'TRUNCATE')
       OR has_table_privilege('anon', v_relation, 'REFERENCES')
       OR has_table_privilege('anon', v_relation, 'TRIGGER')
       OR has_table_privilege('anon', v_relation, 'MAINTAIN') THEN
      RAISE EXCEPTION 'F22 anon has an unexpected write/structural privilege on public.%', v_expected.table_name;
    END IF;

    IF NOT has_table_privilege('authenticated', v_relation, 'SELECT') THEN
      RAISE EXCEPTION 'F22 authenticated must retain SELECT on public.%', v_expected.table_name;
    END IF;
    IF has_table_privilege('authenticated', v_relation, 'INSERT') IS DISTINCT FROM v_expected.auth_insert
       OR has_table_privilege('authenticated', v_relation, 'UPDATE') IS DISTINCT FROM v_expected.auth_update
       OR has_table_privilege('authenticated', v_relation, 'DELETE') IS DISTINCT FROM v_expected.auth_delete THEN
      RAISE EXCEPTION 'F22 authenticated DML ACL mismatch on public.%', v_expected.table_name;
    END IF;
    IF has_table_privilege('authenticated', v_relation, 'TRUNCATE')
       OR has_table_privilege('authenticated', v_relation, 'REFERENCES')
       OR has_table_privilege('authenticated', v_relation, 'TRIGGER')
       OR has_table_privilege('authenticated', v_relation, 'MAINTAIN') THEN
      RAISE EXCEPTION 'F22 authenticated has an unexpected structural privilege on public.%', v_expected.table_name;
    END IF;

    IF NOT has_table_privilege('service_role', v_relation, 'SELECT')
       OR NOT has_table_privilege('service_role', v_relation, 'INSERT')
       OR NOT has_table_privilege('service_role', v_relation, 'UPDATE')
       OR NOT has_table_privilege('service_role', v_relation, 'DELETE')
       OR NOT has_table_privilege('service_role', v_relation, 'TRUNCATE')
       OR NOT has_table_privilege('service_role', v_relation, 'REFERENCES')
       OR NOT has_table_privilege('service_role', v_relation, 'TRIGGER')
       OR NOT has_table_privilege('service_role', v_relation, 'MAINTAIN') THEN
      RAISE EXCEPTION 'F22 service_role lost its required full access on public.%', v_expected.table_name;
    END IF;
  END LOOP;

  -- No public sequence should be directly usable by anon/authenticated.
  FOR v_relation IN
    SELECT c.oid
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'S'
  LOOP
    IF has_sequence_privilege('anon', v_relation, 'USAGE')
       OR has_sequence_privilege('anon', v_relation, 'SELECT')
       OR has_sequence_privilege('anon', v_relation, 'UPDATE')
       OR has_sequence_privilege('authenticated', v_relation, 'USAGE')
       OR has_sequence_privilege('authenticated', v_relation, 'SELECT')
       OR has_sequence_privilege('authenticated', v_relation, 'UPDATE') THEN
      RAISE EXCEPTION 'F22 anon/authenticated has unexpected sequence privileges on %', v_relation::regclass;
    END IF;
    IF NOT has_sequence_privilege('service_role', v_relation, 'USAGE')
       OR NOT has_sequence_privilege('service_role', v_relation, 'SELECT')
       OR NOT has_sequence_privilege('service_role', v_relation, 'UPDATE') THEN
      RAISE EXCEPTION 'F22 service_role lost sequence access on %', v_relation::regclass;
    END IF;
  END LOOP;

  -- Public RPCs remain authenticated-only; no PUBLIC or anon EXECUTE is allowed.
  FOREACH v_function IN ARRAY ARRAY[
    'public.admin_list_restaurants(text,text,integer,integer)'::regprocedure::oid,
    'public.admin_list_users(text,integer,integer)'::regprocedure::oid,
    'public.admin_operational_overview()'::regprocedure::oid,
    'public.admin_grant_platform_admin(uuid)'::regprocedure::oid,
    'public.admin_revoke_platform_admin(uuid)'::regprocedure::oid,
    'public.admin_set_restaurant_publication(uuid,boolean)'::regprocedure::oid,
    'public.create_restaurant(text,text,text,text)'::regprocedure::oid,
    'public.set_restaurant_member(uuid,uuid,public.restaurant_role)'::regprocedure::oid,
    'public.submit_order(uuid,uuid,uuid,text,text,text,text,jsonb,uuid)'::regprocedure::oid,
    'public.transition_order_status(uuid,public.order_status)'::regprocedure::oid
  ] LOOP
    IF has_function_privilege('anon', v_function, 'EXECUTE')
       OR NOT has_function_privilege('authenticated', v_function, 'EXECUTE') THEN
      RAISE EXCEPTION 'F22 public RPC ACL mismatch for %', v_function::regprocedure;
    END IF;
    IF EXISTS (
      SELECT 1
      FROM aclexplode(coalesce(
        (SELECT p.proacl FROM pg_proc p WHERE p.oid = v_function),
        acldefault('f', (SELECT p.proowner FROM pg_proc p WHERE p.oid = v_function))
      )) a
      WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
    ) THEN
      RAISE EXCEPTION 'F22 PUBLIC has EXECUTE on %', v_function::regprocedure;
    END IF;
  END LOOP;

  IF has_function_privilege('anon', 'dawqly_private.has_restaurant_role(uuid,public.restaurant_role[])', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'dawqly_private.has_restaurant_role(uuid,public.restaurant_role[])', 'EXECUTE')
     OR has_function_privilege('anon', 'dawqly_private.is_platform_admin()', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'dawqly_private.is_platform_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION 'F22 private authorization helper ACL mismatch';
  END IF;

  IF NOT has_function_privilege('anon', 'dawqly_private.restaurant_is_published(uuid)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'dawqly_private.restaurant_is_published(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'F22 public catalog policy helper must remain executable by anon/authenticated';
  END IF;

  IF has_schema_privilege('anon', 'public', 'CREATE')
     OR has_schema_privilege('authenticated', 'public', 'CREATE')
     OR has_schema_privilege('anon', 'dawqly_private', 'CREATE')
     OR has_schema_privilege('authenticated', 'dawqly_private', 'CREATE') THEN
    RAISE EXCEPTION 'F22 anon/authenticated must not have CREATE on application schemas';
  END IF;
END
$acl$;

-- Probe future objects created by the application migration owner (postgres). The
-- test is transactional so these synthetic objects are removed automatically at ROLLBACK.
CREATE TABLE public.f22_future_postgres_table (id integer);
CREATE SEQUENCE public.f22_future_postgres_sequence;
CREATE FUNCTION public.f22_future_postgres_function()
RETURNS integer LANGUAGE sql AS 'SELECT 1';

DO $future$
DECLARE
  v_table text;
  v_sequence text;
  v_function text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['public.f22_future_postgres_table'] LOOP
    IF has_table_privilege('anon', v_table, 'SELECT')
       OR has_table_privilege('anon', v_table, 'INSERT')
       OR has_table_privilege('anon', v_table, 'UPDATE')
       OR has_table_privilege('anon', v_table, 'DELETE')
       OR has_table_privilege('anon', v_table, 'TRUNCATE')
       OR has_table_privilege('anon', v_table, 'REFERENCES')
       OR has_table_privilege('anon', v_table, 'TRIGGER')
       OR has_table_privilege('anon', v_table, 'MAINTAIN')
       OR has_table_privilege('authenticated', v_table, 'SELECT')
       OR has_table_privilege('authenticated', v_table, 'INSERT')
       OR has_table_privilege('authenticated', v_table, 'UPDATE')
       OR has_table_privilege('authenticated', v_table, 'DELETE')
       OR has_table_privilege('authenticated', v_table, 'TRUNCATE')
       OR has_table_privilege('authenticated', v_table, 'REFERENCES')
       OR has_table_privilege('authenticated', v_table, 'TRIGGER')
       OR has_table_privilege('authenticated', v_table, 'MAINTAIN') THEN
      RAISE EXCEPTION 'F22 future table % inherited anon/authenticated access', v_table;
    END IF;
    IF NOT has_table_privilege('service_role', v_table, 'SELECT')
       OR NOT has_table_privilege('service_role', v_table, 'INSERT')
       OR NOT has_table_privilege('service_role', v_table, 'UPDATE')
       OR NOT has_table_privilege('service_role', v_table, 'DELETE')
       OR NOT has_table_privilege('service_role', v_table, 'TRUNCATE')
       OR NOT has_table_privilege('service_role', v_table, 'REFERENCES')
       OR NOT has_table_privilege('service_role', v_table, 'TRIGGER')
       OR NOT has_table_privilege('service_role', v_table, 'MAINTAIN') THEN
      RAISE EXCEPTION 'F22 future table % lost service_role defaults', v_table;
    END IF;
  END LOOP;

  FOREACH v_sequence IN ARRAY ARRAY['public.f22_future_postgres_sequence'] LOOP
    IF has_sequence_privilege('anon', v_sequence, 'USAGE')
       OR has_sequence_privilege('anon', v_sequence, 'SELECT')
       OR has_sequence_privilege('authenticated', v_sequence, 'USAGE')
       OR has_sequence_privilege('authenticated', v_sequence, 'SELECT')
       OR has_sequence_privilege('anon', v_sequence, 'UPDATE')
       OR has_sequence_privilege('authenticated', v_sequence, 'UPDATE') THEN
      RAISE EXCEPTION 'F22 future sequence % inherited anon/authenticated access', v_sequence;
    END IF;
    IF NOT has_sequence_privilege('service_role', v_sequence, 'USAGE')
       OR NOT has_sequence_privilege('service_role', v_sequence, 'SELECT')
       OR NOT has_sequence_privilege('service_role', v_sequence, 'UPDATE') THEN
      RAISE EXCEPTION 'F22 future sequence % lost service_role defaults', v_sequence;
    END IF;
  END LOOP;

  FOREACH v_function IN ARRAY ARRAY['public.f22_future_postgres_function()'] LOOP
    IF has_function_privilege('anon', v_function, 'EXECUTE')
       OR has_function_privilege('authenticated', v_function, 'EXECUTE') THEN
      RAISE EXCEPTION 'F22 future function % inherited anon/authenticated EXECUTE', v_function;
    END IF;
    IF NOT has_function_privilege('service_role', v_function, 'EXECUTE') THEN
      RAISE EXCEPTION 'F22 future function % lost service_role EXECUTE default', v_function;
    END IF;
  END LOOP;
END
$future$;

ROLLBACK;
SELECT 'F22 effective ACL and future default-privilege checks passed' AS result;
