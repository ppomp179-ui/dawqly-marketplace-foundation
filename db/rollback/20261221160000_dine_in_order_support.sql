-- Remove dine-in functionality and restore delivery-only transitions.
BEGIN;

DROP FUNCTION IF EXISTS public.submit_dine_in_order(uuid,uuid,text,text,text,jsonb,uuid);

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

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002'; END IF;
  IF NOT dawqly_private.has_restaurant_role(
    v_order.restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  ) THEN
    RAISE EXCEPTION 'Restaurant manager access required' USING ERRCODE = '42501';
  END IF;

  v_allowed := CASE v_order.status::text
    WHEN 'pending' THEN p_next_status::text IN ('accepted', 'cancelled')
    WHEN 'accepted' THEN p_next_status::text IN ('preparing', 'cancelled')
    WHEN 'preparing' THEN p_next_status::text IN ('ready', 'cancelled')
    WHEN 'ready' THEN p_next_status::text = 'out_for_delivery'
    WHEN 'out_for_delivery' THEN p_next_status::text = 'completed'
    ELSE false
  END;
  IF NOT v_allowed THEN RAISE EXCEPTION 'Invalid order status transition' USING ERRCODE = '22023'; END IF;
  UPDATE public.orders SET status = p_next_status, updated_at = pg_catalog.now() WHERE id = p_order_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.transition_order_status(uuid, public.order_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_order_status(uuid, public.order_status) TO authenticated;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_dine_in_delivery_fee_zero,
  DROP CONSTRAINT IF EXISTS orders_fulfillment_address_zone_check,
  DROP COLUMN IF EXISTS fulfillment_type;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_delivery_address_check
  CHECK (length(btrim(delivery_address)) BETWEEN 3 AND 500);

ALTER TABLE public.branches
  DROP COLUMN IF EXISTS accepts_dine_in;

COMMIT;
