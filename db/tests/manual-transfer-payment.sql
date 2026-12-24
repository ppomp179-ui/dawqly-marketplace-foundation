-- Manual bank/e-wallet transfer workflow.
-- Disposable/local PostgreSQL or isolated Supabase test database only.
-- Synthetic identities, restaurants, orders, transfer references and object metadata
-- are rolled back. No real payment is initiated or verified by this test.
BEGIN;

INSERT INTO auth.users(id, email, is_anonymous) VALUES
  ('e1000000-0000-4000-8000-000000000001', 'transfer-admin@example.invalid', false),
  ('e1000000-0000-4000-8000-000000000002', 'transfer-customer@example.invalid', false),
  ('e1000000-0000-4000-8000-000000000003', 'transfer-owner@example.invalid', false),
  ('e1000000-0000-4000-8000-000000000004', 'transfer-editor@example.invalid', false),
  ('e1000000-0000-4000-8000-000000000005', 'transfer-other-owner@example.invalid', false);

INSERT INTO public.user_roles(user_id, role)
VALUES ('e1000000-0000-4000-8000-000000000001', 'admin');

INSERT INTO public.restaurants(id, slug, name_ar, name_en, currency_code, is_published) VALUES
  ('e2000000-0000-4000-8000-000000000001', 'transfer-restaurant-a', 'مطعم التحويل أ', 'Transfer Restaurant A', 'ILS', true),
  ('e2000000-0000-4000-8000-000000000002', 'transfer-restaurant-b', 'مطعم التحويل ب', 'Transfer Restaurant B', 'ILS', true);

INSERT INTO public.restaurant_memberships(restaurant_id, user_id, role) VALUES
  ('e2000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000003', 'owner'),
  ('e2000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000004', 'editor'),
  ('e2000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-000000000005', 'owner');

INSERT INTO public.branches(
  id, restaurant_id, name_ar, name_en, public_address_ar, public_address_en,
  timezone, service_area, is_published, accepts_dine_in
) VALUES
  ('e3000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000001',
   'الفرع الرئيسي', 'Main Branch', 'غزة', 'Gaza', 'Asia/Gaza', 'gaza', true, true),
  ('e3000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000002',
   'فرع آخر', 'Other Branch', 'غزة', 'Gaza', 'Asia/Gaza', 'north-gaza', true, false);

INSERT INTO public.categories(id, restaurant_id, name_ar, name_en, is_published) VALUES
  ('e4000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000001', 'وجبات', 'Meals', true),
  ('e4000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000002', 'وجبات', 'Meals', true);

INSERT INTO public.menu_items(id, restaurant_id, category_id, name_ar, name_en, price, is_available, is_published) VALUES
  ('e5000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000001',
   'e4000000-0000-4000-8000-000000000001', 'وجبة اختبار', 'Transfer Test Meal', 20, true, true),
  ('e5000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000002',
   'e4000000-0000-4000-8000-000000000002', 'وجبة أخرى', 'Other Tenant Meal', 20, true, true);

INSERT INTO public.delivery_zones(
  id, restaurant_id, branch_id, name_ar, name_en, delivery_fee, minimum_order, is_published
) VALUES (
  'e3500000-0000-4000-8000-000000000001',
  'e2000000-0000-4000-8000-000000000001',
  'e3000000-0000-4000-8000-000000000001',
  'غزة', 'Gaza', 5, 0, true
);

-- The restaurant owner can configure destinations, but cannot verify their own account.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000003', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',
  true
);

INSERT INTO public.restaurant_payment_methods(
  id, restaurant_id, branch_id, method_type, provider_name, display_label,
  account_holder_name, account_identifier, currency_code, instructions_ar, instructions_en, is_active
) VALUES
  ('e4500000-0000-4000-8000-000000000001',
   'e2000000-0000-4000-8000-000000000001',
   'e3000000-0000-4000-8000-000000000001',
   'bank_transfer', 'Test Bank', 'الحساب البنكي الرئيسي',
   'Transfer Restaurant A', 'PS00TEST0000000000000000000000', 'ILS',
   'حوّل المبلغ مع كتابة رقم الطلب في البيان.', 'Include the order reference in the transfer memo.', true),
  ('e4500000-0000-4000-8000-000000000002',
   'e2000000-0000-4000-8000-000000000001',
   NULL,
   'wallet_transfer', 'Test Wallet', 'محفظة غير موثّقة',
   'Transfer Restaurant A', '0590000000', 'ILS',
   'تعليمات اختبار', 'Test instructions', true);

DO $owner_cannot_self_verify$
DECLARE
  v_denied boolean := false;
BEGIN
  BEGIN
    UPDATE public.restaurant_payment_methods
    SET is_verified = true
    WHERE id = 'e4500000-0000-4000-8000-000000000001';
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'A restaurant owner must not self-verify a bank or wallet destination';
  END IF;

  -- Direct PostgREST updates must not bypass the UI's verification gate.
  v_denied := false;
  BEGIN
    UPDATE public.restaurant_payment_methods
    SET is_active = true
    WHERE id = 'e4500000-0000-4000-8000-000000000002';
  EXCEPTION WHEN check_violation THEN
    v_denied := true;
  END;
  IF NOT v_denied OR EXISTS (
    SELECT 1 FROM public.restaurant_payment_methods
    WHERE id = 'e4500000-0000-4000-8000-000000000002' AND is_active
  ) THEN
    RAISE EXCEPTION 'A restaurant owner must not activate an unverified destination through the database API';
  END IF;

  v_denied := false;
  BEGIN
    UPDATE public.restaurant_payment_methods
    SET account_identifier = '0591111111'
    WHERE id = 'e4500000-0000-4000-8000-000000000001';
  EXCEPTION WHEN SQLSTATE '22023' THEN
    v_denied := true;
  END;
  -- This row is not verified yet; changing its destination is permitted before verification.
  IF v_denied THEN
    RAISE EXCEPTION 'An unverified destination should remain editable by its owner';
  END IF;
END
$owner_cannot_self_verify$;
RESET ROLE;

-- Only the platform administrator can confirm the destination owner/details.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000001', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',
  true
);
UPDATE public.restaurant_payment_methods
SET is_verified = true
WHERE id = 'e4500000-0000-4000-8000-000000000001';

-- Verify private reviewer metadata only from the trusted test role, never by
-- granting these columns to browser-facing authenticated users.
RESET ROLE;
DO $admin_verification$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.restaurant_payment_methods
    WHERE id = 'e4500000-0000-4000-8000-000000000001'
      AND is_verified
      AND verified_by = 'e1000000-0000-4000-8000-000000000001'
      AND verified_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Platform verification must record the administrator and timestamp';
  END IF;
END
$admin_verification$;

-- Verification does not activate the destination automatically. Only the restaurant
-- owner/manager can explicitly activate it after the platform has approved ownership.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000003', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',
  true
);

DO $verified_destination_stays_inactive$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.restaurant_payment_methods
    WHERE id = 'e4500000-0000-4000-8000-000000000001'
      AND is_verified
      AND NOT is_active
  ) THEN
    RAISE EXCEPTION 'Platform verification must not activate a merchant payment destination';
  END IF;
END
$verified_destination_stays_inactive$;

UPDATE public.restaurant_payment_methods
SET is_active = true
WHERE id = 'e4500000-0000-4000-8000-000000000001'
  AND is_verified;

RESET ROLE;

-- A customer sees active verified destinations, not unverified methods or internal actor IDs.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000002', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',
  true
);

DO $customer_method_visibility$
DECLARE
  v_count integer;
  v_unverified integer;
  v_denied boolean := false;
BEGIN
  SELECT count(id) INTO v_count
  FROM public.restaurant_payment_methods
  WHERE restaurant_id = 'e2000000-0000-4000-8000-000000000001';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Customer should see only the one active verified payment destination; found %', v_count;
  END IF;

  SELECT count(id) INTO v_unverified
  FROM public.restaurant_payment_methods
  WHERE id = 'e4500000-0000-4000-8000-000000000002';
  IF v_unverified <> 0 THEN
    RAISE EXCEPTION 'Customer must not see an unverified wallet destination';
  END IF;

  BEGIN
    PERFORM verified_by FROM public.restaurant_payment_methods
    WHERE id = 'e4500000-0000-4000-8000-000000000001';
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'Customer must not read internal payment-destination reviewer identity';
  END IF;
END
$customer_method_visibility$;

-- An invalid/unverified destination must roll the order insert back atomically.
DO $unverified_destination_denial$
DECLARE
  v_denied boolean := false;
  v_count_before integer;
  v_count_after integer;
BEGIN
  SELECT count(*) INTO v_count_before
  FROM public.orders
  WHERE customer_id = auth.uid();

  BEGIN
    PERFORM public.submit_order_with_payment_method(
      'e2000000-0000-4000-8000-000000000001',
      'e3000000-0000-4000-8000-000000000001',
      'e3500000-0000-4000-8000-000000000001',
      'Transfer Customer', '0599000000', 'Gaza address', 'Unverified method',
      '[{"menu_item_id":"e5000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
      'e6000000-0000-4000-8000-000000000009',
      'e4500000-0000-4000-8000-000000000002'
    );
  EXCEPTION WHEN SQLSTATE '22023' OR insufficient_privilege THEN
    v_denied := true;
  END;

  SELECT count(*) INTO v_count_after
  FROM public.orders
  WHERE customer_id = auth.uid();

  IF NOT v_denied OR v_count_after <> v_count_before THEN
    RAISE EXCEPTION 'An unverified destination must reject and roll back the checkout transaction';
  END IF;
END
$unverified_destination_denial$;

-- Delivery order: amount/currency are calculated by the server, and the selected
-- destination is attached atomically to the otherwise-secure checkout result.
DO $customer_delivery_checkout$
DECLARE
  v_order_id uuid;
  v_total numeric;
  v_method_id uuid;
  v_submission_id uuid;
  v_proof_path text;
  v_status public.payment_submission_status;
  v_currency text;
  v_attempt_count integer;
  v_denied boolean := false;
BEGIN
  v_order_id := public.submit_order_with_payment_method(
    'e2000000-0000-4000-8000-000000000001',
    'e3000000-0000-4000-8000-000000000001',
    'e3500000-0000-4000-8000-000000000001',
    'Transfer Customer', '0599000000', 'Gaza address', 'Delivery transfer test',
    '[{"menu_item_id":"e5000000-0000-4000-8000-000000000001","quantity":2}]'::jsonb,
    'e6000000-0000-4000-8000-000000000001',
    'e4500000-0000-4000-8000-000000000001'
  );

  SELECT total, payment_method_id
  INTO v_total, v_method_id
  FROM public.orders
  WHERE id = v_order_id AND customer_id = auth.uid();

  IF v_total <> 45 OR v_method_id <> 'e4500000-0000-4000-8000-000000000001' THEN
    RAISE EXCEPTION 'Transfer checkout must keep server total (45 ILS) and attach the verified method';
  END IF;

  -- A same-key retry with the same payment destination returns the same order.
  IF public.submit_order_with_payment_method(
    'e2000000-0000-4000-8000-000000000001',
    'e3000000-0000-4000-8000-000000000001',
    'e3500000-0000-4000-8000-000000000001',
    'Transfer Customer', '0599000000', 'Gaza address', 'Delivery transfer test',
    '[{"menu_item_id":"e5000000-0000-4000-8000-000000000001","quantity":2}]'::jsonb,
    'e6000000-0000-4000-8000-000000000001',
    'e4500000-0000-4000-8000-000000000001'
  ) <> v_order_id THEN
    RAISE EXCEPTION 'Payment-aware checkout retry must be idempotent';
  END IF;

  -- A request key cannot be replayed with a different payment destination.
  BEGIN
    PERFORM public.submit_order_with_payment_method(
      'e2000000-0000-4000-8000-000000000001',
      'e3000000-0000-4000-8000-000000000001',
      'e3500000-0000-4000-8000-000000000001',
      'Transfer Customer', '0599000000', 'Gaza address', 'Different method',
      '[{"menu_item_id":"e5000000-0000-4000-8000-000000000001","quantity":2}]'::jsonb,
      'e6000000-0000-4000-8000-000000000001',
      'e4500000-0000-4000-8000-000000000002'
    );
    RAISE EXCEPTION 'A retry using a different payment destination should be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN
    NULL;
  END;

  v_proof_path := 'e2000000-0000-4000-8000-000000000001/'
    || v_order_id::text || '/e1000000-0000-4000-8000-000000000002/'
    || 'e8000000-0000-4000-8000-000000000001.webp';

  -- A destination may be deactivated after checkout. The customer must not
  -- submit fresh evidence against an account that is no longer active.
  PERFORM set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000003', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',
    true
  );
  UPDATE public.restaurant_payment_methods
  SET is_active = false
  WHERE id = 'e4500000-0000-4000-8000-000000000001';

  PERFORM set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000002', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"e1000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',
    true
  );
  v_denied := false;
  BEGIN
    INSERT INTO public.payment_submissions(
      order_id, transfer_reference, payer_name, transferred_at, proof_path
    ) VALUES (
      v_order_id, 'BANK-REF-INACTIVE', 'Transfer Customer', pg_catalog.now(), NULL
    );
  EXCEPTION WHEN SQLSTATE '22023' THEN
    v_denied := true;
  END;
  IF NOT v_denied OR EXISTS (
    SELECT 1 FROM public.payment_submissions
    WHERE order_id = v_order_id
      AND transfer_reference = 'BANK-REF-INACTIVE'
  ) THEN
    RAISE EXCEPTION 'A customer must not submit payment evidence after the selected destination is deactivated';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000003', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',
    true
  );
  UPDATE public.restaurant_payment_methods
  SET is_active = true
  WHERE id = 'e4500000-0000-4000-8000-000000000001';

  PERFORM set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000002', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"e1000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',
    true
  );

  -- Direct Storage API writes must not let a customer spoof another tenant's
  -- restaurant ID or another user's path component.
  v_denied := false;
  BEGIN
    INSERT INTO storage.objects(bucket_id, name, owner_id, metadata)
    VALUES (
      'dawqly-payment-evidence',
      'e2000000-0000-4000-8000-000000000099/' || v_order_id::text
        || '/e1000000-0000-4000-8000-000000000002/e8000000-0000-4000-8000-000000000002.jpg',
      auth.uid()::text,
      '{"mimetype":"image/jpeg","size":1234}'::jsonb
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'A customer must not upload payment evidence under another restaurant tenant path';
  END IF;

  v_denied := false;
  BEGIN
    INSERT INTO storage.objects(bucket_id, name, owner_id, metadata)
    VALUES (
      'dawqly-payment-evidence',
      'e2000000-0000-4000-8000-000000000001/' || v_order_id::text
        || '/e1000000-0000-4000-8000-000000000099/e8000000-0000-4000-8000-000000000003.jpg',
      auth.uid()::text,
      '{"mimetype":"image/jpeg","size":1234}'::jsonb
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'A customer must not upload payment evidence under another customer identity path';
  END IF;

  -- Receipt evidence is private and scoped to the customer/order/restaurant path.
  INSERT INTO storage.objects(bucket_id, name, owner_id, metadata)
  VALUES (
    'dawqly-payment-evidence',
    v_proof_path,
    auth.uid()::text,
    '{"mimetype":"image/webp","size":1234}'::jsonb
  );

  INSERT INTO public.payment_submissions(
    order_id, transfer_reference, payer_name, transferred_at, proof_path
  ) VALUES (
    v_order_id, 'BANK-REF-0001', 'Transfer Customer',
    pg_catalog.now(), v_proof_path
  )
  RETURNING id INTO v_submission_id;

  SELECT expected_amount, currency_code, status, proof_path
  INTO v_total, v_currency, v_status, v_proof_path
  FROM public.payment_submissions
  WHERE id = v_submission_id;

  IF v_total <> 45
     OR v_currency <> 'ILS'
     OR v_status <> 'submitted'
     OR v_proof_path IS NULL THEN
    RAISE EXCEPTION 'Customer evidence must remain submitted, with server-derived amount/currency and private proof path';
  END IF;

  SELECT count(*) INTO v_attempt_count
  FROM public.payment_submissions
  WHERE order_id = v_order_id;
  IF v_attempt_count <> 1 THEN
    RAISE EXCEPTION 'One initial transfer evidence record was expected';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.orders WHERE id = v_order_id AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Order must remain pending while the transfer is unverified';
  END IF;

  -- Direct customer-side status changes are denied by table privileges/RLS.
  UPDATE public.payment_submissions
  SET status = 'verified'
  WHERE id = v_submission_id;
  IF FOUND THEN
    RAISE EXCEPTION 'Customer must not be able to mark their own transfer as verified';
  END IF;
END
$customer_delivery_checkout$;

RESET ROLE;

-- An owner must also be blocked from accepting an order whose transfer evidence
-- has merely been submitted but has not yet been matched to the bank/wallet ledger.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000003', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',
  true
);

DO $unverified_order_acceptance_gate$
DECLARE
  v_order_id uuid;
  v_denied boolean := false;
BEGIN
  SELECT o.id INTO v_order_id
  FROM public.orders o
  JOIN public.payment_submissions ps ON ps.order_id = o.id
  WHERE ps.transfer_reference = 'BANK-REF-0001'
    AND ps.status = 'submitted';

  BEGIN
    PERFORM public.transition_order_status(v_order_id, 'accepted');
  EXCEPTION WHEN SQLSTATE '22023' THEN
    v_denied := true;
  END;

  IF NOT v_denied OR NOT EXISTS (
    SELECT 1 FROM public.orders
    WHERE id = v_order_id AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'A restaurant manager must not accept an order before matching the transfer to the statement';
  END IF;
END
$unverified_order_acceptance_gate$;
RESET ROLE;

-- A restaurant editor sees neither the payment submission nor the private receipt.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000004', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',
  true
);

DO $editor_isolation$
DECLARE
  v_submission_count integer;
  v_file_count integer;
BEGIN
  SELECT count(id) INTO v_submission_count
  FROM public.payment_submissions;
  SELECT count(id) INTO v_file_count
  FROM storage.objects
  WHERE bucket_id = 'dawqly-payment-evidence';

  IF v_submission_count <> 0 OR v_file_count <> 0 THEN
    RAISE EXCEPTION 'Restaurant editors must not read payment submissions or private transfer receipts';
  END IF;
END
$editor_isolation$;
RESET ROLE;

-- A different tenant owner cannot read the first restaurant's payment data/files.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000005', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',
  true
);

DO $cross_tenant_isolation$
DECLARE
  v_submission_count integer;
  v_file_count integer;
BEGIN
  SELECT count(id) INTO v_submission_count
  FROM public.payment_submissions;
  SELECT count(id) INTO v_file_count
  FROM storage.objects
  WHERE bucket_id = 'dawqly-payment-evidence';

  IF v_submission_count <> 0 OR v_file_count <> 0 THEN
    RAISE EXCEPTION 'Payment submissions and receipts must remain isolated between restaurant tenants';
  END IF;
END
$cross_tenant_isolation$;
RESET ROLE;

-- Only the restaurant owner/manager can review a submitted transfer. A wrong
-- amount is rejected; an exact bank-ledger match can be verified and accepted.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000003', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',
  true
);

DO $restaurant_review$
DECLARE
  v_order_id uuid;
  v_submission_id uuid;
  v_rejected boolean := false;
BEGIN
  SELECT id INTO v_order_id
  FROM public.orders
  WHERE customer_id = 'e1000000-0000-4000-8000-000000000002'
    AND payment_method_id = 'e4500000-0000-4000-8000-000000000001'
  ORDER BY created_at
  LIMIT 1;

  SELECT id INTO v_submission_id
  FROM public.payment_submissions
  WHERE order_id = v_order_id
    AND status = 'submitted';

  IF v_submission_id IS NULL THEN
    RAISE EXCEPTION 'Customer transfer submission is missing from the restaurant review queue';
  END IF;

  BEGIN
    UPDATE public.payment_submissions
    SET status = 'verified',
        verified_reference = 'BANK-LEDGER-0001',
        verified_amount = 44,
        verified_currency_code = 'ILS'
    WHERE id = v_submission_id;
  EXCEPTION WHEN SQLSTATE '22023' THEN
    v_rejected := true;
  END;

  IF NOT v_rejected OR NOT EXISTS (
    SELECT 1 FROM public.payment_submissions
    WHERE id = v_submission_id AND status = 'submitted'
  ) THEN
    RAISE EXCEPTION 'A transfer amount mismatch must not verify the submission';
  END IF;

  UPDATE public.payment_submissions
  SET status = 'verified',
      verified_reference = 'BANK-LEDGER-0001',
      verified_amount = expected_amount,
      verified_currency_code = currency_code
  WHERE id = v_submission_id;

  IF NOT EXISTS (
    SELECT 1 FROM public.payment_submissions
    WHERE id = v_submission_id
      AND status = 'verified'
      AND reviewed_at IS NOT NULL
      AND verified_reference = 'BANK-LEDGER-0001'
  ) THEN
    RAISE EXCEPTION 'Verified payment must record the manager and bank-ledger reference';
  END IF;

  PERFORM public.transition_order_status(v_order_id, 'accepted');
  IF NOT EXISTS (
    SELECT 1 FROM public.orders WHERE id = v_order_id AND status = 'accepted'
  ) THEN
    RAISE EXCEPTION 'Restaurant should be able to accept the order after exact transfer verification';
  END IF;
END
$restaurant_review$;
RESET ROLE;

-- The same transfer reference cannot be applied to another order. A rejection
-- is terminal for that attempt; a new transfer requires a new attempt/reference.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000002', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',
  true
);

DO $duplicate_reference_and_dine_in$
DECLARE
  v_order_id uuid;
  v_submission_id uuid;
  v_duplicate_denied boolean := false;
  v_dine_in_id uuid;
  v_upload_order_id uuid;
  v_proof_name text;
  v_file_index integer;
  v_file_count integer;
  v_upload_denied boolean := false;
BEGIN
  v_order_id := public.submit_order_with_payment_method(
    'e2000000-0000-4000-8000-000000000001',
    'e3000000-0000-4000-8000-000000000001',
    'e3500000-0000-4000-8000-000000000001',
    'Transfer Customer', '0599000000', 'Gaza address', 'Second transfer',
    '[{"menu_item_id":"e5000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
    'e6000000-0000-4000-8000-000000000002',
    'e4500000-0000-4000-8000-000000000001'
  );

  BEGIN
    INSERT INTO public.payment_submissions(order_id, transfer_reference)
    VALUES (v_order_id, 'BANK-REF-0001');
  EXCEPTION WHEN unique_violation THEN
    v_duplicate_denied := true;
  END;

  IF NOT v_duplicate_denied THEN
    RAISE EXCEPTION 'A bank transfer reference already used for another order must be rejected';
  END IF;

  INSERT INTO public.payment_submissions(order_id, transfer_reference, payer_name)
  VALUES (v_order_id, 'BANK-REF-0002', 'Transfer Customer')
  RETURNING id INTO v_submission_id;

  -- Dine-in transfer checkout shares the same tenant/currency/verification rules.
  v_dine_in_id := public.submit_dine_in_order_with_payment_method(
    'e2000000-0000-4000-8000-000000000001',
    'e3000000-0000-4000-8000-000000000001',
    'Transfer Customer', '0599000000', 'Dine-in transfer',
    '[{"menu_item_id":"e5000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
    'e6000000-0000-4000-8000-000000000003',
    'e4500000-0000-4000-8000-000000000001'
  );

  IF NOT EXISTS (
    SELECT 1 FROM public.orders
    WHERE id = v_dine_in_id
      AND fulfillment_type = 'dine_in'
      AND total = 20
      AND delivery_fee = 0
      AND payment_method_id = 'e4500000-0000-4000-8000-000000000001'
  ) THEN
    RAISE EXCEPTION 'Dine-in orders must attach the selected payment destination without delivery fees';
  END IF;

  -- One upload is allowed before submission. Further uploads are rejected once
  -- a transfer submission exists, independently of the browser interface.
  v_proof_name := 'e2000000-0000-4000-8000-000000000001/'
    || v_dine_in_id::text || '/e1000000-0000-4000-8000-000000000002/'
    || pg_catalog.gen_random_uuid()::text || '.jpg';
  INSERT INTO storage.objects(bucket_id, name, owner_id, metadata)
  VALUES ('dawqly-payment-evidence', v_proof_name, auth.uid()::text,
    '{"mimetype":"image/jpeg","size":1234}'::jsonb);
  INSERT INTO public.payment_submissions(order_id, transfer_reference, payer_name)
  VALUES (v_dine_in_id, 'WALLET-REF-FILE-CAP', 'Transfer Customer');

  v_upload_denied := false;
  BEGIN
    INSERT INTO storage.objects(bucket_id, name, owner_id, metadata)
    VALUES ('dawqly-payment-evidence',
      'e2000000-0000-4000-8000-000000000001/' || v_dine_in_id::text
        || '/e1000000-0000-4000-8000-000000000002/' || pg_catalog.gen_random_uuid()::text || '.jpg',
      auth.uid()::text, '{"mimetype":"image/jpeg","size":1234}'::jsonb);
  EXCEPTION WHEN SQLSTATE '22023' THEN v_upload_denied := true;
  END;
  IF NOT v_upload_denied THEN
    RAISE EXCEPTION 'A customer must not upload another receipt after submitting transfer evidence';
  END IF;

  -- A second pending order proves the five-object ceiling. The trigger shares
  -- the payment-submission advisory lock to serialize concurrent uploads.
  v_upload_order_id := public.submit_order_with_payment_method(
    'e2000000-0000-4000-8000-000000000001',
    'e3000000-0000-4000-8000-000000000001',
    'e3500000-0000-4000-8000-000000000001',
    'Transfer Customer', '0599000000', 'Gaza address', 'Evidence upload cap',
    '[{"menu_item_id":"e5000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
    'e6000000-0000-4000-8000-000000000004',
    'e4500000-0000-4000-8000-000000000001'
  );

  FOR v_file_index IN 1..5 LOOP
    v_proof_name := 'e2000000-0000-4000-8000-000000000001/'
      || v_upload_order_id::text || '/e1000000-0000-4000-8000-000000000002/'
      || pg_catalog.gen_random_uuid()::text || '.jpg';
    INSERT INTO storage.objects(bucket_id, name, owner_id, metadata)
    VALUES ('dawqly-payment-evidence', v_proof_name, auth.uid()::text,
      '{"mimetype":"image/jpeg","size":1234}'::jsonb);
  END LOOP;

  SELECT pg_catalog.count(*) INTO v_file_count
  FROM storage.objects
  WHERE bucket_id = 'dawqly-payment-evidence'
    AND pg_catalog.split_part(name, '/', 2) = v_upload_order_id::text;
  IF v_file_count <> 5 THEN
    RAISE EXCEPTION 'Exactly five evidence uploads should be accepted; found %', v_file_count;
  END IF;

  v_upload_denied := false;
  BEGIN
    INSERT INTO storage.objects(bucket_id, name, owner_id, metadata)
    VALUES ('dawqly-payment-evidence',
      'e2000000-0000-4000-8000-000000000001/' || v_upload_order_id::text
        || '/e1000000-0000-4000-8000-000000000002/' || pg_catalog.gen_random_uuid()::text || '.jpg',
      auth.uid()::text, '{"mimetype":"image/jpeg","size":1234}'::jsonb);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_upload_denied := true;
  END;
  IF NOT v_upload_denied THEN
    RAISE EXCEPTION 'A sixth payment evidence upload must be rejected by the database';
  END IF;
END
$duplicate_reference_and_dine_in$;
RESET ROLE;

-- Owner rejects a transfer that is absent from the statement. The customer may
-- submit a new attempt, but the previous rejection remains in the audit history.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000003', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',
  true
);

DO $reject_payment$
DECLARE
  v_submission_id uuid;
BEGIN
  SELECT id INTO v_submission_id
  FROM public.payment_submissions
  WHERE transfer_reference = 'BANK-REF-0002'
    AND status = 'submitted';

  UPDATE public.payment_submissions
  SET status = 'rejected',
      review_note = 'No matching credit in the bank or wallet statement.'
  WHERE id = v_submission_id;

  IF NOT EXISTS (
    SELECT 1 FROM public.payment_submissions
    WHERE id = v_submission_id
      AND status = 'rejected'
      AND reviewed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Rejected payment attempts must remain recorded with reviewer and timestamp';
  END IF;
END
$reject_payment$;
RESET ROLE;

-- Customer retries with a new transaction reference after rejection; the manager
-- verifies only after checking the actual bank/wallet statement and exact amount.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000002', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',
  true
);

INSERT INTO public.payment_submissions(order_id, transfer_reference, payer_name)
SELECT order_id, 'BANK-REF-0003', 'Transfer Customer'
FROM public.payment_submissions
WHERE transfer_reference = 'BANK-REF-0002'
  AND status = 'rejected';

RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000003', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',
  true
);

UPDATE public.payment_submissions
SET status = 'verified',
    verified_reference = 'BANK-LEDGER-0003',
    verified_amount = expected_amount,
    verified_currency_code = currency_code
WHERE transfer_reference = 'BANK-REF-0003';

DO $retry_verification$
DECLARE
  v_order_id uuid;
BEGIN
  SELECT order_id INTO v_order_id
  FROM public.payment_submissions
  WHERE transfer_reference = 'BANK-REF-0003'
    AND status = 'verified';

  IF v_order_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.payment_submissions
    WHERE order_id = v_order_id
      AND transfer_reference = 'BANK-REF-0002'
      AND status = 'rejected'
  ) THEN
    RAISE EXCEPTION 'A rejected attempt and its later verified retry must both remain auditable';
  END IF;

  PERFORM public.transition_order_status(v_order_id, 'accepted');
END
$retry_verification$;
RESET ROLE;

-- Anonymous visitors cannot enumerate or download private evidence.
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
DO $anonymous_storage$
DECLARE
  v_count integer;
  v_denied boolean := false;
BEGIN
  SELECT count(id) INTO v_count
  FROM storage.objects
  WHERE bucket_id = 'dawqly-payment-evidence';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Anonymous visitors must not read private payment evidence';
  END IF;

  BEGIN
    INSERT INTO storage.objects(bucket_id, name, metadata)
    VALUES (
      'dawqly-payment-evidence',
      'e2000000-0000-4000-8000-000000000001/e5000000-0000-4000-8000-000000000001/e1000000-0000-4000-8000-000000000002/e8000000-0000-4000-8000-000000000004.jpg',
      '{"mimetype":"image/jpeg","size":1234}'::jsonb
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION 'Anonymous visitors must not upload private payment evidence';
  END IF;
END
$anonymous_storage$;
RESET ROLE;

-- Revoking platform verification must immediately deactivate the destination.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000001', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"e1000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',
  true
);
UPDATE public.restaurant_payment_methods
SET is_verified = false
WHERE id = 'e4500000-0000-4000-8000-000000000001';
RESET ROLE;

DO $revoked_verification_deactivates_destination$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.restaurant_payment_methods
    WHERE id = 'e4500000-0000-4000-8000-000000000001'
      AND (is_verified OR is_active OR verified_by IS NOT NULL OR verified_at IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Revoking platform verification must clear verification metadata and deactivate the destination';
  END IF;
END
$revoked_verification_deactivates_destination$;

-- Bucket metadata and RLS must remain private and tightly bounded.
DO $bucket_security$
DECLARE
  v_public boolean;
  v_limit bigint;
  v_mimes text[];
BEGIN
  SELECT public, file_size_limit, allowed_mime_types
  INTO v_public, v_limit, v_mimes
  FROM storage.buckets
  WHERE id = 'dawqly-payment-evidence';

  IF v_public IS DISTINCT FROM false
     OR v_limit <> 5242880
     OR cardinality(v_mimes) <> 4
     OR NOT (v_mimes @> ARRAY[
       'image/jpeg', 'image/png', 'image/webp', 'application/pdf'
     ]::text[]) THEN
    RAISE EXCEPTION 'Payment evidence bucket must be private, 5 MiB and restricted to supported image/PDF types';
  END IF;

  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'storage.objects'::regclass) THEN
    RAISE EXCEPTION 'Storage object RLS must stay enabled';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'dawqly_payment_evidence_insert'
      AND cmd = 'INSERT'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'dawqly_payment_evidence_customer_or_manager_read'
      AND cmd = 'SELECT'
  ) THEN
    RAISE EXCEPTION 'Private payment evidence Storage policies are missing';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname LIKE 'dawqly_payment_evidence_%'
      AND cmd IN ('UPDATE', 'DELETE')
  ) THEN
    RAISE EXCEPTION 'Payment evidence objects must not be editable or deletable by clients';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'storage.objects'::regclass
      AND tgname = 'dawqly_payment_evidence_upload_limit'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'The server-side payment evidence upload limit trigger is missing';
  END IF;

  IF has_function_privilege('anon', 'dawqly_private.enforce_payment_evidence_upload_limit()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'dawqly_private.enforce_payment_evidence_upload_limit()', 'EXECUTE') THEN
    RAISE EXCEPTION 'The internal upload-limit trigger function must not be callable by API roles';
  END IF;
END
$bucket_security$;

ROLLBACK;
SELECT 'manual transfer payment, private evidence, duplicate reference, review and status-gate tests passed' AS result;
