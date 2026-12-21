-- Consolidate the customer and restaurant-staff SELECT policies.
-- A single permissive policy with an explicit OR preserves the existing access
-- model while avoiding repeated policy evaluation on orders and order_items.
BEGIN;

DROP POLICY IF EXISTS customer_reads_own_orders ON public.orders;
DROP POLICY IF EXISTS restaurant_staff_reads_orders ON public.orders;

CREATE POLICY customer_or_restaurant_staff_reads_orders
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    customer_id = (SELECT auth.uid())
    OR dawqly_private.has_restaurant_role(
      restaurant_id,
      ARRAY['owner','manager','editor']::public.restaurant_role[]
    )
  );

DROP POLICY IF EXISTS customer_reads_own_order_items ON public.order_items;
DROP POLICY IF EXISTS restaurant_staff_reads_order_items ON public.order_items;

CREATE POLICY customer_or_restaurant_staff_reads_order_items
  ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.orders AS o
      WHERE o.id = order_items.order_id
        AND o.customer_id = (SELECT auth.uid())
    )
    OR dawqly_private.has_restaurant_role(
      restaurant_id,
      ARRAY['owner','manager','editor']::public.restaurant_role[]
    )
  );

COMMIT;
