-- Verify customer/staff SELECT-policy consolidation.
-- Safe for an existing Staging database; no data is inserted or modified.
BEGIN;

DO $policy$
DECLARE
  v_orders_count integer;
  v_items_count integer;
BEGIN
  SELECT count(*) INTO v_orders_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'orders'
    AND cmd = 'SELECT'
    AND 'authenticated' = ANY (roles);

  SELECT count(*) INTO v_items_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'order_items'
    AND cmd = 'SELECT'
    AND 'authenticated' = ANY (roles);

  IF v_orders_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one authenticated SELECT policy on orders; found %', v_orders_count;
  END IF;
  IF v_items_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one authenticated SELECT policy on order_items; found %', v_items_count;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'orders'
      AND policyname = 'customer_or_restaurant_staff_reads_orders'
      AND qual LIKE '%customer_id%'
      AND qual LIKE '%has_restaurant_role%'
  ) THEN
    RAISE EXCEPTION 'Consolidated orders policy is missing either customer or staff access';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'order_items'
      AND policyname = 'customer_or_restaurant_staff_reads_order_items'
      AND qual LIKE '%orders%'
      AND qual LIKE '%has_restaurant_role%'
  ) THEN
    RAISE EXCEPTION 'Consolidated order_items policy is missing either customer or staff access';
  END IF;

  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.orders'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.order_items'::regclass) THEN
    RAISE EXCEPTION 'RLS must stay enabled on orders and order_items';
  END IF;
END
$policy$;

ROLLBACK;
SELECT 'order SELECT policy consolidation checks passed' AS result;
