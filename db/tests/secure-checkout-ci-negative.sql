-- Extended negative security, validation, tenant isolation and lifecycle tests.
-- Runs only after the foundation, secure-order and hardening migrations in a
-- disposable PostgreSQL container. Never execute against production.
-- Everything runs inside one transaction that is rolled back at the end.

BEGIN;

-- Synthetic identities and catalog -------------------------------------------------
INSERT INTO auth.users(id,email) VALUES
 ('10000000-0000-4000-8000-000000000001','neg-customer-a@example.invalid'),
 ('10000000-0000-4000-8000-000000000002','neg-customer-b@example.invalid'),
 ('10000000-0000-4000-8000-000000000003','neg-owner-a@example.invalid'),
 ('10000000-0000-4000-8000-000000000004','neg-owner-b@example.invalid'),
 ('10000000-0000-4000-8000-000000000005','neg-editor-a@example.invalid'),
 ('10000000-0000-4000-8000-000000000006','neg-outsider@example.invalid');

INSERT INTO public.restaurants(id,slug,name_ar,name_en,currency_code,is_published) VALUES
 ('20000000-0000-4000-8000-000000000001','neg-tenant-a','أ','Tenant A','ILS',true),
 ('20000000-0000-4000-8000-000000000002','neg-tenant-b','ب','Tenant B','ILS',true),
 ('20000000-0000-4000-8000-000000000003','neg-tenant-c','ج','Tenant C Draft','ILS',false);

INSERT INTO public.restaurant_memberships(restaurant_id,user_id,role) VALUES
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','owner'),
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000005','editor'),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000004','owner'),
 ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003','owner');

INSERT INTO public.branches(id,restaurant_id,name_ar,name_en,timezone,service_area,is_published) VALUES
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','ف أ','Branch A','Asia/Gaza','gaza',true),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','ف ب','Branch B','Asia/Gaza','north-gaza',true),
 ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','ف مخفي','Hidden Branch A','Asia/Gaza',NULL,false);

INSERT INTO public.categories(id,restaurant_id,name_ar,name_en,is_published) VALUES
 ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','وجبات','Meals',true),
 ('40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','وجبات','Meals',true),
 ('40000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','مخفية','Draft Category',false);

INSERT INTO public.menu_items(id,restaurant_id,category_id,name_ar,name_en,price,is_available,is_published) VALUES
 ('50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','وجبة مع إضافات','Meal With Options',25,true,true),
 ('50000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','وجبة عادية','Plain Meal',30,true,true),
 ('50000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','غير متوفرة','Unavailable Meal',30,false,true),
 ('50000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000003','في فئة مخفية','Item In Draft Category',30,true,true),
 ('50000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002','وجبة ب','Meal B',40,true,true);

INSERT INTO public.delivery_zones(id,restaurant_id,branch_id,name_ar,name_en,delivery_fee,minimum_order,is_published) VALUES
 ('60000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','منطقة أ','Zone A',5,10,true),
 ('60000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','منطقة ب','Zone B',6,10,true),
 ('60000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','منطقة مخفية','Hidden Zone A',5,10,false);

INSERT INTO public.modifier_groups(id,restaurant_id,name_ar,name_en,min_selections,max_selections,is_published) VALUES
 ('a1000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','مجموعة أ','Group A',1,2,true),
 ('a1000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','مجموعة ب','Group B',0,1,true),
 ('a1000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','مجموعة غير مرتبطة','Unlinked Group A',0,1,true);

INSERT INTO public.modifier_options(id,restaurant_id,modifier_group_id,name_ar,name_en,price_delta,is_available,is_published) VALUES
 ('a2000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','خيار أ١','Option A1',2.50,true,true),
 ('a2000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','خيار أ٢','Option A2',0.50,true,true),
 ('a2000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','خيار غير متوفر','Unavailable Option',0.50,false,true),
 ('a2000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000002','خيار ب','Option B',1,true,true),
 ('a2000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000003','خيار من مجموعة أخرى','Option From Unlinked Group',1,true,true);

INSERT INTO public.menu_item_modifier_groups(restaurant_id,menu_item_id,modifier_group_id,is_published) VALUES
 ('20000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001',true),
 ('20000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000005','a1000000-0000-4000-8000-000000000002',true);

-- Customer A validation and negative RPC checks -----------------------------------
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

DO $$
DECLARE
  v_zone text := '60000000-0000-4000-8000-000000000001';
  v_branch text := '30000000-0000-4000-8000-000000000001';
  v_rest text := '20000000-0000-4000-8000-000000000001';
  v_plain text := '[{"menu_item_id":"50000000-0000-4000-8000-000000000002","quantity":1}]';
  v_many jsonb;
BEGIN
  -- NULL required customer fields must fail the clean validation path (22023).
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,NULL,'0500000001','Address','note',v_plain::jsonb,'80000000-0000-4000-8000-000000000101');
    RAISE EXCEPTION 'NULL customer name must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name',NULL,'Address','note',v_plain::jsonb,'80000000-0000-4000-8000-000000000102');
    RAISE EXCEPTION 'NULL customer phone must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001',NULL,'note',v_plain::jsonb,'80000000-0000-4000-8000-000000000103');
    RAISE EXCEPTION 'NULL delivery address must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note',NULL,'80000000-0000-4000-8000-000000000104');
    RAISE EXCEPTION 'NULL cart must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[]'::jsonb,'80000000-0000-4000-8000-000000000105');
    RAISE EXCEPTION 'Empty cart must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','{"not":"array"}'::jsonb,'80000000-0000-4000-8000-000000000106');
    RAISE EXCEPTION 'Non-array cart must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  SELECT jsonb_agg(jsonb_build_object('menu_item_id','50000000-0000-4000-8000-000000000002','quantity',1))
    INTO v_many FROM generate_series(1,51);
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note',v_many,'80000000-0000-4000-8000-000000000107');
    RAISE EXCEPTION 'More than 50 cart lines must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000002","quantity":1.5}]'::jsonb,'80000000-0000-4000-8000-000000000108');
    RAISE EXCEPTION 'Fractional quantity must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000002","quantity":51}]'::jsonb,'80000000-0000-4000-8000-000000000109');
    RAISE EXCEPTION 'Quantity above 50 must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000003","quantity":1}]'::jsonb,'80000000-0000-4000-8000-000000000110');
    RAISE EXCEPTION 'Unavailable menu item must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000004","quantity":1}]'::jsonb,'80000000-0000-4000-8000-000000000111');
    RAISE EXCEPTION 'Item in unpublished category must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000005","quantity":1}]'::jsonb,'80000000-0000-4000-8000-000000000112');
    RAISE EXCEPTION 'Cross-tenant menu item must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  -- Foreign branch and foreign/hidden delivery zone are rejected.
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,'30000000-0000-4000-8000-000000000002'::uuid,v_zone::uuid,'Name','0500000001','Address','note',v_plain::jsonb,'80000000-0000-4000-8000-000000000113');
    RAISE EXCEPTION 'Foreign branch must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,'60000000-0000-4000-8000-000000000003'::uuid,'Name','0500000001','Address','note',v_plain::jsonb,'80000000-0000-4000-8000-000000000114');
    RAISE EXCEPTION 'Unpublished delivery zone must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,'60000000-0000-4000-8000-000000000002'::uuid,'Name','0500000001','Address','note',v_plain::jsonb,'80000000-0000-4000-8000-000000000115');
    RAISE EXCEPTION 'Foreign delivery zone must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order('20000000-0000-4000-8000-000000000003'::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note',v_plain::jsonb,'80000000-0000-4000-8000-000000000116');
    RAISE EXCEPTION 'Unpublished restaurant must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  -- Required modifier group, duplicate option, unlinked-group option and foreign option.
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb,'80000000-0000-4000-8000-000000000117');
    RAISE EXCEPTION 'Missing required modifier option must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":1,"selected_option_ids":["a2000000-0000-4000-8000-000000000001","a2000000-0000-4000-8000-000000000001"]}]'::jsonb,'80000000-0000-4000-8000-000000000118');
    RAISE EXCEPTION 'Duplicate modifier option must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":1,"selected_option_ids":["a2000000-0000-4000-8000-000000000004"]}]'::jsonb,'80000000-0000-4000-8000-000000000119');
    RAISE EXCEPTION 'Option from a group not linked to the item must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":1,"selected_option_ids":["a2000000-0000-4000-8000-000000000003"]}]'::jsonb,'80000000-0000-4000-8000-000000000120');
    RAISE EXCEPTION 'Cross-tenant modifier option must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":1,"selected_option_ids":["a2000000-0000-4000-8000-000000000005"]}]'::jsonb,'80000000-0000-4000-8000-000000000127');
    RAISE EXCEPTION 'Unavailable modifier option must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  -- Malformed cart shapes are rejected without partial writes.
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000002","quantity":"2"}]'::jsonb,'80000000-0000-4000-8000-000000000122');
    RAISE EXCEPTION 'String quantity must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"not-a-uuid","quantity":1}]'::jsonb,'80000000-0000-4000-8000-000000000123');
    RAISE EXCEPTION 'Malformed menu item UUID must be rejected';
  EXCEPTION WHEN SQLSTATE '22P02' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":1,"selected_option_ids":{"a":"b"}}]'::jsonb,'80000000-0000-4000-8000-000000000124');
    RAISE EXCEPTION 'Object option selection must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":1,"selected_option_ids":[42]}]'::jsonb,'80000000-0000-4000-8000-000000000125');
    RAISE EXCEPTION 'Non-string option ID must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.submit_order(v_rest::uuid,v_branch::uuid,v_zone::uuid,'Name','0500000001','Address','note',jsonb_build_array(jsonb_build_object(
      'menu_item_id','50000000-0000-4000-8000-000000000001',
      'quantity',1,
      'selected_option_ids',(SELECT jsonb_agg((md5('opt-'||i))::uuid::text) FROM generate_series(1,41) i)
    )),'80000000-0000-4000-8000-000000000126');
    RAISE EXCEPTION 'More than 40 option IDs must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  -- Below-minimum order is checked below after a cheap item is seeded.
END $$;

-- Below-minimum order test needs a cheap published item; create it as migration owner later.
RESET ROLE;
INSERT INTO public.menu_items(id,restaurant_id,category_id,name_ar,name_en,price,is_available,is_published) VALUES
 ('50000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','صوص','Cheap Sauce',2,true,true);
DO $$
DECLARE v_rejected boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.menu_items(id,restaurant_id,category_id,name_ar,name_en,price)
    VALUES ('50000000-0000-4000-8000-000000000099','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','دقة','Precision',1.999);
    RAISE EXCEPTION 'Three decimal digits in ILS must be rejected';
  EXCEPTION WHEN SQLSTATE '23514' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Money precision trigger did not reject 1.999 ILS'; END IF;
  v_rejected := false;
  BEGIN
    INSERT INTO public.branches(id,restaurant_id,name_ar,name_en,timezone)
    VALUES ('30000000-0000-4000-8000-000000000099','20000000-0000-4000-8000-000000000001','x','x','Mars/Olympus');
    RAISE EXCEPTION 'Invalid timezone must be rejected';
  EXCEPTION WHEN SQLSTATE '23514' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Timezone validation trigger did not reject invalid timezone'; END IF;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
DO $$
BEGIN
  BEGIN
    PERFORM public.submit_order('20000000-0000-4000-8000-000000000001'::uuid,'30000000-0000-4000-8000-000000000001'::uuid,'60000000-0000-4000-8000-000000000001'::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000006","quantity":1}]'::jsonb,'80000000-0000-4000-8000-000000000121');
    RAISE EXCEPTION 'Order below zone minimum must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
END $$;

-- No failed call above may leave order or item rows behind.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.orders WHERE customer_id = auth.uid()) THEN
    RAISE EXCEPTION 'Rejected requests must not create orders';
  END IF;
END $$;

-- Server-side pricing, client-supplied price ignored, snapshots and idempotency ----
DO $$
DECLARE
  v_order uuid;
  v_retry uuid;
  v_other uuid;
  v_rejected boolean;
  v_subtotal numeric;
  v_total numeric;
  v_unit numeric;
  v_line numeric;
BEGIN
  v_order := public.submit_order(
    '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000001', 'Customer A', '0500000001', 'Address A', 'note',
    '[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":2,"price":0.01,"unit_price":0.01,"line_total":0.01,"total":0.01,"name":"Fake name","selected_option_ids":["a2000000-0000-4000-8000-000000000001"]}]'::jsonb,
    '80000000-0000-4000-8000-000000000201');
  SELECT subtotal, total INTO v_subtotal, v_total FROM public.orders WHERE id = v_order;
  IF v_subtotal <> 55 OR v_total <> 60 THEN
    RAISE EXCEPTION 'Server prices must win over client fields: got subtotal %, total %', v_subtotal, v_total;
  END IF;
  SELECT unit_price, line_total INTO v_unit, v_line FROM public.order_items WHERE order_id = v_order;
  IF v_unit <> 27.50 OR v_line <> 55 THEN
    RAISE EXCEPTION 'Option-adjusted price snapshot wrong: unit %, line %', v_unit, v_line;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.order_items
    WHERE order_id = v_order AND (item_name_en <> 'Meal With Options' OR item_name_ar <> 'وجبة مع إضافات')
  ) THEN RAISE EXCEPTION 'Client-supplied item name must be ignored'; END IF;

  -- Same request key and payload returns the same order without extra rows.
  v_retry := public.submit_order(
    '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000001', 'Customer A', '0500000001', 'Address A', 'note',
    '[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":2,"price":0.01,"unit_price":0.01,"line_total":0.01,"total":0.01,"name":"Fake name","selected_option_ids":["a2000000-0000-4000-8000-000000000001"]}]'::jsonb,
    '80000000-0000-4000-8000-000000000201');
  IF v_retry <> v_order THEN RAISE EXCEPTION 'Idempotent retry must return the same order'; END IF;
  IF (SELECT count(*) FROM public.order_items WHERE order_id = v_order) <> 1 THEN
    RAISE EXCEPTION 'Idempotent retry created extra item rows';
  END IF;

  -- Same request key with another payload is rejected.
  BEGIN
    PERFORM public.submit_order(
      '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
      '60000000-0000-4000-8000-000000000001', 'Customer A', '0500000001', 'Address A', 'note',
      '[{"menu_item_id":"50000000-0000-4000-8000-000000000001","quantity":1,"selected_option_ids":["a2000000-0000-4000-8000-000000000001"]}]'::jsonb,
      '80000000-0000-4000-8000-000000000201');
    RAISE EXCEPTION 'Reused request key with different payload must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;

  -- Multiple identical lines are each snapshotted and total correctly.
  v_other := public.submit_order(
    '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000001', 'Customer A', '0500000001', 'Address A', '',
    '[{"menu_item_id":"50000000-0000-4000-8000-000000000002","quantity":1},{"menu_item_id":"50000000-0000-4000-8000-000000000002","quantity":2}]'::jsonb,
    '80000000-0000-4000-8000-000000000202');
  IF (SELECT subtotal FROM public.orders WHERE id = v_other) <> 90 THEN RAISE EXCEPTION 'Duplicate lines subtotal wrong'; END IF;
  IF (SELECT count(*) FROM public.order_items WHERE order_id = v_other) <> 2 THEN
    RAISE EXCEPTION 'Each cart line must be snapshotted separately';
  END IF;
END $$;

-- Snapshot immutability after catalog edits (performed as catalog owner) -----------
RESET ROLE;
UPDATE public.menu_items SET price = 99, name_en = 'Renamed Meal', name_ar = 'وجبة معدلة'
  WHERE id = '50000000-0000-4000-8000-000000000001';
UPDATE public.modifier_options SET price_delta = 9, name_en = 'Renamed Option'
  WHERE id = 'a2000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
DO $$
DECLARE v_order uuid;
BEGIN
  SELECT id INTO v_order FROM public.orders WHERE customer_id = auth.uid() AND request_key = '80000000-0000-4000-8000-000000000201';
  IF (SELECT unit_price FROM public.order_items WHERE order_id = v_order) <> 27.50 THEN
    RAISE EXCEPTION 'Stored price snapshot changed after catalog edit';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.order_items WHERE order_id = v_order AND item_name_en = 'Meal With Options' AND selected_options->0->>'name_en' = 'Option A1' AND (selected_options->0->>'price_delta')::numeric = 2.50) THEN
    RAISE EXCEPTION 'Stored name or option snapshot changed after catalog edit';
  END IF;
END $$;

-- Customer B gets an order with the same request key (keys are per customer) ------
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
DO $$
DECLARE v_b uuid;
BEGIN
  v_b := public.submit_order(
    '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002',
    '60000000-0000-4000-8000-000000000002', 'Customer B', '0500000002', 'Address B', '',
    '[{"menu_item_id":"50000000-0000-4000-8000-000000000005","quantity":1}]'::jsonb,
    '80000000-0000-4000-8000-000000000201');
  IF v_b IS NULL THEN RAISE EXCEPTION 'Customer B order should succeed'; END IF;
  IF (SELECT total FROM public.orders WHERE id = v_b) <> 46 THEN RAISE EXCEPTION 'Customer B total wrong'; END IF;
END $$;

-- RLS isolation for customers -----------------------------------------------------
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.orders) <> 2 THEN RAISE EXCEPTION 'Customer A must see exactly 2 own orders'; END IF;
  IF (SELECT count(*) FROM public.order_items) <> 3 THEN RAISE EXCEPTION 'Customer A must see exactly 3 own item rows'; END IF;
  IF EXISTS (SELECT 1 FROM public.orders WHERE customer_id <> auth.uid()) THEN RAISE EXCEPTION 'Customer A sees another customer order'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.orders) <> 1 THEN RAISE EXCEPTION 'Customer B must see exactly 1 own order'; END IF;
  IF (SELECT count(*) FROM public.order_items) <> 1 THEN RAISE EXCEPTION 'Customer B must see exactly 1 own item row'; END IF;
END $$;

-- Status transition lifecycle and role gates --------------------------------------
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
DO $$
DECLARE v_order uuid;
BEGIN
  SELECT id INTO v_order FROM public.orders WHERE request_key = '80000000-0000-4000-8000-000000000202';
  PERFORM public.transition_order_status(v_order,'accepted');
  PERFORM public.transition_order_status(v_order,'preparing');
  PERFORM public.transition_order_status(v_order,'ready');
  BEGIN
    PERFORM public.transition_order_status(v_order,'completed');
    RAISE EXCEPTION 'Ready order must enter delivery before completion';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  PERFORM public.transition_order_status(v_order,'out_for_delivery');
  PERFORM public.transition_order_status(v_order,'completed');
  BEGIN
    PERFORM public.transition_order_status(v_order,'cancelled');
    RAISE EXCEPTION 'Completed order must be terminal';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.transition_order_status(v_order,'pending');
    RAISE EXCEPTION 'Status rollback must be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
END $$;

-- The five accepted status changes must each leave one actor-bound audit event.
DO $audit$
DECLARE
  v_order uuid;
  v_count integer;
  v_history text[];
BEGIN
  SELECT id INTO v_order
  FROM public.orders
  WHERE request_key = '80000000-0000-4000-8000-000000000202';

  SELECT count(*) INTO v_count
  FROM public.audit_events
  WHERE entity_type = 'order_status'
    AND entity_id = v_order::text
    AND action = 'UPDATE';
  IF v_count <> 5 THEN
    RAISE EXCEPTION 'Expected exactly five successful status audit events; found %', v_count;
  END IF;

  SELECT array_agg(
    (details->>'previous_status') || '->' || (details->>'new_status')
    ORDER BY id
  ) INTO v_history
  FROM public.audit_events
  WHERE entity_type = 'order_status'
    AND entity_id = v_order::text
    AND action = 'UPDATE';

  IF v_history IS DISTINCT FROM ARRAY[
    'pending->accepted',
    'accepted->preparing',
    'preparing->ready',
    'ready->out_for_delivery',
    'out_for_delivery->completed'
  ]::text[] THEN
    RAISE EXCEPTION 'Order audit history is missing, duplicated or out of order: %', v_history;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.audit_events
    WHERE entity_type = 'order_status'
      AND entity_id = v_order::text
      AND actor_user_id IS DISTINCT FROM '10000000-0000-4000-8000-000000000003'
  ) THEN
    RAISE EXCEPTION 'Status audit event recorded the wrong actor';
  END IF;
END
$audit$;

SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',true);
DO $$
DECLARE v_editor_rejected boolean := false;
BEGIN
  BEGIN
    PERFORM public.transition_order_status((SELECT id FROM public.orders LIMIT 1),'accepted');
    RAISE EXCEPTION 'Editor must not transition order status';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_editor_rejected := true;
  END;
  IF NOT v_editor_rejected THEN RAISE EXCEPTION 'Editor must not transition order status'; END IF;
END $$;
-- Tenant staff reads: editor A sees only tenant A; outsider sees no orders/items.
DO $$
BEGIN
  IF (SELECT count(*) FROM public.orders) <> 2 THEN RAISE EXCEPTION 'Editor A must see only tenant A orders'; END IF;
  IF EXISTS (SELECT 1 FROM public.orders WHERE restaurant_id <> '20000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Editor A sees another tenant order'; END IF;
  IF (SELECT count(*) FROM public.order_items) <> 3 THEN RAISE EXCEPTION 'Editor A must see only tenant A order items'; END IF;
  IF (SELECT count(*) FROM public.audit_events) <> 0 THEN RAISE EXCEPTION 'Editor must not read audit events'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000006',true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.orders) <> 0 THEN RAISE EXCEPTION 'Outsider must see no orders'; END IF;
  IF (SELECT count(*) FROM public.order_items) <> 0 THEN RAISE EXCEPTION 'Outsider must see no order items'; END IF;
  IF (SELECT count(*) FROM public.audit_events) <> 0 THEN RAISE EXCEPTION 'Outsider must see no audit events'; END IF;
  IF (SELECT count(*) FROM public.restaurant_memberships) <> 0 THEN RAISE EXCEPTION 'Outsider must see no memberships'; END IF;
END $$;

-- Direct order writes and anon execution are denied ------------------------------
DO $$
DECLARE v_rejected boolean;
BEGIN
  v_rejected := false;
  BEGIN
    UPDATE public.orders SET status='cancelled';
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Authenticated direct order update must be denied'; END IF;
  v_rejected := false;
  BEGIN
    DELETE FROM public.orders;
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Authenticated direct order delete must be denied'; END IF;
  v_rejected := false;
  BEGIN
    INSERT INTO public.order_items(order_id,restaurant_id,item_name_ar,item_name_en,unit_price,quantity,selected_options,line_total)
    VALUES ('70000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','x','x',1,1,'[]',1);
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Authenticated direct order item insert must be denied'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub','',true);
DO $$
DECLARE v_rejected boolean := false;
BEGIN
  BEGIN
    PERFORM public.submit_order('20000000-0000-4000-8000-000000000001'::uuid,'30000000-0000-4000-8000-000000000001'::uuid,'60000000-0000-4000-8000-000000000001'::uuid,'Name','0500000001','Address','note','[{"menu_item_id":"50000000-0000-4000-8000-000000000002","quantity":1}]'::jsonb,'80000000-0000-4000-8000-000000000301');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anon must not execute submit_order'; END IF;
  v_rejected := false;
  BEGIN
    PERFORM 1 FROM public.orders LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anon must not read orders'; END IF;
  v_rejected := false;
  BEGIN
    PERFORM 1 FROM public.order_items LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anon must not read order items'; END IF;
END $$;

-- Catalog tenant isolation and catalog write policies -----------------------------
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000006',true);
DO $$
DECLARE v_rejected boolean;
BEGIN
  -- Outsider cannot read unpublished draft restaurant or edit any catalog row.
  IF EXISTS (SELECT 1 FROM public.restaurants WHERE id='20000000-0000-4000-8000-000000000003') THEN
    RAISE EXCEPTION 'Outsider must not see unpublished restaurant';
  END IF;
  UPDATE public.restaurants SET is_published=false WHERE id='20000000-0000-4000-8000-000000000001';
  IF NOT (SELECT is_published FROM public.restaurants WHERE id='20000000-0000-4000-8000-000000000001') THEN
    RAISE EXCEPTION 'Outsider must not update restaurant';
  END IF;
  v_rejected := false;
  BEGIN
    INSERT INTO public.menu_items(restaurant_id,category_id,name_ar,name_en,price)
    VALUES ('20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','x','x',5);
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Outsider must not insert menu items'; END IF;
  v_rejected := false;
  BEGIN
    INSERT INTO public.restaurant_memberships(restaurant_id,user_id,role)
    VALUES ('20000000-0000-4000-8000-000000000001',auth.uid(),'owner');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Outsider must not insert memberships'; END IF;
  v_rejected := false;
  BEGIN
    INSERT INTO public.user_roles(user_id,role) VALUES (auth.uid(),'admin');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Outsider must not grant admin role'; END IF;
END $$;

-- Editor A can edit own menu items but cannot manage delivery zones or orders.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',true);
DO $$
BEGIN
  UPDATE public.menu_items SET description_en='Edited by editor' WHERE id='50000000-0000-4000-8000-000000000002';
  IF (SELECT description_en FROM public.menu_items WHERE id='50000000-0000-4000-8000-000000000002') <> 'Edited by editor' THEN
    RAISE EXCEPTION 'Editor should update own menu item';
  END IF;
  BEGIN
    INSERT INTO public.delivery_zones(restaurant_id,branch_id,name_ar,name_en,delivery_fee)
    VALUES ('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','x','x',1);
    RAISE EXCEPTION 'Editor must not create delivery zones';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF EXISTS (SELECT 1 FROM public.restaurants WHERE id='20000000-0000-4000-8000-000000000002')
     AND NOT EXISTS (SELECT 1 FROM public.restaurants WHERE id='20000000-0000-4000-8000-000000000002' AND is_published)
  THEN
    RAISE EXCEPTION 'Editor must not affect other tenant restaurant';
  END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
DO $$
DECLARE v_rejected boolean := false;
BEGIN
  IF (SELECT count(*) FROM public.audit_events) = 0 THEN
    RAISE EXCEPTION 'Owner must be able to read tenant audit events';
  END IF;
  -- Owner A cannot modify tenant B catalog rows.
  UPDATE public.menu_items SET price=1 WHERE id='50000000-0000-4000-8000-000000000005';
  IF (SELECT price FROM public.menu_items WHERE id='50000000-0000-4000-8000-000000000005') <> 40 THEN
    RAISE EXCEPTION 'Owner A must not update tenant B item';
  END IF;
  -- Currency change is blocked while orders exist.
  BEGIN
    UPDATE public.restaurants SET currency_code='USD' WHERE id='20000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Currency change must be blocked while orders exist';
  EXCEPTION WHEN SQLSTATE '23514' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Currency change must be blocked while orders exist'; END IF;
  -- Owner can add a manager but cannot grant owner or touch another tenant.
  PERFORM public.set_restaurant_member('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','manager');
  IF NOT EXISTS (SELECT 1 FROM public.restaurant_memberships WHERE restaurant_id='20000000-0000-4000-8000-000000000001' AND user_id='10000000-0000-4000-8000-000000000006' AND role='manager') THEN
    RAISE EXCEPTION 'Owner should add manager';
  END IF;
  BEGIN
    PERFORM public.set_restaurant_member('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','owner');
    RAISE EXCEPTION 'Owner escalation to owner must be blocked';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  BEGIN
    PERFORM public.set_restaurant_member('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000006','manager');
    RAISE EXCEPTION 'Owner must not manage another tenant';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
END $$;

-- Actor who was just promoted to manager can transition tenant A orders only.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000006',true);
DO $$
DECLARE v_order uuid;
BEGIN
  SELECT id INTO v_order FROM public.orders WHERE request_key='80000000-0000-4000-8000-000000000201';
  PERFORM public.transition_order_status(v_order,'accepted');
  PERFORM public.transition_order_status(v_order,'preparing');
  IF (SELECT status FROM public.orders WHERE id=v_order) <> 'preparing' THEN
    RAISE EXCEPTION 'Manager should transition own tenant order to preparing';
  END IF;
END $$;
RESET ROLE;

-- Self-service restaurant provisioning creates an owner membership but stays private.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
DO $$
DECLARE v_id uuid;
BEGIN
  v_id := public.create_restaurant('neg-self-service','مطعم جديد','New Restaurant','ILS');
  IF NOT EXISTS (SELECT 1 FROM public.restaurant_memberships WHERE restaurant_id=v_id AND user_id=auth.uid() AND role='owner') THEN
    RAISE EXCEPTION 'create_restaurant must create owner membership';
  END IF;
  IF (SELECT is_published FROM public.restaurants WHERE id=v_id) THEN
    RAISE EXCEPTION 'New restaurant must start unpublished';
  END IF;
END $$;
RESET ROLE;

ROLLBACK;
SELECT 'secure checkout negative, isolation and lifecycle checks passed' AS result;
