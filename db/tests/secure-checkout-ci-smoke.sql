-- CI smoke assertions for a disposable local Supabase instance only.
-- Keep this lightweight metadata gate separate from full seeded tenant/RLS/concurrency integration tests.
-- This is migration/metadata validation, not the full JWT/RLS/RPC behavior matrix.
DO $$
DECLARE
  v_submit oid := 'public.submit_order(uuid,uuid,uuid,text,text,text,text,jsonb,uuid)'::regprocedure;
  v_transition oid := 'public.transition_order_status(uuid,public.order_status)'::regprocedure;
BEGIN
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
  IF NOT (SELECT EXISTS (SELECT 1 FROM unnest(coalesce(proconfig, ARRAY[]::text[])) setting WHERE setting ~ '^search_path=(""|) FROM pg_proc WHERE oid = v_submit) THEN
    RAISE EXCEPTION 'submit_order must have an empty search_path';
  END IF;
  IF NOT (SELECT coalesce(proconfig, ARRAY[]::text[]) @> ARRAY['search_path='] FROM pg_proc WHERE oid = v_transition) THEN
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
) FROM pg_proc WHERE oid = v_submit) THEN
    RAISE EXCEPTION 'submit_order must have an empty search_path';
  END IF;
  IF NOT (SELECT coalesce(proconfig, ARRAY[]::text[]) @> ARRAY['search_path='] FROM pg_proc WHERE oid = v_transition) THEN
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
