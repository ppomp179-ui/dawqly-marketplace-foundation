-- Per-account order submission rate limit: shared delivery/dine-in quota,
-- idempotent retry exemption, failed validation exemption, cross-account
-- isolation, 24-hour cap and rolling-window expiry.
-- Run only on a disposable/local/Staging database. All synthetic rows are rolled back.
BEGIN;

INSERT INTO auth.users(id,email,is_anonymous) VALUES
 ('f1100000-0000-4000-8000-000000000001',NULL,true),
 ('f1100000-0000-4000-8000-000000000002','rl-customer@example.invalid',false),
 ('f1100000-0000-4000-8000-000000000003','rl-long-window@example.invalid',false);

INSERT INTO public.restaurants(id,slug,name_ar,name_en,currency_code,is_published) VALUES
 ('f1200000-0000-4000-8000-000000000001','rate-limit-test','مطعم اختبار الحد','Rate Limit Test Restaurant','ILS',true);

INSERT INTO public.branches(id,restaurant_id,name_ar,name_en,timezone,service_area,is_published,accepts_dine_in) VALUES
 ('f1300000-0000-4000-8000-000000000001','f1200000-0000-4000-8000-000000000001','الفرع الرئيسي','Main Branch','Asia/Gaza','gaza',true,true);

INSERT INTO public.delivery_zones(id,restaurant_id,branch_id,name_ar,name_en,delivery_fee,minimum_order,is_published) VALUES
 ('f1350000-0000-4000-8000-000000000001','f1200000-0000-4000-8000-000000000001','f1300000-0000-4000-8000-000000000001','المنطقة الأولى','Zone One',2,0,true);

INSERT INTO public.categories(id,restaurant_id,name_ar,name_en,is_published) VALUES
 ('f1400000-0000-4000-8000-000000000001','f1200000-0000-4000-8000-000000000001','الوجبات','Meals',true);

INSERT INTO public.menu_items(id,restaurant_id,category_id,name_ar,name_en,price,is_available,is_published) VALUES
 ('f1500000-0000-4000-8000-000000000001','f1200000-0000-4000-8000-000000000001','f1400000-0000-4000-8000-000000000001','طبق اختبار','Test Dish',10,true,true);

-- Account 1 (anonymous Auth guest): five successful orders exhaust the short window.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','f1100000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claims','{"sub":"f1100000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);

DO $short_window$
DECLARE
  v_i integer;
  v_order_id uuid;
  v_first_order uuid;
  v_retry_id uuid;
  v_rejected boolean;
  v_message text;
BEGIN
  FOR v_i IN 1..5
  LOOP
    IF v_i <= 3 THEN
      v_order_id := public.submit_order(
        'f1200000-0000-4000-8000-000000000001',
        'f1300000-0000-4000-8000-000000000001',
        'f1350000-0000-4000-8000-000000000001',
        'Guest Rate Limit','0599000000','Gaza address','Window test',
        '[{"menu_item_id":"f1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
        ('f1800000-0000-4000-8000-' || lpad(v_i::text, 12, '0'))::uuid
      );
    ELSE
      v_order_id := public.submit_dine_in_order(
        'f1200000-0000-4000-8000-000000000001',
        'f1300000-0000-4000-8000-000000000001',
        'Guest Rate Limit','0599000000','Window test',
        '[{"menu_item_id":"f1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
        ('f1800000-0000-4000-8000-' || lpad(v_i::text, 12, '0'))::uuid
      );
    END IF;
    IF v_i = 1 THEN v_first_order := v_order_id; END IF;
  END LOOP;

  IF (SELECT count(*) FROM public.orders WHERE customer_id = auth.uid()) <> 5 THEN
    RAISE EXCEPTION 'Expected exactly five orders before the short-window cap';
  END IF;

  -- A sixth delivery order must be rejected by the shared per-account quota.
  v_rejected := false;
  BEGIN
    PERFORM public.submit_order(
      'f1200000-0000-4000-8000-000000000001',
      'f1300000-0000-4000-8000-000000000001',
      'f1350000-0000-4000-8000-000000000001',
      'Guest Rate Limit','0599000000','Gaza address','Window test',
      '[{"menu_item_id":"f1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
      'f1800000-0000-4000-8000-000000000006');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected := true; v_message := SQLERRM;
  END;
  IF NOT v_rejected OR v_message NOT LIKE '%5 orders per 10 minutes%' THEN
    RAISE EXCEPTION 'Sixth delivery order must be rejected by the 10-minute quota: %', v_message;
  END IF;

  -- The same quota applies to dine-in submissions; the two RPCs share one counter.
  v_rejected := false;
  BEGIN
    PERFORM public.submit_dine_in_order(
      'f1200000-0000-4000-8000-000000000001',
      'f1300000-0000-4000-8000-000000000001',
      'Guest Rate Limit','0599000000','Window test',
      '[{"menu_item_id":"f1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
      'f1800000-0000-4000-8000-000000000007');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected := true; v_message := SQLERRM;
  END;
  IF NOT v_rejected OR v_message NOT LIKE '%5 orders per 10 minutes%' THEN
    RAISE EXCEPTION 'Dine-in submission must share the 10-minute quota: %', v_message;
  END IF;

  -- An idempotent retry that reuses an existing key must still return the same order.
  v_retry_id := public.submit_order(
    'f1200000-0000-4000-8000-000000000001',
    'f1300000-0000-4000-8000-000000000001',
    'f1350000-0000-4000-8000-000000000001',
    'Guest Rate Limit','0599000000','Gaza address','Window test',
    '[{"menu_item_id":"f1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
    'f1800000-0000-4000-8000-000000000001');
  IF v_retry_id <> v_first_order THEN
    RAISE EXCEPTION 'Idempotent retry at the quota boundary must return the original order';
  END IF;

  IF (SELECT count(*) FROM public.orders WHERE customer_id = auth.uid()) <> 5 THEN
    RAISE EXCEPTION 'Quota rejections must not create order rows';
  END IF;
END
$short_window$;

RESET ROLE;

-- Account 2: failed validation creates no order row, consumes no quota and does not
-- share account 1's quota.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','f1100000-0000-4000-8000-000000000002',true);
SELECT set_config('request.jwt.claims','{"sub":"f1100000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);

DO $validation_exemption$
DECLARE
  v_i integer;
  v_rejected boolean;
  v_order_id uuid;
BEGIN
  FOR v_i IN 1..6
  LOOP
    v_rejected := false;
    BEGIN
      PERFORM public.submit_order(
        'f1200000-0000-4000-8000-000000000001',
        'f1300000-0000-4000-8000-000000000001',
        'f1350000-0000-4000-8000-000000000001',
        'Second Customer','0599000001','Gaza address','Invalid item',
        '[{"menu_item_id":"f1999999-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
        ('f1900000-0000-4000-8000-' || lpad(v_i::text, 12, '0'))::uuid);
    EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true;
    END;
    IF NOT v_rejected THEN RAISE EXCEPTION 'Unavailable item must be rejected'; END IF;
  END LOOP;

  IF (SELECT count(*) FROM public.orders WHERE customer_id = auth.uid()) <> 0 THEN
    RAISE EXCEPTION 'Rejected submissions must not create orders';
  END IF;

  v_order_id := public.submit_order(
    'f1200000-0000-4000-8000-000000000001',
    'f1300000-0000-4000-8000-000000000001',
    'f1350000-0000-4000-8000-000000000001',
    'Second Customer','0599000001','Gaza address','Valid after failures',
    '[{"menu_item_id":"f1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
    'f1900000-0000-4000-8000-000000000007');
  IF v_order_id IS NULL THEN RAISE EXCEPTION 'Failed validation must not consume quota'; END IF;
END
$validation_exemption$;

RESET ROLE;

-- Account 3: 19 orders created one hour ago count toward the 24-hour cap but not the
-- 10-minute window.
INSERT INTO public.orders(customer_id,restaurant_id,branch_id,delivery_zone_id,request_key,request_fingerprint,status,currency_code,
  customer_name,customer_phone,delivery_address,subtotal,delivery_fee,total,created_at)
SELECT 'f1100000-0000-4000-8000-000000000003','f1200000-0000-4000-8000-000000000001',
  'f1300000-0000-4000-8000-000000000001','f1350000-0000-4000-8000-000000000001',
  ('f2a00000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, md5('rl-seed-' || i),
  'pending','ILS','Seeded Customer','0599000002','Gaza address',10,2,12, now() - interval '1 hour'
FROM generate_series(1,19) i;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','f1100000-0000-4000-8000-000000000003',true);
SELECT set_config('request.jwt.claims','{"sub":"f1100000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);

DO $daily_window$
DECLARE
  v_rejected boolean;
  v_message text;
BEGIN
  -- The 20th order within 24 hours is allowed.
  PERFORM public.submit_order(
    'f1200000-0000-4000-8000-000000000001',
    'f1300000-0000-4000-8000-000000000001',
    'f1350000-0000-4000-8000-000000000001',
    'Seeded Customer','0599000002','Gaza address','Twentieth order',
    '[{"menu_item_id":"f1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
    'f2b00000-0000-4000-8000-000000000001');

  -- The 21st order within 24 hours is rejected by the daily cap.
  v_rejected := false;
  BEGIN
    PERFORM public.submit_order(
      'f1200000-0000-4000-8000-000000000001',
      'f1300000-0000-4000-8000-000000000001',
      'f1350000-0000-4000-8000-000000000001',
      'Seeded Customer','0599000002','Gaza address','Twenty-first order',
      '[{"menu_item_id":"f1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
      'f2b00000-0000-4000-8000-000000000002');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected := true; v_message := SQLERRM;
  END;
  IF NOT v_rejected OR v_message NOT LIKE '%20 orders per 24 hours%' THEN
    RAISE EXCEPTION 'Twenty-first order must be rejected by the 24-hour quota: %', v_message;
  END IF;
END
$daily_window$;

RESET ROLE;

-- Move the seeded orders outside the rolling 24-hour window: the quota resets.
UPDATE public.orders
SET created_at = now() - interval '25 hours'
WHERE customer_id = 'f1100000-0000-4000-8000-000000000003';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','f1100000-0000-4000-8000-000000000003',true);
SELECT set_config('request.jwt.claims','{"sub":"f1100000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);

DO $rolling_expiry$
BEGIN
  PERFORM public.submit_order(
    'f1200000-0000-4000-8000-000000000001',
    'f1300000-0000-4000-8000-000000000001',
    'f1350000-0000-4000-8000-000000000001',
    'Seeded Customer','0599000002','Gaza address','After window expiry',
    '[{"menu_item_id":"f1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
    'f2b00000-0000-4000-8000-000000000003');
END
$rolling_expiry$;

RESET ROLE;
ROLLBACK;
SELECT 'order submission rate limit tests passed' AS result;
