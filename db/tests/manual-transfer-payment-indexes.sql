-- Assert payment foreign-key coverage and single-policy RLS consolidation.
BEGIN;

DO $payment_indexes$
DECLARE
  v_expected text;
  v_expected_indexes text[] := ARRAY[
    'orders_restaurant_payment_method_lookup',
    'restaurant_payment_methods_created_by_lookup',
    'restaurant_payment_methods_currency_lookup',
    'restaurant_payment_methods_branch_lookup',
    'restaurant_payment_methods_verified_by_lookup',
    'payment_submissions_currency_lookup',
    'payment_submissions_customer_lookup',
    'payment_submissions_order_restaurant_lookup',
    'payment_submissions_restaurant_method_lookup',
    'payment_submissions_reviewed_by_lookup'
  ];
BEGIN
  FOREACH v_expected IN ARRAY v_expected_indexes LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_indexes
      WHERE schemaname='public' AND indexname=v_expected
    ) THEN
      RAISE EXCEPTION 'Required payment foreign-key index % is missing', v_expected;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public'
      AND indexname='orders_restaurant_payment_method_lookup'
      AND indexdef LIKE '%(restaurant_id, payment_method_id)%'
  ) THEN
    RAISE EXCEPTION 'Orders payment-method foreign-key index columns are incorrect';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public'
      AND indexname='payment_submissions_order_restaurant_lookup'
      AND indexdef LIKE '%(order_id, restaurant_id)%'
  ) THEN
    RAISE EXCEPTION 'Payment submission tenant/order foreign-key index columns are incorrect';
  END IF;
END
$payment_indexes$;

DO $policy_consolidation$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM pg_policies
  WHERE schemaname='public'
    AND tablename='restaurant_payment_methods'
    AND cmd='SELECT'
    AND roles @> ARRAY['authenticated'::name];

  IF v_count <> 1 OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public'
      AND tablename='restaurant_payment_methods'
      AND policyname='restaurant_payment_methods_authenticated_read'
      AND cmd='SELECT'
      AND roles @> ARRAY['authenticated'::name]
  ) THEN
    RAISE EXCEPTION 'Payment destination authenticated SELECT policies were not consolidated';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_policies
  WHERE schemaname='public'
    AND tablename='restaurant_payment_methods'
    AND cmd='UPDATE'
    AND roles @> ARRAY['authenticated'::name];

  IF v_count <> 1 OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public'
      AND tablename='restaurant_payment_methods'
      AND policyname='restaurant_payment_methods_authorized_update'
      AND cmd='UPDATE'
      AND roles @> ARRAY['authenticated'::name]
  ) THEN
    RAISE EXCEPTION 'Payment destination authenticated UPDATE policies were not consolidated';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_policies
  WHERE schemaname='public'
    AND tablename='payment_submissions'
    AND cmd='SELECT'
    AND roles @> ARRAY['authenticated'::name];

  IF v_count <> 1 OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public'
      AND tablename='payment_submissions'
      AND policyname='payment_submissions_authenticated_read'
      AND cmd='SELECT'
      AND roles @> ARRAY['authenticated'::name]
  ) THEN
    RAISE EXCEPTION 'Payment submission authenticated SELECT policies were not consolidated';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public'
      AND tablename='restaurant_payment_methods'
      AND policyname='restaurant_payment_methods_public_verified_read'
      AND cmd='SELECT'
      AND roles = ARRAY['anon'::name]
  ) THEN
    RAISE EXCEPTION 'Anonymous access must remain limited to the separate public verified-destination policy';
  END IF;
END
$policy_consolidation$;

ROLLBACK;
SELECT 'payment FK covering indexes and RLS policy consolidation passed' AS result;
