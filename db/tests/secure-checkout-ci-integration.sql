-- Synthetic multi-tenant RLS + checkout RPC integration smoke tests.
-- Runs only after foundation + secure-order migrations in the disposable CI PostgreSQL container.
-- Never execute against production. The test transaction is rolled back at the end.

BEGIN;

INSERT INTO auth.users(id,email) VALUES
 ('10000000-0000-4000-8000-000000000001','ci-customer-a@example.invalid'),
 ('10000000-0000-4000-8000-000000000002','ci-customer-b@example.invalid'),
 ('10000000-0000-4000-8000-000000000003','ci-owner-a@example.invalid'),
 ('10000000-0000-4000-8000-000000000004','ci-owner-b@example.invalid');

INSERT INTO public.restaurants(id,slug,name_ar,name_en,currency_code,is_published) VALUES
 ('20000000-0000-4000-8000-000000000001','ci-tenant-a','مطعم اختبار أ','Test Restaurant A','ILS',true),
 ('20000000-0000-4000-8000-000000000002','ci-tenant-b','مطعم اختبار ب','Test Restaurant B','ILS',true);

INSERT INTO public.restaurant_memberships(restaurant_id,user_id,role) VALUES
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','owner'),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000004','owner');

INSERT INTO public.branches(id,restaurant_id,name_ar,name_en,timezone,service_area,is_published) VALUES
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','فرع أ','Branch A','Asia/Gaza','gaza',true),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','فرع ب','Branch B','Asia/Gaza','north-gaza',true);

INSERT INTO public.categories(id,restaurant_id,name_ar,name_en,is_published) VALUES
 ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','وجبات','Meals',true),
 ('40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','وجبات','Meals',true);

INSERT INTO public.menu_items(id,restaurant_id,category_id,name_ar,name_en,price,is_available,is_published) VALUES
 ('50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','وجبة اختبار','Test Meal',25,true,true),
 ('50000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002','وجبة ب','Meal B',30,true,true);

INSERT INTO public.delivery_zones(id,restaurant_id,branch_id,name_ar,name_en,delivery_fee,minimum_order,is_published) VALUES
 ('60000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','منطقة أ','Zone A',5,10,true),
 ('60000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','منطقة ب','Zone B',6,10,true);

-- Insert two orders as migration/test owner, then assert each customer and tenant staff sees only their own.
INSERT INTO public.orders(id,customer_id,restaurant_id,branch_id,delivery_zone_id,request_key,request_fingerprint,status,currency_code,customer_name,customer_phone,delivery_address,subtotal,delivery_fee,total)
VALUES
 ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001',md5('ci-order-a'),'pending','ILS','Customer A','0500000001','Address A',25,5,30),
 ('70000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000002','80000000-0000-4000-8000-000000000002',md5('ci-order-b'),'pending','ILS','Customer B','0500000002','Address B',30,6,36);

INSERT INTO public.order_items(order_id,restaurant_id,menu_item_id,item_name_ar,item_name_en,unit_price,quantity,selected_options,line_total)
VALUES
 ('70000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','وجبة اختبار','Test Meal',25,1,'[]',25),
 ('70000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002','وجبة ب','Meal B',30,1,'[]',30);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.orders) <> 1 THEN RAISE EXCEPTION 'Customer A RLS expected exactly one order'; END IF;
  IF (SELECT count(*) FROM public.order_items) <> 1 THEN RAISE EXCEPTION 'Customer A RLS expected exactly one item snapshot'; END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.orders) <> 1 THEN RAISE EXCEPTION 'Restaurant A owner RLS expected exactly one tenant order'; END IF;
  IF (SELECT count(*) FROM public.order_items) <> 1 THEN RAISE EXCEPTION 'Restaurant A owner RLS expected exactly one tenant item snapshot'; END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.orders) <> 1 THEN RAISE EXCEPTION 'Restaurant B owner RLS expected exactly one tenant order'; END IF;
  IF (SELECT count(*) FROM public.order_items) <> 1 THEN RAISE EXCEPTION 'Restaurant B owner RLS expected exactly one tenant item snapshot'; END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.orders) <> 1 THEN RAISE EXCEPTION 'Customer B RLS expected exactly one order'; END IF;
  IF (SELECT count(*) FROM public.order_items) <> 1 THEN RAISE EXCEPTION 'Customer B RLS expected exactly one item snapshot'; END IF;
END $$;

RESET ROLE;
-- Authenticated customer A submits through the actual RPC; prices and delivery fee are server sourced.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
DO $$
DECLARE v_order uuid;
BEGIN
  v_order := public.submit_order(
    '20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000001',
    'Customer A','0500000001','Address A','CI integration',
    '[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":2}]'::jsonb,
    '80000000-0000-4000-8000-000000000003');
  IF NOT EXISTS (SELECT 1 FROM public.orders WHERE id=v_order AND customer_id=auth.uid() AND subtotal=50 AND delivery_fee=5 AND total=55) THEN
    RAISE EXCEPTION 'RPC order totals or ownership incorrect';
  END IF;
  IF (SELECT count(*) FROM public.order_items WHERE order_id=v_order) <> 1 THEN
    RAISE EXCEPTION 'RPC must create exactly one item snapshot';
  END IF;
  IF public.submit_order(
    '20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000001',
    'Customer A','0500000001','Address A','CI integration',
    '[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":2}]'::jsonb,
    '80000000-0000-4000-8000-000000000003') <> v_order THEN
    RAISE EXCEPTION 'Same request key must return same order UUID';
  END IF;
  IF (SELECT count(*) FROM public.orders WHERE customer_id=auth.uid() AND request_key='80000000-0000-4000-8000-000000000003') <> 1 THEN
    RAISE EXCEPTION 'Idempotent retry created duplicate orders';
  END IF;
END $$;


-- Negative security/validation checks for the customer context (customer A).
DO $$
DECLARE v_rejected boolean;
BEGIN
  -- Reusing a request UUID with a changed payload must be rejected, not silently replayed.
  v_rejected := false;
  BEGIN
    PERFORM public.submit_order(
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      '60000000-0000-4000-8000-000000000001',
      'Customer A','0500000001','Address A','Changed payload',
      '[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":3}]'::jsonb,
      '80000000-0000-4000-8000-000000000003');
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Changed payload under reused request key must be rejected'; END IF;

  -- A cart line from another restaurant must not be accepted in tenant A's checkout.
  v_rejected := false;
  BEGIN
    PERFORM public.submit_order(
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      '60000000-0000-4000-8000-000000000001',
      'Customer A','0500000001','Address A','Cross tenant item',
      '[{"menu_item_id":"50000000-0000-4000-8000-000000000002","quantity":1}]'::jsonb,
      '80000000-0000-4000-8000-000000000004');
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Cross-tenant menu item must be rejected'; END IF;

  -- A zero quantity must be rejected by the RPC validation.
  v_rejected := false;
  BEGIN
    PERFORM public.submit_order(
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      '60000000-0000-4000-8000-000000000001',
      'Customer A','0500000001','Address A','Invalid quantity',
      '[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":0}]'::jsonb,
      '80000000-0000-4000-8000-000000000005');
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Zero quantity must be rejected'; END IF;

  -- Customer must not be able to change order status through the staff-only RPC.
  v_rejected := false;
  BEGIN
    PERFORM public.transition_order_status('70000000-0000-4000-8000-000000000001','accepted');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Customer must not transition restaurant order status'; END IF;
END $$;

-- Direct client-side writes are denied at the SQL privilege layer, independent of RLS.
DO $$
DECLARE v_rejected boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.orders(customer_id,restaurant_id,branch_id,delivery_zone_id,request_key,request_fingerprint,status,currency_code,
      customer_name,customer_phone,delivery_address,subtotal,delivery_fee,total)
    VALUES ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001',
      '80000000-0000-4000-8000-000000000006',md5('direct-write'),'pending','ILS',
      'Customer A','0500000001','Address A',25,5,30);
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Authenticated direct order insert must be denied'; END IF;
END $$;


-- Restaurant A owner may advance its tenant order, but cannot move it backwards or touch tenant B.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
DO $$
DECLARE v_rejected boolean := false;
BEGIN
  PERFORM public.transition_order_status('70000000-0000-4000-8000-000000000001','accepted');
  IF (SELECT status FROM public.orders WHERE id='70000000-0000-4000-8000-000000000001') <> 'accepted' THEN
    RAISE EXCEPTION 'Restaurant A owner should be able to accept own order';
  END IF;
  BEGIN
    PERFORM public.transition_order_status('70000000-0000-4000-8000-000000000001','pending');
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Invalid backward transition must be rejected'; END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
DO $$
DECLARE v_rejected boolean := false;
BEGIN
  BEGIN
    PERFORM public.transition_order_status('70000000-0000-4000-8000-000000000001','preparing');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Restaurant B owner must not transition tenant A order'; END IF;
END $$;

-- Direct client UPDATE and DELETE are denied as well as INSERT.
DO $$
DECLARE v_update_rejected boolean := false; v_delete_rejected boolean := false;
BEGIN
  BEGIN
    UPDATE public.orders SET status='cancelled' WHERE id='70000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN insufficient_privilege THEN v_update_rejected := true;
  END;
  BEGIN
    DELETE FROM public.orders WHERE id='70000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN insufficient_privilege THEN v_delete_rejected := true;
  END;
  IF NOT v_update_rejected THEN RAISE EXCEPTION 'Authenticated direct order update must be denied'; END IF;
  IF NOT v_delete_rejected THEN RAISE EXCEPTION 'Authenticated direct order delete must be denied'; END IF;
END $$;

RESET ROLE;
ROLLBACK;
SELECT 'RLS tenant isolation + secure submit RPC integration checks passed' AS result;
