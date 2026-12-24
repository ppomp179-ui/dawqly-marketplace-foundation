-- Anonymous Auth users can place and read their own orders, but cannot receive
-- restaurant administration privileges or change order lifecycle state.
-- Run only on a disposable/local/Staging database. All records are rolled back.
BEGIN;

INSERT INTO auth.users(id,email,is_anonymous) VALUES
 ('a1100000-0000-4000-8000-000000000001','permanent-owner@example.invalid',false),
 ('a1100000-0000-4000-8000-000000000002',NULL,true);

INSERT INTO public.restaurants(id,slug,name_ar,name_en,currency_code,is_published) VALUES
 ('a1200000-0000-4000-8000-000000000001','anonymous-boundary-restaurant','مطعم اختبار','Anonymous Boundary Restaurant','ILS',true);

INSERT INTO public.restaurant_memberships(restaurant_id,user_id,role) VALUES
 ('a1200000-0000-4000-8000-000000000001','a1100000-0000-4000-8000-000000000001','owner');

INSERT INTO public.branches(id,restaurant_id,name_ar,name_en,timezone,service_area,is_published) VALUES
 ('a1300000-0000-4000-8000-000000000001','a1200000-0000-4000-8000-000000000001','الفرع','Branch','Asia/Gaza','gaza',true);

INSERT INTO public.categories(id,restaurant_id,name_ar,name_en,is_published) VALUES
 ('a1400000-0000-4000-8000-000000000001','a1200000-0000-4000-8000-000000000001','وجبات','Meals',true);

INSERT INTO public.menu_items(id,restaurant_id,category_id,name_ar,name_en,price,is_available,is_published) VALUES
 ('a1500000-0000-4000-8000-000000000001','a1200000-0000-4000-8000-000000000001','a1400000-0000-4000-8000-000000000001','وجبة ضيف','Guest Meal',20,true,true);

INSERT INTO public.delivery_zones(id,restaurant_id,branch_id,name_ar,name_en,delivery_fee,minimum_order,is_published) VALUES
 ('a1600000-0000-4000-8000-000000000001','a1200000-0000-4000-8000-000000000001','a1300000-0000-4000-8000-000000000001','المنطقة','Delivery Zone',3,0,true);

-- Use a real authenticated database role and the signed anonymous JWT claim.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','a1100000-0000-4000-8000-000000000002',true);
SELECT set_config('request.jwt.claims','{"sub":"a1100000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}',true);

DO $anonymous$
DECLARE
  v_rejected boolean;
  v_order_id uuid;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM public.create_restaurant(
      'anonymous-must-not-create','ضيف','Anonymous Must Not Create','ILS'
    );
    RAISE EXCEPTION 'Anonymous user unexpectedly created a restaurant';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous restaurant creation must be denied'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member(
      'a1200000-0000-4000-8000-000000000001',
      'a1100000-0000-4000-8000-000000000002',
      'manager'
    );
    RAISE EXCEPTION 'Anonymous user unexpectedly managed restaurant membership';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous membership administration must be denied'; END IF;

  -- A guest cannot transition even an order belonging to a restaurant.
  v_order_id := public.submit_order(
    'a1200000-0000-4000-8000-000000000001',
    'a1300000-0000-4000-8000-000000000001',
    'a1600000-0000-4000-8000-000000000001',
    'Guest Customer','0599000000','Gaza - Test Street','Anonymous checkout test',
    '[{"menu_item_id":"a1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
    'a1700000-0000-4000-8000-000000000001'
  );

  IF NOT EXISTS (
    SELECT 1 FROM public.orders
    WHERE id=v_order_id AND customer_id=auth.uid() AND status='pending'
  ) THEN
    RAISE EXCEPTION 'Anonymous user must be able to submit their own secure order';
  END IF;

  IF (SELECT count(*) FROM public.orders WHERE customer_id=auth.uid()) <> 1 THEN
    RAISE EXCEPTION 'Anonymous customer must read their own order';
  END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.transition_order_status(v_order_id,'accepted');
    RAISE EXCEPTION 'Anonymous user unexpectedly changed order status';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous order status transition must be denied'; END IF;
END
$anonymous$;

RESET ROLE;

-- A permanent owner must still be able to manage permanent members, but may not
-- turn an anonymous session into a durable restaurant administrator.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','a1100000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claims','{"sub":"a1100000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
DO $owner$
DECLARE v_rejected boolean := false;
BEGIN
  BEGIN
    PERFORM public.set_restaurant_member(
      'a1200000-0000-4000-8000-000000000001',
      'a1100000-0000-4000-8000-000000000002',
      'manager'
    );
    RAISE EXCEPTION 'Owner unexpectedly added an anonymous user as manager';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous identities must not be assigned restaurant roles'; END IF;
END
$owner$;

ROLLBACK;
SELECT 'anonymous Auth privilege boundary and guest checkout tests passed' AS result;
