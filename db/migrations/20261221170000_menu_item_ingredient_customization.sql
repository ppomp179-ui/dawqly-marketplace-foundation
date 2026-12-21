-- Persist customer ingredient exclusions as trusted server-side order snapshots.
-- Only explicitly removable, published ingredients linked to the selected menu item are accepted.
BEGIN;

ALTER TABLE public.order_items
  ADD COLUMN removed_ingredients jsonb NOT NULL DEFAULT '[]'::jsonb
  CHECK (jsonb_typeof(removed_ingredients) = 'array');

CREATE OR REPLACE FUNCTION public.submit_order(
  p_restaurant_id uuid,
  p_branch_id uuid,
  p_delivery_zone_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_delivery_address text,
  p_customer_note text DEFAULT '',
  p_items jsonb DEFAULT '[]'::jsonb,
  p_request_key uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_customer uuid := auth.uid();
  v_restaurant public.restaurants%ROWTYPE;
  v_branch public.branches%ROWTYPE;
  v_zone public.delivery_zones%ROWTYPE;
  v_order_id uuid;
  v_existing_fingerprint text;
  v_request_fingerprint text;
  v_order_item jsonb;
  v_item_id uuid;
  v_qty integer;
  v_option_ids uuid[];
  v_removed_ingredient_ids uuid[];
  v_item public.menu_items%ROWTYPE;
  v_group record;
  v_selected_count integer;
  v_item_price numeric(19,4);
  v_line_total numeric(19,4);
  v_subtotal numeric(19,4) := 0;
  v_total numeric(19,4);
  v_options_snapshot jsonb;
  v_removed_ingredients_snapshot jsonb;
  v_units smallint;
  v_item_prices numeric(19,4)[] := ARRAY[]::numeric(19,4)[];
  v_item_snapshots jsonb[] := ARRAY[]::jsonb[];
  v_item_removed_snapshots jsonb[] := ARRAY[]::jsonb[];
  v_item_ids uuid[] := ARRAY[]::uuid[];
  v_item_names_ar text[] := ARRAY[]::text[];
  v_item_names_en text[] := ARRAY[]::text[];
  v_item_quantities integer[] := ARRAY[]::integer[];
  v_item_index integer;
BEGIN
  IF v_customer IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  IF p_request_key IS NULL THEN
    RAISE EXCEPTION 'Checkout request key required' USING ERRCODE = '22023';
  END IF;
  -- Serialize retries for the same authenticated customer/key before checking or inserting.
  -- Hash collisions only serialize unrelated requests; they do not affect correctness.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_customer::text || ':' || p_request_key::text, 0));
  v_request_fingerprint := md5(jsonb_build_object(
    'fulfillment_type','delivery',
    'restaurant_id',p_restaurant_id,'branch_id',p_branch_id,'delivery_zone_id',p_delivery_zone_id,
    'customer_name',btrim(coalesce(p_customer_name,'')),'customer_phone',btrim(coalesce(p_customer_phone,'')),
    'delivery_address',btrim(coalesce(p_delivery_address,'')),'customer_note',coalesce(p_customer_note,''),
    'items',p_items
  )::text);
  SELECT id, request_fingerprint INTO v_order_id, v_existing_fingerprint FROM public.orders
    WHERE customer_id = v_customer AND request_key = p_request_key;
  IF v_order_id IS NOT NULL THEN
    IF v_existing_fingerprint <> v_request_fingerprint THEN
      RAISE EXCEPTION 'Checkout request key was already used with a different payload' USING ERRCODE = '22023';
    END IF;
    RETURN v_order_id;
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Cart payload must be a JSON array' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_items) NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'Cart must contain between 1 and 50 item lines' USING ERRCODE = '22023';
  END IF;
  IF p_customer_name IS NULL OR p_customer_phone IS NULL OR p_delivery_address IS NULL
     OR length(btrim(p_customer_name)) NOT BETWEEN 1 AND 160
     OR length(btrim(p_customer_phone)) NOT BETWEEN 5 AND 40
     OR length(btrim(p_delivery_address)) NOT BETWEEN 3 AND 500
     OR length(coalesce(p_customer_note,'')) > 1000 THEN
    RAISE EXCEPTION 'Invalid customer or delivery details' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_restaurant FROM public.restaurants
    WHERE id = p_restaurant_id AND is_published FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Restaurant unavailable' USING ERRCODE = '22023'; END IF;

  SELECT * INTO v_branch FROM public.branches
    WHERE id = p_branch_id AND restaurant_id = p_restaurant_id AND is_published FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Branch unavailable' USING ERRCODE = '22023'; END IF;

  SELECT * INTO v_zone FROM public.delivery_zones
    WHERE id = p_delivery_zone_id AND restaurant_id = p_restaurant_id
      AND branch_id = p_branch_id AND is_published FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Delivery zone unavailable' USING ERRCODE = '22023'; END IF;

  SELECT minor_units INTO v_units FROM public.currencies WHERE code = v_restaurant.currency_code;
  IF v_units IS NULL THEN RAISE EXCEPTION 'Restaurant currency unsupported' USING ERRCODE = '22023'; END IF;

  -- Validate the full cart before writing. The transaction rolls back all writes on any error.
  FOR v_order_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_order_item) IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_order_item->'menu_item_id') IS DISTINCT FROM 'string'
       OR jsonb_typeof(v_order_item->'quantity') IS DISTINCT FROM 'number'
       OR (v_order_item ? 'selected_option_ids' AND jsonb_typeof(v_order_item->'selected_option_ids') IS DISTINCT FROM 'array')
       OR (v_order_item ? 'removed_ingredient_ids' AND jsonb_typeof(v_order_item->'removed_ingredient_ids') IS DISTINCT FROM 'array') THEN
      RAISE EXCEPTION 'Malformed cart line' USING ERRCODE = '22023';
    END IF;
    v_item_id := (v_order_item->>'menu_item_id')::uuid;
    IF (v_order_item->>'quantity')::numeric <> trunc((v_order_item->>'quantity')::numeric) THEN
      RAISE EXCEPTION 'Quantity must be a whole number' USING ERRCODE = '22023';
    END IF;
    v_qty := (v_order_item->>'quantity')::integer;
    IF v_qty NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Invalid quantity' USING ERRCODE = '22023'; END IF;

    SELECT mi.* INTO v_item FROM public.menu_items mi
      JOIN public.categories c ON c.id = mi.category_id AND c.restaurant_id = mi.restaurant_id
      WHERE mi.id = v_item_id AND mi.restaurant_id = p_restaurant_id
        AND mi.is_published AND mi.is_available AND c.is_published FOR SHARE OF mi, c;
    IF NOT FOUND THEN RAISE EXCEPTION 'Menu item unavailable' USING ERRCODE = '22023'; END IF;

    IF v_order_item ? 'selected_option_ids'
       AND jsonb_typeof(v_order_item->'selected_option_ids') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Modifier selections must be an array' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(coalesce(v_order_item->'selected_option_ids','[]'::jsonb)) opt
      WHERE jsonb_typeof(opt) IS DISTINCT FROM 'string'
    ) THEN
      RAISE EXCEPTION 'Modifier option IDs must be strings' USING ERRCODE = '22023';
    END IF;
    SELECT coalesce(array_agg(x::uuid), ARRAY[]::uuid[]) INTO v_option_ids
      FROM jsonb_array_elements_text(coalesce(v_order_item->'selected_option_ids','[]'::jsonb)) x;
    IF cardinality(v_option_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_option_ids) x) THEN
      RAISE EXCEPTION 'Duplicate modifier option' USING ERRCODE = '22023';
    END IF;
    IF cardinality(v_option_ids) > 40 THEN RAISE EXCEPTION 'Too many selected options' USING ERRCODE = '22023'; END IF;

    IF v_order_item ? 'removed_ingredient_ids'
       AND jsonb_typeof(v_order_item->'removed_ingredient_ids') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Removed ingredient IDs must be an array' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(coalesce(v_order_item->'removed_ingredient_ids','[]'::jsonb)) chosen
      WHERE jsonb_typeof(chosen) IS DISTINCT FROM 'string'
    ) THEN
      RAISE EXCEPTION 'Removed ingredient IDs must be strings' USING ERRCODE = '22023';
    END IF;
    SELECT coalesce(array_agg(x::uuid), ARRAY[]::uuid[]) INTO v_removed_ingredient_ids
      FROM jsonb_array_elements_text(coalesce(v_order_item->'removed_ingredient_ids','[]'::jsonb)) x;
    IF cardinality(v_removed_ingredient_ids) <>
       (SELECT count(DISTINCT x) FROM unnest(v_removed_ingredient_ids) x) THEN
      RAISE EXCEPTION 'Duplicate removed ingredient' USING ERRCODE = '22023';
    END IF;
    IF cardinality(v_removed_ingredient_ids) > 40 THEN
      RAISE EXCEPTION 'Too many removed ingredients' USING ERRCODE = '22023';
    END IF;

    -- A customer may omit only ingredients explicitly marked removable on this published item.
    -- Lock both the assignment and ingredient rows so the snapshot cannot race with edits.
    PERFORM 1
    FROM public.menu_item_ingredients mii
    JOIN public.ingredients i
      ON i.restaurant_id = mii.restaurant_id AND i.id = mii.ingredient_id
    WHERE mii.restaurant_id = p_restaurant_id
      AND mii.menu_item_id = v_item_id
      AND mii.ingredient_id = ANY(v_removed_ingredient_ids)
      AND mii.is_published
      AND mii.is_removable
      AND i.is_published
    FOR SHARE OF mii, i;

    IF EXISTS (
      SELECT 1
      FROM unnest(v_removed_ingredient_ids) chosen(id)
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.menu_item_ingredients mii
        JOIN public.ingredients i
          ON i.restaurant_id = mii.restaurant_id AND i.id = mii.ingredient_id
        WHERE mii.restaurant_id = p_restaurant_id
          AND mii.menu_item_id = v_item_id
          AND mii.ingredient_id = chosen.id
          AND mii.is_published
          AND mii.is_removable
          AND i.is_published
      )
    ) THEN
      RAISE EXCEPTION 'Invalid or non-removable ingredient selection' USING ERRCODE = '22023';
    END IF;

    -- Every selected option must be published, available, tenant-owned and linked to this item.
    -- Lock selected options and item/group links against concurrent price/availability edits
    -- until this transaction commits; validation and price snapshots use one stable set.
    PERFORM 1 FROM public.modifier_options mo
      WHERE mo.restaurant_id = p_restaurant_id AND mo.id = ANY(v_option_ids) FOR SHARE;
    PERFORM 1 FROM public.menu_item_modifier_groups mig
      WHERE mig.restaurant_id = p_restaurant_id AND mig.menu_item_id = v_item_id AND mig.is_published FOR SHARE;
    PERFORM 1 FROM public.modifier_groups mg
      WHERE mg.restaurant_id = p_restaurant_id AND mg.id IN (
        SELECT mig.modifier_group_id FROM public.menu_item_modifier_groups mig
        WHERE mig.restaurant_id = p_restaurant_id AND mig.menu_item_id = v_item_id AND mig.is_published
      ) FOR SHARE;
    IF EXISTS (
      SELECT 1 FROM unnest(v_option_ids) chosen(id)
      WHERE NOT EXISTS (
        SELECT 1 FROM public.menu_item_modifier_groups mig
        JOIN public.modifier_groups mg ON mg.id = mig.modifier_group_id
          AND mg.restaurant_id = mig.restaurant_id AND mg.is_published
        JOIN public.modifier_options mo ON mo.modifier_group_id = mg.id
          AND mo.restaurant_id = mg.restaurant_id AND mo.is_published AND mo.is_available
        WHERE mig.restaurant_id = p_restaurant_id AND mig.menu_item_id = v_item_id
          AND mig.is_published AND mo.id = chosen.id
      )
    ) THEN RAISE EXCEPTION 'Invalid or unavailable modifier option' USING ERRCODE = '22023'; END IF;

    -- Enforce min/max selections for every modifier group attached to this item.
    FOR v_group IN
      SELECT mg.id, mg.min_selections, mg.max_selections
      FROM public.menu_item_modifier_groups mig
      JOIN public.modifier_groups mg ON mg.id = mig.modifier_group_id
        AND mg.restaurant_id = mig.restaurant_id AND mg.is_published
      WHERE mig.restaurant_id = p_restaurant_id AND mig.menu_item_id = v_item_id AND mig.is_published
    LOOP
      SELECT count(*) INTO v_selected_count
      FROM public.modifier_options mo
      WHERE mo.restaurant_id = p_restaurant_id AND mo.modifier_group_id = v_group.id
        AND mo.id = ANY(v_option_ids) AND mo.is_published AND mo.is_available;
      IF v_selected_count < v_group.min_selections OR v_selected_count > v_group.max_selections THEN
        RAISE EXCEPTION 'Modifier selection count outside allowed range' USING ERRCODE = '22023';
      END IF;
    END LOOP;

    SELECT b.base_price + coalesce(sum(mo.price_delta),0), coalesce(jsonb_agg(jsonb_build_object(
      'id',mo.id,'name_ar',mo.name_ar,'name_en',mo.name_en,'price_delta',mo.price_delta
    ) ORDER BY mo.id) FILTER (WHERE mo.id IS NOT NULL),'[]'::jsonb)
    INTO v_item_price, v_options_snapshot
    FROM (SELECT v_item.price AS base_price) b
    LEFT JOIN public.modifier_options mo ON mo.restaurant_id = p_restaurant_id
      AND mo.id = ANY(v_option_ids) AND mo.is_published AND mo.is_available
    GROUP BY b.base_price;

    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id,
      'name_ar', i.name_ar,
      'name_en', i.name_en,
      'allergen_code', i.allergen_code
    ) ORDER BY i.name_en, i.id), '[]'::jsonb)
    INTO v_removed_ingredients_snapshot
    FROM public.menu_item_ingredients mii
    JOIN public.ingredients i
      ON i.restaurant_id = mii.restaurant_id AND i.id = mii.ingredient_id
    WHERE mii.restaurant_id = p_restaurant_id
      AND mii.menu_item_id = v_item_id
      AND mii.ingredient_id = ANY(v_removed_ingredient_ids)
      AND mii.is_published
      AND mii.is_removable
      AND i.is_published;

    IF v_item_price < 0 THEN
      RAISE EXCEPTION 'Modifier-adjusted item price cannot be negative' USING ERRCODE = '22023';
    END IF;
    v_line_total := v_item_price * v_qty;
    v_subtotal := v_subtotal + v_line_total;
    v_item_prices := array_append(v_item_prices, v_item_price);
    v_item_snapshots := array_append(v_item_snapshots, v_options_snapshot);
    v_item_removed_snapshots := array_append(v_item_removed_snapshots, v_removed_ingredients_snapshot);
    v_item_ids := array_append(v_item_ids, v_item_id);
    v_item_names_ar := array_append(v_item_names_ar, v_item.name_ar);
    v_item_names_en := array_append(v_item_names_en, v_item.name_en);
    v_item_quantities := array_append(v_item_quantities, v_qty);
  END LOOP;

  IF v_subtotal < v_zone.minimum_order THEN
    RAISE EXCEPTION 'Order is below delivery zone minimum' USING ERRCODE = '22023';
  END IF;
  IF v_subtotal <> round(v_subtotal, v_units) OR v_zone.delivery_fee <> round(v_zone.delivery_fee, v_units) THEN
    RAISE EXCEPTION 'Price precision does not match restaurant currency' USING ERRCODE = '22023';
  END IF;
  v_total := v_subtotal + v_zone.delivery_fee;

  INSERT INTO public.orders(customer_id,restaurant_id,branch_id,delivery_zone_id,request_key,request_fingerprint,status,currency_code,
    customer_name,customer_phone,delivery_address,customer_note,subtotal,delivery_fee,total)
  VALUES(v_customer,p_restaurant_id,p_branch_id,p_delivery_zone_id,p_request_key,v_request_fingerprint,'pending',v_restaurant.currency_code,
    btrim(p_customer_name),btrim(p_customer_phone),btrim(p_delivery_address),coalesce(p_customer_note,''),
    v_subtotal,v_zone.delivery_fee,v_total)
  ON CONFLICT (customer_id, request_key) DO NOTHING
  RETURNING id INTO v_order_id;
  IF v_order_id IS NULL THEN
    SELECT id, request_fingerprint INTO v_order_id, v_existing_fingerprint FROM public.orders
      WHERE customer_id = v_customer AND request_key = p_request_key;
    IF v_existing_fingerprint <> v_request_fingerprint THEN
      RAISE EXCEPTION 'Checkout request key was already used with a different payload' USING ERRCODE = '22023';
    END IF;
    RETURN v_order_id;
  END IF;

  FOR v_item_index IN 1..jsonb_array_length(p_items)
  LOOP
    INSERT INTO public.order_items(order_id,restaurant_id,menu_item_id,item_name_ar,item_name_en,unit_price,
      quantity,selected_options,removed_ingredients,line_total)
    VALUES(v_order_id,p_restaurant_id,v_item_ids[v_item_index],v_item_names_ar[v_item_index],v_item_names_en[v_item_index],
      v_item_prices[v_item_index],v_item_quantities[v_item_index],v_item_snapshots[v_item_index],
      v_item_removed_snapshots[v_item_index],
      v_item_prices[v_item_index]*v_item_quantities[v_item_index]);
  END LOOP;
  RETURN v_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_dine_in_order(
  p_restaurant_id uuid,
  p_branch_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_note text DEFAULT '',
  p_items jsonb DEFAULT '[]'::jsonb,
  p_request_key uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_customer uuid := auth.uid();
  v_restaurant public.restaurants%ROWTYPE;
  v_branch public.branches%ROWTYPE;
  v_order_id uuid;
  v_existing_fingerprint text;
  v_request_fingerprint text;
  v_order_item jsonb;
  v_item_id uuid;
  v_qty integer;
  v_option_ids uuid[];
  v_removed_ingredient_ids uuid[];
  v_item public.menu_items%ROWTYPE;
  v_group record;
  v_selected_count integer;
  v_item_price numeric(19,4);
  v_line_total numeric(19,4);
  v_subtotal numeric(19,4) := 0;
  v_total numeric(19,4);
  v_options_snapshot jsonb;
  v_removed_ingredients_snapshot jsonb;
  v_units smallint;
  v_item_prices numeric(19,4)[] := ARRAY[]::numeric(19,4)[];
  v_item_snapshots jsonb[] := ARRAY[]::jsonb[];
  v_item_removed_snapshots jsonb[] := ARRAY[]::jsonb[];
  v_item_ids uuid[] := ARRAY[]::uuid[];
  v_item_names_ar text[] := ARRAY[]::text[];
  v_item_names_en text[] := ARRAY[]::text[];
  v_item_quantities integer[] := ARRAY[]::integer[];
  v_item_index integer;
BEGIN
  IF v_customer IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  IF p_request_key IS NULL THEN
    RAISE EXCEPTION 'Checkout request key required' USING ERRCODE = '22023';
  END IF;
  -- Serialize retries for the same authenticated customer/key before checking or inserting.
  -- Hash collisions only serialize unrelated requests; they do not affect correctness.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_customer::text || ':' || p_request_key::text, 0));
  v_request_fingerprint := md5(jsonb_build_object(
    'fulfillment_type','dine_in',
    'restaurant_id',p_restaurant_id,'branch_id',p_branch_id,'delivery_zone_id',NULL,
    'customer_name',btrim(coalesce(p_customer_name,'')),'customer_phone',btrim(coalesce(p_customer_phone,'')),
    'delivery_address','','customer_note',coalesce(p_customer_note,''),
    'items',p_items
  )::text);
  SELECT id, request_fingerprint INTO v_order_id, v_existing_fingerprint FROM public.orders
    WHERE customer_id = v_customer AND request_key = p_request_key;
  IF v_order_id IS NOT NULL THEN
    IF v_existing_fingerprint <> v_request_fingerprint THEN
      RAISE EXCEPTION 'Checkout request key was already used with a different payload' USING ERRCODE = '22023';
    END IF;
    RETURN v_order_id;
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Cart payload must be a JSON array' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_items) NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'Cart must contain between 1 and 50 item lines' USING ERRCODE = '22023';
  END IF;
  IF p_customer_name IS NULL OR p_customer_phone IS NULL
     OR length(btrim(p_customer_name)) NOT BETWEEN 1 AND 160
     OR length(btrim(p_customer_phone)) NOT BETWEEN 5 AND 40
     OR length(coalesce(p_customer_note,'')) > 1000 THEN
    RAISE EXCEPTION 'Invalid dine-in customer details' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_restaurant FROM public.restaurants
    WHERE id = p_restaurant_id AND is_published FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Restaurant unavailable' USING ERRCODE = '22023'; END IF;

  SELECT * INTO v_branch FROM public.branches
    WHERE id = p_branch_id AND restaurant_id = p_restaurant_id AND is_published FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Branch unavailable' USING ERRCODE = '22023'; END IF;
  IF NOT v_branch.accepts_dine_in THEN
    RAISE EXCEPTION 'Dine-in orders are not accepted at this branch' USING ERRCODE = '22023';
  END IF;

  SELECT minor_units INTO v_units FROM public.currencies WHERE code = v_restaurant.currency_code;
  IF v_units IS NULL THEN RAISE EXCEPTION 'Restaurant currency unsupported' USING ERRCODE = '22023'; END IF;

  -- Validate the full cart before writing. The transaction rolls back all writes on any error.
  FOR v_order_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_order_item) IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_order_item->'menu_item_id') IS DISTINCT FROM 'string'
       OR jsonb_typeof(v_order_item->'quantity') IS DISTINCT FROM 'number'
       OR (v_order_item ? 'selected_option_ids' AND jsonb_typeof(v_order_item->'selected_option_ids') IS DISTINCT FROM 'array')
       OR (v_order_item ? 'removed_ingredient_ids' AND jsonb_typeof(v_order_item->'removed_ingredient_ids') IS DISTINCT FROM 'array') THEN
      RAISE EXCEPTION 'Malformed cart line' USING ERRCODE = '22023';
    END IF;
    v_item_id := (v_order_item->>'menu_item_id')::uuid;
    IF (v_order_item->>'quantity')::numeric <> trunc((v_order_item->>'quantity')::numeric) THEN
      RAISE EXCEPTION 'Quantity must be a whole number' USING ERRCODE = '22023';
    END IF;
    v_qty := (v_order_item->>'quantity')::integer;
    IF v_qty NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Invalid quantity' USING ERRCODE = '22023'; END IF;

    SELECT mi.* INTO v_item FROM public.menu_items mi
      JOIN public.categories c ON c.id = mi.category_id AND c.restaurant_id = mi.restaurant_id
      WHERE mi.id = v_item_id AND mi.restaurant_id = p_restaurant_id
        AND mi.is_published AND mi.is_available AND c.is_published FOR SHARE OF mi, c;
    IF NOT FOUND THEN RAISE EXCEPTION 'Menu item unavailable' USING ERRCODE = '22023'; END IF;

    IF v_order_item ? 'selected_option_ids'
       AND jsonb_typeof(v_order_item->'selected_option_ids') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Modifier selections must be an array' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(coalesce(v_order_item->'selected_option_ids','[]'::jsonb)) opt
      WHERE jsonb_typeof(opt) IS DISTINCT FROM 'string'
    ) THEN
      RAISE EXCEPTION 'Modifier option IDs must be strings' USING ERRCODE = '22023';
    END IF;
    SELECT coalesce(array_agg(x::uuid), ARRAY[]::uuid[]) INTO v_option_ids
      FROM jsonb_array_elements_text(coalesce(v_order_item->'selected_option_ids','[]'::jsonb)) x;
    IF cardinality(v_option_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_option_ids) x) THEN
      RAISE EXCEPTION 'Duplicate modifier option' USING ERRCODE = '22023';
    END IF;
    IF cardinality(v_option_ids) > 40 THEN RAISE EXCEPTION 'Too many selected options' USING ERRCODE = '22023'; END IF;

    IF v_order_item ? 'removed_ingredient_ids'
       AND jsonb_typeof(v_order_item->'removed_ingredient_ids') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Removed ingredient IDs must be an array' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(coalesce(v_order_item->'removed_ingredient_ids','[]'::jsonb)) chosen
      WHERE jsonb_typeof(chosen) IS DISTINCT FROM 'string'
    ) THEN
      RAISE EXCEPTION 'Removed ingredient IDs must be strings' USING ERRCODE = '22023';
    END IF;
    SELECT coalesce(array_agg(x::uuid), ARRAY[]::uuid[]) INTO v_removed_ingredient_ids
      FROM jsonb_array_elements_text(coalesce(v_order_item->'removed_ingredient_ids','[]'::jsonb)) x;
    IF cardinality(v_removed_ingredient_ids) <>
       (SELECT count(DISTINCT x) FROM unnest(v_removed_ingredient_ids) x) THEN
      RAISE EXCEPTION 'Duplicate removed ingredient' USING ERRCODE = '22023';
    END IF;
    IF cardinality(v_removed_ingredient_ids) > 40 THEN
      RAISE EXCEPTION 'Too many removed ingredients' USING ERRCODE = '22023';
    END IF;

    -- A customer may omit only ingredients explicitly marked removable on this published item.
    -- Lock both the assignment and ingredient rows so the snapshot cannot race with edits.
    PERFORM 1
    FROM public.menu_item_ingredients mii
    JOIN public.ingredients i
      ON i.restaurant_id = mii.restaurant_id AND i.id = mii.ingredient_id
    WHERE mii.restaurant_id = p_restaurant_id
      AND mii.menu_item_id = v_item_id
      AND mii.ingredient_id = ANY(v_removed_ingredient_ids)
      AND mii.is_published
      AND mii.is_removable
      AND i.is_published
    FOR SHARE OF mii, i;

    IF EXISTS (
      SELECT 1
      FROM unnest(v_removed_ingredient_ids) chosen(id)
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.menu_item_ingredients mii
        JOIN public.ingredients i
          ON i.restaurant_id = mii.restaurant_id AND i.id = mii.ingredient_id
        WHERE mii.restaurant_id = p_restaurant_id
          AND mii.menu_item_id = v_item_id
          AND mii.ingredient_id = chosen.id
          AND mii.is_published
          AND mii.is_removable
          AND i.is_published
      )
    ) THEN
      RAISE EXCEPTION 'Invalid or non-removable ingredient selection' USING ERRCODE = '22023';
    END IF;

    -- Every selected option must be published, available, tenant-owned and linked to this item.
    -- Lock selected options and item/group links against concurrent price/availability edits
    -- until this transaction commits; validation and price snapshots use one stable set.
    PERFORM 1 FROM public.modifier_options mo
      WHERE mo.restaurant_id = p_restaurant_id AND mo.id = ANY(v_option_ids) FOR SHARE;
    PERFORM 1 FROM public.menu_item_modifier_groups mig
      WHERE mig.restaurant_id = p_restaurant_id AND mig.menu_item_id = v_item_id AND mig.is_published FOR SHARE;
    PERFORM 1 FROM public.modifier_groups mg
      WHERE mg.restaurant_id = p_restaurant_id AND mg.id IN (
        SELECT mig.modifier_group_id FROM public.menu_item_modifier_groups mig
        WHERE mig.restaurant_id = p_restaurant_id AND mig.menu_item_id = v_item_id AND mig.is_published
      ) FOR SHARE;
    IF EXISTS (
      SELECT 1 FROM unnest(v_option_ids) chosen(id)
      WHERE NOT EXISTS (
        SELECT 1 FROM public.menu_item_modifier_groups mig
        JOIN public.modifier_groups mg ON mg.id = mig.modifier_group_id
          AND mg.restaurant_id = mig.restaurant_id AND mg.is_published
        JOIN public.modifier_options mo ON mo.modifier_group_id = mg.id
          AND mo.restaurant_id = mg.restaurant_id AND mo.is_published AND mo.is_available
        WHERE mig.restaurant_id = p_restaurant_id AND mig.menu_item_id = v_item_id
          AND mig.is_published AND mo.id = chosen.id
      )
    ) THEN RAISE EXCEPTION 'Invalid or unavailable modifier option' USING ERRCODE = '22023'; END IF;

    -- Enforce min/max selections for every modifier group attached to this item.
    FOR v_group IN
      SELECT mg.id, mg.min_selections, mg.max_selections
      FROM public.menu_item_modifier_groups mig
      JOIN public.modifier_groups mg ON mg.id = mig.modifier_group_id
        AND mg.restaurant_id = mig.restaurant_id AND mg.is_published
      WHERE mig.restaurant_id = p_restaurant_id AND mig.menu_item_id = v_item_id AND mig.is_published
    LOOP
      SELECT count(*) INTO v_selected_count
      FROM public.modifier_options mo
      WHERE mo.restaurant_id = p_restaurant_id AND mo.modifier_group_id = v_group.id
        AND mo.id = ANY(v_option_ids) AND mo.is_published AND mo.is_available;
      IF v_selected_count < v_group.min_selections OR v_selected_count > v_group.max_selections THEN
        RAISE EXCEPTION 'Modifier selection count outside allowed range' USING ERRCODE = '22023';
      END IF;
    END LOOP;

    SELECT b.base_price + coalesce(sum(mo.price_delta),0), coalesce(jsonb_agg(jsonb_build_object(
      'id',mo.id,'name_ar',mo.name_ar,'name_en',mo.name_en,'price_delta',mo.price_delta
    ) ORDER BY mo.id) FILTER (WHERE mo.id IS NOT NULL),'[]'::jsonb)
    INTO v_item_price, v_options_snapshot
    FROM (SELECT v_item.price AS base_price) b
    LEFT JOIN public.modifier_options mo ON mo.restaurant_id = p_restaurant_id
      AND mo.id = ANY(v_option_ids) AND mo.is_published AND mo.is_available
    GROUP BY b.base_price;

    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id,
      'name_ar', i.name_ar,
      'name_en', i.name_en,
      'allergen_code', i.allergen_code
    ) ORDER BY i.name_en, i.id), '[]'::jsonb)
    INTO v_removed_ingredients_snapshot
    FROM public.menu_item_ingredients mii
    JOIN public.ingredients i
      ON i.restaurant_id = mii.restaurant_id AND i.id = mii.ingredient_id
    WHERE mii.restaurant_id = p_restaurant_id
      AND mii.menu_item_id = v_item_id
      AND mii.ingredient_id = ANY(v_removed_ingredient_ids)
      AND mii.is_published
      AND mii.is_removable
      AND i.is_published;

    IF v_item_price < 0 THEN
      RAISE EXCEPTION 'Modifier-adjusted item price cannot be negative' USING ERRCODE = '22023';
    END IF;
    v_line_total := v_item_price * v_qty;
    v_subtotal := v_subtotal + v_line_total;
    v_item_prices := array_append(v_item_prices, v_item_price);
    v_item_snapshots := array_append(v_item_snapshots, v_options_snapshot);
    v_item_removed_snapshots := array_append(v_item_removed_snapshots, v_removed_ingredients_snapshot);
    v_item_ids := array_append(v_item_ids, v_item_id);
    v_item_names_ar := array_append(v_item_names_ar, v_item.name_ar);
    v_item_names_en := array_append(v_item_names_en, v_item.name_en);
    v_item_quantities := array_append(v_item_quantities, v_qty);
  END LOOP;

  IF v_subtotal <> round(v_subtotal, v_units) THEN
    RAISE EXCEPTION 'Price precision does not match restaurant currency' USING ERRCODE = '22023';
  END IF;
  v_total := v_subtotal;

  INSERT INTO public.orders(customer_id,restaurant_id,branch_id,delivery_zone_id,fulfillment_type,request_key,request_fingerprint,status,currency_code,
    customer_name,customer_phone,delivery_address,customer_note,subtotal,delivery_fee,total)
  VALUES(v_customer,p_restaurant_id,p_branch_id,NULL,'dine_in',p_request_key,v_request_fingerprint,'pending',v_restaurant.currency_code,
    btrim(p_customer_name),btrim(p_customer_phone),'',coalesce(p_customer_note,''),
    v_subtotal,0,v_total)
  ON CONFLICT (customer_id, request_key) DO NOTHING
  RETURNING id INTO v_order_id;
  IF v_order_id IS NULL THEN
    SELECT id, request_fingerprint INTO v_order_id, v_existing_fingerprint FROM public.orders
      WHERE customer_id = v_customer AND request_key = p_request_key;
    IF v_existing_fingerprint <> v_request_fingerprint THEN
      RAISE EXCEPTION 'Checkout request key was already used with a different payload' USING ERRCODE = '22023';
    END IF;
    RETURN v_order_id;
  END IF;

  FOR v_item_index IN 1..jsonb_array_length(p_items)
  LOOP
    INSERT INTO public.order_items(order_id,restaurant_id,menu_item_id,item_name_ar,item_name_en,unit_price,
      quantity,selected_options,removed_ingredients,line_total)
    VALUES(v_order_id,p_restaurant_id,v_item_ids[v_item_index],v_item_names_ar[v_item_index],v_item_names_en[v_item_index],
      v_item_prices[v_item_index],v_item_quantities[v_item_index],v_item_snapshots[v_item_index],
      v_item_removed_snapshots[v_item_index],
      v_item_prices[v_item_index]*v_item_quantities[v_item_index]);
  END LOOP;
  RETURN v_order_id;
END;
$$;


REVOKE ALL ON FUNCTION public.submit_dine_in_order(uuid,uuid,text,text,text,jsonb,uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_dine_in_order(uuid,uuid,text,text,text,jsonb,uuid)
  TO authenticated;

REVOKE ALL ON FUNCTION public.submit_order(uuid,uuid,uuid,text,text,text,text,jsonb,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_order(uuid,uuid,uuid,text,text,text,text,jsonb,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.submit_dine_in_order(uuid,uuid,text,text,text,jsonb,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_dine_in_order(uuid,uuid,text,text,text,jsonb,uuid) TO authenticated;

COMMIT;
