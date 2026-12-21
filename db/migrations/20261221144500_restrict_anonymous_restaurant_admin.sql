-- Prevent anonymous Supabase Auth identities from acquiring restaurant administration.
-- Anonymous Auth sessions use the authenticated Postgres role. Always inspect the
-- signed JWT claim (not user_metadata) before granting privileged capabilities.
BEGIN;

CREATE OR REPLACE FUNCTION public.create_restaurant(
  p_slug text,
  p_name_ar text,
  p_name_en text,
  p_currency_code text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_restaurant uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION 'A permanent account is required to create a restaurant' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text || ':restaurant-create', 0));
  IF (
    SELECT count(*)
    FROM public.restaurant_memberships rm
    JOIN public.restaurants r ON r.id = rm.restaurant_id
    WHERE rm.user_id = v_user
      AND rm.role = 'owner'
      AND r.created_at >= now() - interval '24 hours'
  ) >= 3 THEN
    RAISE EXCEPTION 'Restaurant creation limit reached (3 per 24 hours)' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.restaurants(slug, name_ar, name_en, currency_code)
    VALUES(p_slug, p_name_ar, p_name_en, p_currency_code)
    RETURNING id INTO v_restaurant;
  INSERT INTO public.restaurant_memberships(restaurant_id, user_id, role)
    VALUES(v_restaurant, v_user, 'owner');
  RETURN v_restaurant;
END;
$$;

REVOKE ALL ON FUNCTION public.create_restaurant(text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_restaurant(text,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_restaurant_member(
  p_restaurant_id uuid,
  p_user_id uuid,
  p_role public.restaurant_role
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION 'A permanent account is required to manage restaurant members' USING ERRCODE = '42501';
  END IF;

  -- Anonymous identities cannot be promoted by another owner either.
  IF EXISTS (
    SELECT 1
    FROM auth.users AS target_user
    WHERE target_user.id = p_user_id
      AND target_user.is_anonymous
  ) THEN
    RAISE EXCEPTION 'Anonymous identities cannot become restaurant members' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.restaurants WHERE id = p_restaurant_id FOR UPDATE;
  IF NOT dawqly_private.has_restaurant_role(
    p_restaurant_id,
    ARRAY['owner']::public.restaurant_role[]
  ) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  IF p_role = 'owner' OR EXISTS (
    SELECT 1
    FROM public.restaurant_memberships
    WHERE restaurant_id = p_restaurant_id
      AND user_id = p_user_id
      AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Owner membership cannot be assigned or changed by this function' USING ERRCODE = '42501';
  END IF;

  IF p_role IS NULL THEN
    DELETE FROM public.restaurant_memberships
    WHERE restaurant_id = p_restaurant_id
      AND user_id = p_user_id;
  ELSE
    INSERT INTO public.restaurant_memberships(restaurant_id,user_id,role)
      VALUES(p_restaurant_id,p_user_id,p_role)
      ON CONFLICT (restaurant_id,user_id)
      DO UPDATE SET role = EXCLUDED.role;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_restaurant_member(uuid,uuid,public.restaurant_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_restaurant_member(uuid,uuid,public.restaurant_role) TO authenticated;

CREATE OR REPLACE FUNCTION public.transition_order_status(
  p_order_id uuid,
  p_next_status public.order_status
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_actor uuid := auth.uid();
  v_allowed boolean := false;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION 'A permanent restaurant account is required to change order status' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT dawqly_private.has_restaurant_role(
    v_order.restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  ) THEN
    RAISE EXCEPTION 'Restaurant manager access required' USING ERRCODE = '42501';
  END IF;

  -- Compare enum values as text so this migration can add and use the new
  -- label safely within one transaction on PostgreSQL.
  v_allowed := CASE v_order.status::text
    WHEN 'pending' THEN p_next_status::text IN ('accepted', 'cancelled')
    WHEN 'accepted' THEN p_next_status::text IN ('preparing', 'cancelled')
    WHEN 'preparing' THEN p_next_status::text IN ('ready', 'cancelled')
    WHEN 'ready' THEN p_next_status::text = 'out_for_delivery'
    WHEN 'out_for_delivery' THEN p_next_status::text = 'completed'
    ELSE false
  END;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Invalid order status transition' USING ERRCODE = '22023';
  END IF;

  UPDATE public.orders
  SET status = p_next_status, updated_at = pg_catalog.now()
  WHERE id = p_order_id;
END;
$function$;


REVOKE ALL ON FUNCTION public.transition_order_status(uuid,public.order_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_order_status(uuid,public.order_status) TO authenticated;

COMMIT;
