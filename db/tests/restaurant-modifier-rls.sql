-- Tenant isolation for restaurant modifier groups, options and menu-item assignments.
-- Run only on a disposable/local/Staging database. All synthetic rows are rolled back.
BEGIN;

INSERT INTO auth.users(id,email,is_anonymous) VALUES
 ('d3100000-0000-4000-8000-000000000001','modifier-owner-a@example.invalid',false),
 ('d3100000-0000-4000-8000-000000000002','modifier-owner-b@example.invalid',false);

INSERT INTO public.restaurants(id,slug,name_ar,name_en,currency_code,is_published) VALUES
 ('d3200000-0000-4000-8000-000000000001','modifier-tenant-a','مطعم أ','Modifier Tenant A','ILS',true),
 ('d3200000-0000-4000-8000-000000000002','modifier-tenant-b','مطعم ب','Modifier Tenant B','ILS',true);

INSERT INTO public.restaurant_memberships(restaurant_id,user_id,role) VALUES
 ('d3200000-0000-4000-8000-000000000001','d3100000-0000-4000-8000-000000000001','owner'),
 ('d3200000-0000-4000-8000-000000000002','d3100000-0000-4000-8000-000000000002','owner');

INSERT INTO public.categories(id,restaurant_id,name_ar,name_en,is_published) VALUES
 ('d3300000-0000-4000-8000-000000000001','d3200000-0000-4000-8000-000000000001','وجبات','Meals',true),
 ('d3300000-0000-4000-8000-000000000002','d3200000-0000-4000-8000-000000000002','وجبات','Meals',true);

INSERT INTO public.menu_items(id,restaurant_id,category_id,name_ar,name_en,price,is_available,is_published) VALUES
 ('d3400000-0000-4000-8000-000000000001','d3200000-0000-4000-8000-000000000001','d3300000-0000-4000-8000-000000000001','وجبة أ','Meal A',20,true,true),
 ('d3400000-0000-4000-8000-000000000002','d3200000-0000-4000-8000-000000000002','d3300000-0000-4000-8000-000000000002','وجبة ب','Meal B',25,true,true);

INSERT INTO public.modifier_groups(id,restaurant_id,name_ar,name_en,min_selections,max_selections,is_published) VALUES
 ('d3500000-0000-4000-8000-000000000001','d3200000-0000-4000-8000-000000000001','الإضافات أ','Add-ons A',0,2,false),
 ('d3500000-0000-4000-8000-000000000002','d3200000-0000-4000-8000-000000000002','الإضافات ب','Add-ons B',0,2,false);

INSERT INTO public.modifier_options(id,restaurant_id,modifier_group_id,name_ar,name_en,price_delta,is_available,is_published) VALUES
 ('d3600000-0000-4000-8000-000000000001','d3200000-0000-4000-8000-000000000001','d3500000-0000-4000-8000-000000000001','جبنة أ','Cheese A',2,true,false),
 ('d3600000-0000-4000-8000-000000000002','d3200000-0000-4000-8000-000000000002','d3500000-0000-4000-8000-000000000002','جبنة ب','Cheese B',3,true,false);

INSERT INTO public.menu_item_modifier_groups(id,restaurant_id,menu_item_id,modifier_group_id,sort_order,is_published) VALUES
 ('d3700000-0000-4000-8000-000000000001','d3200000-0000-4000-8000-000000000001','d3400000-0000-4000-8000-000000000001','d3500000-0000-4000-8000-000000000001',0,false),
 ('d3700000-0000-4000-8000-000000000002','d3200000-0000-4000-8000-000000000002','d3400000-0000-4000-8000-000000000002','d3500000-0000-4000-8000-000000000002',0,false);

-- Restaurant A can read and update only its own modifier graph.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','d3100000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claims','{"sub":"d3100000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);

DO $tenant_a$
DECLARE
  v_rejected boolean;
  v_rows integer;
  v_group_count integer;
  v_has_role boolean;
  v_actor uuid;
BEGIN
  v_actor := auth.uid();
  v_has_role := dawqly_private.has_restaurant_role(
    'd3200000-0000-4000-8000-000000000001',
    ARRAY['owner','manager','editor']::public.restaurant_role[]
  );
  SELECT count(*) INTO v_group_count FROM public.modifier_groups
    WHERE id IN (
      'd3500000-0000-4000-8000-000000000001',
      'd3500000-0000-4000-8000-000000000002'
    );
  IF v_group_count <> 1
     OR NOT EXISTS (SELECT 1 FROM public.modifier_groups WHERE id='d3500000-0000-4000-8000-000000000001')
     OR EXISTS (SELECT 1 FROM public.modifier_groups WHERE id='d3500000-0000-4000-8000-000000000002') THEN
    RAISE EXCEPTION
      'Restaurant A modifier visibility mismatch: visible_rows=%, auth_uid=%, has_restaurant_role=%',
      v_group_count, v_actor, v_has_role;
  END IF;
  IF (SELECT count(*) FROM public.modifier_options
      WHERE id IN (
        'd3600000-0000-4000-8000-000000000001',
        'd3600000-0000-4000-8000-000000000002'
      )) <> 1
     OR NOT EXISTS (SELECT 1 FROM public.modifier_options WHERE id='d3600000-0000-4000-8000-000000000001')
     OR EXISTS (SELECT 1 FROM public.modifier_options WHERE id='d3600000-0000-4000-8000-000000000002') THEN
    RAISE EXCEPTION 'Restaurant A must see only its own modifier options';
  END IF;
  IF (SELECT count(*) FROM public.menu_item_modifier_groups
      WHERE id IN (
        'd3700000-0000-4000-8000-000000000001',
        'd3700000-0000-4000-8000-000000000002'
      )) <> 1
     OR NOT EXISTS (SELECT 1 FROM public.menu_item_modifier_groups WHERE id='d3700000-0000-4000-8000-000000000001')
     OR EXISTS (SELECT 1 FROM public.menu_item_modifier_groups WHERE id='d3700000-0000-4000-8000-000000000002') THEN
    RAISE EXCEPTION 'Restaurant A must see only its own menu-item assignments';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO public.modifier_groups(
      restaurant_id,name_ar,name_en,min_selections,max_selections,is_published
    ) VALUES (
      'd3200000-0000-4000-8000-000000000002','ممنوع','Forbidden',0,1,false
    );
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Restaurant A must not insert modifier groups into tenant B'; END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO public.modifier_options(
      restaurant_id,modifier_group_id,name_ar,name_en,price_delta,is_available,is_published
    ) VALUES (
      'd3200000-0000-4000-8000-000000000002',
      'd3500000-0000-4000-8000-000000000002',
      'ممنوع','Forbidden',0,true,false
    );
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Restaurant A must not insert options into tenant B'; END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO public.menu_item_modifier_groups(
      restaurant_id,menu_item_id,modifier_group_id,sort_order,is_published
    ) VALUES (
      'd3200000-0000-4000-8000-000000000002',
      'd3400000-0000-4000-8000-000000000002',
      'd3500000-0000-4000-8000-000000000002',0,false
    );
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Restaurant A must not create assignments in tenant B'; END IF;

  UPDATE public.modifier_groups
  SET is_published=false
  WHERE id='d3500000-0000-4000-8000-000000000002';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN RAISE EXCEPTION 'Restaurant A must not update tenant B modifier groups'; END IF;

  UPDATE public.modifier_options
  SET is_available=false
  WHERE id='d3600000-0000-4000-8000-000000000002';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN RAISE EXCEPTION 'Restaurant A must not update tenant B modifier options'; END IF;

  UPDATE public.menu_item_modifier_groups
  SET is_published=false
  WHERE id='d3700000-0000-4000-8000-000000000002';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN RAISE EXCEPTION 'Restaurant A must not update tenant B assignments'; END IF;

  -- Composite foreign keys prevent mixing a tenant-A row with tenant-B parent IDs.
  v_rejected := false;
  BEGIN
    INSERT INTO public.menu_item_modifier_groups(
      restaurant_id,menu_item_id,modifier_group_id,sort_order,is_published
    ) VALUES (
      'd3200000-0000-4000-8000-000000000001',
      'd3400000-0000-4000-8000-000000000002',
      'd3500000-0000-4000-8000-000000000001',1,false
    );
  EXCEPTION WHEN SQLSTATE '23503' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Composite tenant foreign key must reject cross-tenant menu assignment'; END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO public.modifier_options(
      restaurant_id,modifier_group_id,name_ar,name_en,price_delta,is_available,is_published
    ) VALUES (
      'd3200000-0000-4000-8000-000000000001',
      'd3500000-0000-4000-8000-000000000002',
      'ممنوع','Forbidden',0,true,false
    );
  EXCEPTION WHEN SQLSTATE '23503' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Composite tenant foreign key must reject cross-tenant modifier option'; END IF;
END
$tenant_a$;

RESET ROLE;

-- Restaurant B sees only its own records as well.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','d3100000-0000-4000-8000-000000000002',true);
SELECT set_config('request.jwt.claims','{"sub":"d3100000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
DO $tenant_b$
BEGIN
  IF (SELECT count(*) FROM public.modifier_groups
      WHERE id IN (
        'd3500000-0000-4000-8000-000000000001',
        'd3500000-0000-4000-8000-000000000002'
      )) <> 1
     OR NOT EXISTS (SELECT 1 FROM public.modifier_groups WHERE id='d3500000-0000-4000-8000-000000000002')
     OR EXISTS (SELECT 1 FROM public.modifier_groups WHERE id='d3500000-0000-4000-8000-000000000001') THEN
    RAISE EXCEPTION 'Restaurant B must see only its own modifier group';
  END IF;
  IF (SELECT count(*) FROM public.modifier_options
      WHERE id IN (
        'd3600000-0000-4000-8000-000000000001',
        'd3600000-0000-4000-8000-000000000002'
      )) <> 1
     OR NOT EXISTS (SELECT 1 FROM public.modifier_options WHERE id='d3600000-0000-4000-8000-000000000002')
     OR EXISTS (SELECT 1 FROM public.modifier_options WHERE id='d3600000-0000-4000-8000-000000000001') THEN
    RAISE EXCEPTION 'Restaurant B must see only its own modifier options';
  END IF;
  IF (SELECT count(*) FROM public.menu_item_modifier_groups
      WHERE id IN (
        'd3700000-0000-4000-8000-000000000001',
        'd3700000-0000-4000-8000-000000000002'
      )) <> 1
     OR NOT EXISTS (SELECT 1 FROM public.menu_item_modifier_groups WHERE id='d3700000-0000-4000-8000-000000000002')
     OR EXISTS (SELECT 1 FROM public.menu_item_modifier_groups WHERE id='d3700000-0000-4000-8000-000000000001') THEN
    RAISE EXCEPTION 'Restaurant B must see only its own menu-item assignments';
  END IF;
END
$tenant_b$;

RESET ROLE;
ROLLBACK;
SELECT 'modifier group, option, assignment and composite tenant-isolation tests passed' AS result;
