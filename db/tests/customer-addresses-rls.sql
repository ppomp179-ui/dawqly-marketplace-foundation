-- Customer address ownership, validation, default-address atomicity and ACL checks.
-- Disposable PostgreSQL only. Never execute against Production.
BEGIN;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('f2900000-0000-4000-8000-000000000001', 'address-a@example.invalid', '{"display_name":"Address A"}'::jsonb),
  ('f2900000-0000-4000-8000-000000000002', 'address-b@example.invalid', '{"display_name":"Address B"}'::jsonb);

INSERT INTO public.customer_addresses (
  id, user_id, label, recipient_name, phone, city, address_line, details, is_default
) VALUES
  ('f2910000-0000-4000-8000-000000000001', 'f2900000-0000-4000-8000-000000000001',
   'home', 'Customer A', '0599000000', 'Gaza', 'Nuseirat - Main Street', 'Near the market', false),
  ('f2910000-0000-4000-8000-000000000002', 'f2900000-0000-4000-8000-000000000001',
   'work', 'Customer A', '+970 (59) 900-0001', 'Gaza', 'Deir al-Balah - Office', '', false),
  ('f2910000-0000-4000-8000-000000000003', 'f2900000-0000-4000-8000-000000000002',
   'home', 'Customer B', '0599000002', 'Gaza', 'Jabalia - Central Street', '', false);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'f2900000-0000-4000-8000-000000000001', true);

DO $test$
DECLARE
  v_count integer;
  v_rows integer;
  v_value uuid;
  v_city text;
  v_is_default boolean;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.customer_addresses;
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Customer A must see only their two addresses; saw %', v_count;
  END IF;

  SELECT count(*) INTO v_count
  FROM public.customer_addresses
  WHERE id = 'f2910000-0000-4000-8000-000000000003';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Customer A read another customer address';
  END IF;

  BEGIN
    INSERT INTO public.customer_addresses (
      user_id, label, recipient_name, phone, city, address_line
    ) VALUES (
      'f2900000-0000-4000-8000-000000000002',
      'home', 'Spoofed', '0599000009', 'Gaza', 'Unauthorized address'
    );
    RAISE EXCEPTION 'Cross-customer address insert unexpectedly succeeded';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    NULL;
  END;

  UPDATE public.customer_addresses
  SET address_line = 'Tampered by Customer A'
  WHERE id = 'f2910000-0000-4000-8000-000000000003';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'Customer A updated Customer B address';
  END IF;

  DELETE FROM public.customer_addresses
  WHERE id = 'f2910000-0000-4000-8000-000000000003';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'Customer A deleted Customer B address';
  END IF;

  BEGIN
    UPDATE public.customer_addresses
    SET user_id = 'f2900000-0000-4000-8000-000000000002'
    WHERE id = 'f2910000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Customer address ownership change unexpectedly succeeded';
  EXCEPTION WHEN SQLSTATE '42501' OR SQLSTATE '23514' THEN
    NULL;
  END;

  v_value := public.set_default_customer_address('f2910000-0000-4000-8000-000000000001');
  IF v_value <> 'f2910000-0000-4000-8000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Default address RPC returned the wrong address';
  END IF;

  BEGIN
    UPDATE public.customer_addresses
    SET is_default = true
    WHERE id = 'f2910000-0000-4000-8000-000000000002';
    RAISE EXCEPTION 'A second default address unexpectedly bypassed the unique index';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  v_value := public.set_default_customer_address('f2910000-0000-4000-8000-000000000002');
  IF v_value <> 'f2910000-0000-4000-8000-000000000002'::uuid THEN
    RAISE EXCEPTION 'Switching the default address returned the wrong id';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.customer_addresses
  WHERE user_id = auth.uid() AND is_default;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Exactly one default address must be retained; found %', v_count;
  END IF;

  SELECT is_default INTO v_is_default
  FROM public.customer_addresses
  WHERE id = 'f2910000-0000-4000-8000-000000000001';
  IF v_is_default THEN
    RAISE EXCEPTION 'Previous default address was not cleared';
  END IF;

  BEGIN
    PERFORM public.set_default_customer_address('f2910000-0000-4000-8000-000000000003');
    RAISE EXCEPTION 'Setting another customer address as default unexpectedly succeeded';
  EXCEPTION WHEN SQLSTATE '22023' THEN
    NULL;
  END;

  v_value := public.set_default_customer_address(NULL);
  IF v_value IS NOT NULL THEN
    RAISE EXCEPTION 'Clearing the default address must return NULL';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.customer_addresses
  WHERE user_id = auth.uid() AND is_default;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Default address clear did not clear the current default';
  END IF;

  UPDATE public.customer_addresses
  SET details = 'Updated notes'
  WHERE id = 'f2910000-0000-4000-8000-000000000001';
  SELECT city INTO v_city
  FROM public.customer_addresses
  WHERE id = 'f2910000-0000-4000-8000-000000000001';
  IF v_city <> 'Gaza' THEN
    RAISE EXCEPTION 'Own address update unexpectedly changed unrelated fields';
  END IF;
END
$test$;

RESET ROLE;

DO $acl$
BEGIN
  IF has_table_privilege('anon', 'public.customer_addresses', 'SELECT')
     OR has_table_privilege('anon', 'public.customer_addresses', 'INSERT')
     OR has_table_privilege('anon', 'public.customer_addresses', 'UPDATE')
     OR has_table_privilege('anon', 'public.customer_addresses', 'DELETE') THEN
    RAISE EXCEPTION 'anon must have no privileges on customer_addresses';
  END IF;

  IF NOT has_table_privilege('authenticated', 'public.customer_addresses', 'SELECT')
     OR NOT has_table_privilege('authenticated', 'public.customer_addresses', 'INSERT')
     OR NOT has_table_privilege('authenticated', 'public.customer_addresses', 'UPDATE')
     OR NOT has_table_privilege('authenticated', 'public.customer_addresses', 'DELETE') THEN
    RAISE EXCEPTION 'authenticated is missing intended customer_addresses DML privileges';
  END IF;

  IF has_table_privilege('authenticated', 'public.customer_addresses', 'TRUNCATE')
     OR has_table_privilege('authenticated', 'public.customer_addresses', 'REFERENCES')
     OR has_table_privilege('authenticated', 'public.customer_addresses', 'TRIGGER') THEN
    RAISE EXCEPTION 'authenticated has unexpected structural privileges on customer_addresses';
  END IF;

  IF has_function_privilege('anon', 'public.set_default_customer_address(uuid)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.set_default_customer_address(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'set_default_customer_address RPC ACL is incorrect';
  END IF;
END
$acl$;

ROLLBACK;
SELECT 'PASS: customer address ownership, RLS, default selection and ACL checks' AS result;
