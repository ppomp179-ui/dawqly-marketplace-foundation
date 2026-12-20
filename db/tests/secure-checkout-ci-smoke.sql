-- CI smoke assertions for a disposable local Supabase instance only.
-- Keep this lightweight metadata gate separate from full seeded tenant/RLS/concurrency integration tests.
-- This is migration/metadata validation, not the full JWT/RLS/RPC behavior matrix.
DO $$
DECLARE
  v_submit oid := 'public.submit_order(uuid,uuid,uuid,text,text,text,text,jsonb,uuid)'::regprocedure;
  v_transition oid := 'public.transition_order_status(uuid,public.order_status)'::regprocedure;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'restaurants_currency_code_lookup'
      AND indexdef LIKE '%(currency_code)%'
  ) THEN
    RAISE EXCEPTION 'restaurants_currency_code_lookup index is missing or has an unexpected definition';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'order_status'
      AND e.enumlabel = 'out_for_delivery'
  ) THEN
    RAISE EXCEPTION 'Restaurant delivery lifecycle status is missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_attribute
    WHERE attrelid = 'public.audit_events'::regclass
      AND attname = 'details'
      AND NOT attisdropped
      AND atttypid = 'jsonb'::regtype
  ) THEN
    RAISE EXCEPTION 'audit_events.details JSONB field is missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'public.orders'::regclass
      AND tgname = 'orders_status_audit'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Order status audit trigger is missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'audit_events_entity_lookup'
  ) THEN
    RAISE EXCEPTION 'audit_events_entity_lookup index is missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'audit_events_entity_lookup'
  ) THEN
    RAISE EXCEPTION 'audit_events_entity_lookup index is missing';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.audit_events'::regclass) THEN
    RAISE EXCEPTION 'RLS is not enabled on audit_events';
  END IF;
  IF NOT (
    SELECT p.prosecdef
       AND coalesce(p.proconfig, ARRAY[]::text[]) @> ARRAY['search_path=""']
    FROM pg_proc p
    WHERE p.oid = 'dawqly_private.audit_order_status_change()'::regprocedure
  ) THEN
    RAISE EXCEPTION 'Order audit trigger function must be SECURITY DEFINER with an empty search_path';
  END IF;
  IF has_function_privilege('anon', 'dawqly_private.audit_order_status_change()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'dawqly_private.audit_order_status_change()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Client roles must not execute the private order audit trigger function';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.orders'::regclass) THEN
    RAISE EXCEPTION 'RLS is not enabled on orders';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.order_items'::regclass) THEN
    RAISE EXCEPTION 'RLS is not enabled on order_items';
  END IF;

  IF has_table_privilege('anon', 'public.orders', 'INSERT')
     OR has_table_privilege('authenticated', 'public.orders', 'INSERT')
     OR has_table_privilege('authenticated', 'public.orders', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.orders', 'DELETE') THEN
    RAISE EXCEPTION 'Direct client write privilege found on orders';
  END IF;
  IF has_table_privilege('anon', 'public.order_items', 'INSERT')
     OR has_table_privilege('authenticated', 'public.order_items', 'INSERT')
     OR has_table_privilege('authenticated', 'public.order_items', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.order_items', 'DELETE') THEN
    RAISE EXCEPTION 'Direct client write privilege found on order_items';
  END IF;

  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_submit) THEN
    RAISE EXCEPTION 'submit_order is not SECURITY DEFINER';
  END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_transition) THEN
    RAISE EXCEPTION 'transition_order_status is not SECURITY DEFINER';
  END IF;
  IF NOT (SELECT coalesce(proconfig, ARRAY[]::text[]) @> ARRAY['search_path=""'] FROM pg_proc WHERE oid = v_submit) THEN
    RAISE EXCEPTION 'submit_order must have an empty search_path';
  END IF;
  IF NOT (SELECT coalesce(proconfig, ARRAY[]::text[]) @> ARRAY['search_path=""'] FROM pg_proc WHERE oid = v_transition) THEN
    RAISE EXCEPTION 'transition_order_status must have an empty search_path';
  END IF;

  IF has_function_privilege('anon', v_submit, 'EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute submit_order';
  END IF;
  IF NOT has_function_privilege('authenticated', v_submit, 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute submit_order';
  END IF;
  IF has_function_privilege('anon', v_transition, 'EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute transition_order_status';
  END IF;
  IF NOT has_function_privilege('authenticated', v_transition, 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute transition_order_status';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    WHERE p.oid IN (v_submit, v_transition)
      AND a.grantee = 0
      AND a.privilege_type = 'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'PUBLIC has EXECUTE on checkout RPC';
  END IF;
END;
$$;

SELECT 'secure checkout migration smoke checks passed' AS result;
