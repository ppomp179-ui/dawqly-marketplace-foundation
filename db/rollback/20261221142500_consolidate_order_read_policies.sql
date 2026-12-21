-- Restore the pre-consolidation order SELECT policies.
BEGIN;

DROP POLICY IF EXISTS customer_or_restaurant_staff_reads_orders ON public.orders;
CREATE POLICY customer_reads_own_orders
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (customer_id = (SELECT auth.uid()));
CREATE POLICY restaurant_staff_reads_orders
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    dawqly_private.has_restaurant_role(
      restaurant_id,
      ARRAY['owner','manager','editor']::public.restaurant_role[]
    )
  );

DROP POLICY IF EXISTS customer_or_restaurant_staff_reads_order_items ON public.order_items;
CREATE POLICY customer_reads_own_order_items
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
  );
CREATE POLICY restaurant_staff_reads_order_items
  ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    dawqly_private.has_restaurant_role(
      restaurant_id,
      ARRAY['owner','manager','editor']::public.restaurant_role[]
    )
  );

COMMIT;
