-- Dine-in checkout: no delivery zone/address, server-calculated subtotal, zero delivery fee,
-- tenant isolation and dine-in-specific lifecycle. Test-only synthetic records; rollback at end.
BEGIN;

INSERT INTO auth.users(id,email,is_anonymous) VALUES
 ('d1100000-0000-4000-8000-000000000001',NULL,true),
 ('d1100000-0000-4000-8000-000000000002','dine-owner@example.invalid',false);

INSERT INTO public.restaurants(id,slug,name_ar,name_en,currency_code,is_published) VALUES
 ('d1200000-0000-4000-8000-000000000001','dine-in-test','مطعم اختبار','Dine In Test Restaurant','ILS',true);

INSERT INTO public.restaurant_memberships(restaurant_id,user_id,role) VALUES
 ('d1200000-0000-4000-8000-000000000001','d1100000-0000-4000-8000-000000000002','owner');

INSERT INTO public.branches(id,restaurant_id,name_ar,name_en,timezone,service_area,is_published,accepts_dine_in) VALUES
 ('d1300000-0000-4000-8000-000000000001','d1200000-0000-4000-8000-000000000001','فرع المطعم','Restaurant Branch','Asia/Gaza','gaza',true,true);

-- New branches must not expose dine-in until an authorized manager enables it.
INSERT INTO public.branches(id,restaurant_id,name_ar,name_en,timezone,service_area,is_published) VALUES
 ('d1300000-0000-4000-8000-000000000002','d1200000-0000-4000-8000-000000000001','فرع جديد','New Branch','Asia/Gaza','north-gaza',true);


INSERT INTO public.categories(id,restaurant_id,name_ar,name_en,is_published) VALUES
 ('d1400000-0000-4000-8000-000000000001','d1200000-0000-4000-8000-000000000001','وجبات','Meals',true);

INSERT INTO public.menu_items(id,restaurant_id,category_id,name_ar,name_en,price,is_available,is_published) VALUES
 ('d1500000-0000-4000-8000-000000000001','d1200000-0000-4000-8000-000000000001','d1400000-0000-4000-8000-000000000001','وجبة داخل المطعم','Dine-in Meal',24,true,true);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','d1100000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claims','{"sub":"d1100000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);

DO $dine_in$
DECLARE
  v_order_id uuid;
  v_retry_id uuid;
  v_rejected boolean := false;
BEGIN
  v_order_id := public.submit_dine_in_order(
    'd1200000-0000-4000-8000-000000000001',
    'd1300000-0000-4000-8000-000000000001',
    'Guest Dine In','0599000000','Table service test',
    '[{"menu_item_id":"d1500000-0000-4000-8000-000000000001","quantity":2}]'::jsonb,
    'd1600000-0000-4000-8000-000000000001'
  );

  IF NOT EXISTS (
    SELECT 1 FROM public.orders
    WHERE id=v_order_id AND customer_id=auth.uid()
      AND fulfillment_type='dine_in'
      AND delivery_zone_id IS NULL
      AND delivery_address=''
      AND delivery_fee=0
      AND subtotal=48 AND total=48
      AND status='pending'
  ) THEN
    RAISE EXCEPTION 'Dine-in order must be stored without delivery fields/fees and with server-derived prices';
  END IF;

  v_retry_id := public.submit_dine_in_order(
    'd1200000-0000-4000-8000-000000000001',
    'd1300000-0000-4000-8000-000000000001',
    'Guest Dine In','0599000000','Table service test',
    '[{"menu_item_id":"d1500000-0000-4000-8000-000000000001","quantity":2}]'::jsonb,
    'd1600000-0000-4000-8000-000000000001'
  );
  IF v_retry_id <> v_order_id THEN RAISE EXCEPTION 'Dine-in retries must be idempotent'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.submit_dine_in_order(
      'd1200000-0000-4000-8000-000000000001',
      'd1300000-0000-4000-8000-000000000002',
      'Guest Dine In','0599000000','Closed branch',
      '[{"menu_item_id":"d1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
      'd1600000-0000-4000-8000-000000000002'
    );
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Branches with dine-in disabled must reject new dine-in orders'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.branches
    WHERE id='d1300000-0000-4000-8000-000000000002'
      AND accepts_dine_in IS DISTINCT FROM false
  ) THEN
    RAISE EXCEPTION 'New branches must default to dine-in disabled';
  END IF;

  IF (SELECT count(*) FROM public.orders WHERE customer_id=auth.uid()) <> 1 THEN
    RAISE EXCEPTION 'Dine-in checkout must not create duplicate or unauthorized orders';
  END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.transition_order_status(v_order_id,'out_for_delivery');
  EXCEPTION WHEN SQLSTATE '42501' OR SQLSTATE '22023' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Dine-in order must not enter delivery stage'; END IF;
END
$dine_in$;

RESET ROLE;

-- Simulate restaurant completion of a dine-in order: ready -> completed,
-- without ever entering the delivery-only out_for_delivery state.
UPDATE public.orders
SET status='ready'
WHERE customer_id='d1100000-0000-4000-8000-000000000001'
  AND fulfillment_type='dine_in';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','d1100000-0000-4000-8000-000000000002',true);
SELECT set_config('request.jwt.claims','{"sub":"d1100000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
DO $lifecycle$
DECLARE
  v_order_id uuid;
  v_rejected boolean := false;
BEGIN
  IF NOT dawqly_private.has_restaurant_role(
    'd1200000-0000-4000-8000-000000000001',
    ARRAY['owner']::public.restaurant_role[]
  ) THEN RAISE EXCEPTION 'Owner fixture was not created'; END IF;

  SELECT id INTO v_order_id
  FROM public.orders
  WHERE customer_id='d1100000-0000-4000-8000-000000000001'
    AND fulfillment_type='dine_in' AND status='ready';

  BEGIN
    PERFORM public.transition_order_status(v_order_id,'out_for_delivery');
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Dine-in order must not transition to out_for_delivery';
  END IF;

  PERFORM public.transition_order_status(v_order_id,'completed');
  IF NOT EXISTS (SELECT 1 FROM public.orders WHERE id=v_order_id AND status='completed') THEN
    RAISE EXCEPTION 'Dine-in order should transition directly from ready to completed';
  END IF;
END
$lifecycle$;

RESET ROLE;
ROLLBACK;
SELECT 'dine-in checkout, branch eligibility, idempotency and lifecycle tests passed' AS result;
