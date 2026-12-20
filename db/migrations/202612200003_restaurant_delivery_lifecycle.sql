-- Add an explicit restaurant-managed delivery handoff stage.
-- Existing orders keep their current status; no order data is rewritten.
BEGIN;

ALTER TYPE public.order_status
  ADD VALUE IF NOT EXISTS 'out_for_delivery' AFTER 'ready';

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

REVOKE ALL ON FUNCTION public.transition_order_status(uuid, public.order_status)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_order_status(uuid, public.order_status)
  TO authenticated;

COMMIT;
