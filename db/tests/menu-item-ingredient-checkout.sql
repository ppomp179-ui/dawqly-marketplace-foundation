-- Customer ingredient exclusions must be removable, published, item-scoped and snapshotted.
-- Run only on a disposable/local/Staging database. All synthetic rows are rolled back.
BEGIN;

INSERT INTO auth.users(id,email,is_anonymous) VALUES
 ('e1100000-0000-4000-8000-000000000001',NULL,true);

INSERT INTO public.restaurants(id,slug,name_ar,name_en,currency_code,is_published) VALUES
 ('e1200000-0000-4000-8000-000000000001','ingredient-checkout-test','مطعم المكونات','Ingredient Checkout Test','ILS',true);

INSERT INTO public.branches(id,restaurant_id,name_ar,name_en,timezone,service_area,is_published,accepts_dine_in) VALUES
 ('e1300000-0000-4000-8000-000000000001','e1200000-0000-4000-8000-000000000001','الفرع الرئيسي','Main Branch','Asia/Gaza','gaza',true,true);

INSERT INTO public.delivery_zones(id,restaurant_id,branch_id,name_ar,name_en,delivery_fee,minimum_order,is_published) VALUES
 ('e1350000-0000-4000-8000-000000000001','e1200000-0000-4000-8000-000000000001','e1300000-0000-4000-8000-000000000001','المنطقة الأولى','Zone One',2,0,true);

INSERT INTO public.categories(id,restaurant_id,name_ar,name_en,is_published) VALUES
 ('e1400000-0000-4000-8000-000000000001','e1200000-0000-4000-8000-000000000001','الوجبات','Meals',true);

INSERT INTO public.menu_items(id,restaurant_id,category_id,name_ar,name_en,price,is_available,is_published) VALUES
 ('e1500000-0000-4000-8000-000000000001','e1200000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000001','برغر كلاسيك','Classic Burger',10,true,true);

INSERT INTO public.ingredients(id,restaurant_id,name_ar,name_en,allergen_code,is_published) VALUES
 ('e1600000-0000-4000-8000-000000000001','e1200000-0000-4000-8000-000000000001','طماطم','Tomato',NULL,true),
 ('e1600000-0000-4000-8000-000000000002','e1200000-0000-4000-8000-000000000001','كاتشب','Ketchup',NULL,true),
 ('e1600000-0000-4000-8000-000000000003','e1200000-0000-4000-8000-000000000001','خردل','Mustard','mustard',true);

INSERT INTO public.menu_item_ingredients(
  id,restaurant_id,menu_item_id,ingredient_id,is_removable,is_published
) VALUES
 ('e1700000-0000-4000-8000-000000000001','e1200000-0000-4000-8000-000000000001','e1500000-0000-4000-8000-000000000001','e1600000-0000-4000-8000-000000000001',true,true),
 ('e1700000-0000-4000-8000-000000000002','e1200000-0000-4000-8000-000000000001','e1500000-0000-4000-8000-000000000001','e1600000-0000-4000-8000-000000000002',false,true),
 ('e1700000-0000-4000-8000-000000000003','e1200000-0000-4000-8000-000000000001','e1500000-0000-4000-8000-000000000001','e1600000-0000-4000-8000-000000000003',true,false);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','e1100000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claims','{"sub":"e1100000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);

DO $ingredient_checkout$
DECLARE
  v_dine_order uuid;
  v_delivery_order uuid;
  v_retry_order uuid;
  v_rejected boolean;
  v_snapshot jsonb;
BEGIN
  v_dine_order := public.submit_dine_in_order(
    'e1200000-0000-4000-8000-000000000001',
    'e1300000-0000-4000-8000-000000000001',
    'Guest Customer','0599000000','No tomato please',
    '[{"menu_item_id":"e1500000-0000-4000-8000-000000000001","quantity":1,"removed_ingredient_ids":["e1600000-0000-4000-8000-000000000001"]}]'::jsonb,
    'e1800000-0000-4000-8000-000000000001'
  );

  SELECT removed_ingredients INTO v_snapshot
  FROM public.order_items WHERE order_id=v_dine_order;
  IF v_snapshot <> '[{"id":"e1600000-0000-4000-8000-000000000001","name_ar":"طماطم","name_en":"Tomato","allergen_code":null}]'::jsonb THEN
    RAISE EXCEPTION 'Dine-in order must preserve a server-derived ingredient exclusion snapshot: %', v_snapshot;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.orders
    WHERE id=v_dine_order AND subtotal=10 AND delivery_fee=0 AND total=10
  ) THEN
    RAISE EXCEPTION 'Ingredient exclusions must not alter server-calculated item price';
  END IF;

  v_retry_order := public.submit_dine_in_order(
    'e1200000-0000-4000-8000-000000000001',
    'e1300000-0000-4000-8000-000000000001',
    'Guest Customer','0599000000','No tomato please',
    '[{"menu_item_id":"e1500000-0000-4000-8000-000000000001","quantity":1,"removed_ingredient_ids":["e1600000-0000-4000-8000-000000000001"]}]'::jsonb,
    'e1800000-0000-4000-8000-000000000001'
  );
  IF v_retry_order <> v_dine_order THEN
    RAISE EXCEPTION 'Ingredient selections must retain request-key idempotency';
  END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.submit_dine_in_order(
      'e1200000-0000-4000-8000-000000000001',
      'e1300000-0000-4000-8000-000000000001',
      'Guest Customer','0599000000','Do not remove fixed ketchup',
      '[{"menu_item_id":"e1500000-0000-4000-8000-000000000001","quantity":1,"removed_ingredient_ids":["e1600000-0000-4000-8000-000000000002"]}]'::jsonb,
      'e1800000-0000-4000-8000-000000000002'
    );
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Non-removable ingredients must be rejected'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.submit_dine_in_order(
      'e1200000-0000-4000-8000-000000000001',
      'e1300000-0000-4000-8000-000000000001',
      'Guest Customer','0599000000','Do not remove unpublished ingredient',
      '[{"menu_item_id":"e1500000-0000-4000-8000-000000000001","quantity":1,"removed_ingredient_ids":["e1600000-0000-4000-8000-000000000003"]}]'::jsonb,
      'e1800000-0000-4000-8000-000000000003'
    );
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Unpublished ingredient assignments must be rejected'; END IF;

  v_delivery_order := public.submit_order(
    'e1200000-0000-4000-8000-000000000001',
    'e1300000-0000-4000-8000-000000000001',
    'e1350000-0000-4000-8000-000000000001',
    'Guest Customer','0599000000','Gaza address','No tomato',
    '[{"menu_item_id":"e1500000-0000-4000-8000-000000000001","quantity":2,"removed_ingredient_ids":["e1600000-0000-4000-8000-000000000001"]}]'::jsonb,
    'e1800000-0000-4000-8000-000000000004'
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.orders
    WHERE id=v_delivery_order AND subtotal=20 AND delivery_fee=2 AND total=22
  ) THEN
    RAISE EXCEPTION 'Delivery checkout must keep server-derived totals when ingredients are excluded';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.order_items
    WHERE order_id=v_delivery_order
      AND jsonb_array_length(removed_ingredients)=1
      AND removed_ingredients->0->>'name_en'='Tomato'
  ) THEN
    RAISE EXCEPTION 'Delivery order must preserve removed ingredient snapshots';
  END IF;

  -- Legacy lines which omit the new property must remain compatible.
  v_retry_order := public.submit_dine_in_order(
    'e1200000-0000-4000-8000-000000000001',
    'e1300000-0000-4000-8000-000000000001',
    'Guest Customer','0599000000','Default ingredient list',
    '[{"menu_item_id":"e1500000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,
    'e1800000-0000-4000-8000-000000000005'
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.order_items
    WHERE order_id=v_retry_order AND removed_ingredients='[]'::jsonb
  ) THEN
    RAISE EXCEPTION 'Orders without exclusions must store an empty snapshot';
  END IF;
END
$ingredient_checkout$;

RESET ROLE;
ROLLBACK;
SELECT 'removable ingredient validation, server snapshots, idempotency and delivery/dine-in checkout tests passed' AS result;
