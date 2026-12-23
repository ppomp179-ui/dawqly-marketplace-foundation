-- Restore the original payment policies and drop payment FK indexes.
BEGIN;

DROP POLICY restaurant_payment_methods_authorized_update
  ON public.restaurant_payment_methods;
DROP POLICY payment_submissions_authenticated_read
  ON public.payment_submissions;
DROP POLICY restaurant_payment_methods_authenticated_read
  ON public.restaurant_payment_methods;
DROP POLICY restaurant_payment_methods_public_verified_read
  ON public.restaurant_payment_methods;

CREATE POLICY restaurant_payment_methods_public_verified_read
ON public.restaurant_payment_methods
FOR SELECT TO anon, authenticated
USING (
  is_active
  AND is_verified
  AND EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = restaurant_payment_methods.restaurant_id
      AND r.is_published
  )
  AND (
    branch_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.branches b
      WHERE b.restaurant_id = restaurant_payment_methods.restaurant_id
        AND b.id = restaurant_payment_methods.branch_id
        AND b.is_published
    )
  )
);

CREATE POLICY restaurant_payment_methods_staff_read
ON public.restaurant_payment_methods
FOR SELECT TO authenticated
USING (
  dawqly_private.has_restaurant_role(
    restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  )
);

CREATE POLICY restaurant_payment_methods_admin_read
ON public.restaurant_payment_methods
FOR SELECT TO authenticated
USING (dawqly_private.is_platform_admin());

CREATE POLICY restaurant_payment_methods_selected_order_read
ON public.restaurant_payment_methods
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.restaurant_id = restaurant_payment_methods.restaurant_id
      AND o.payment_method_id = restaurant_payment_methods.id
      AND o.customer_id = (SELECT auth.uid())
  )
);

CREATE POLICY payment_submissions_customer_read
ON public.payment_submissions
FOR SELECT TO authenticated
USING (customer_id = (SELECT auth.uid()));

CREATE POLICY payment_submissions_restaurant_manager_read
ON public.payment_submissions
FOR SELECT TO authenticated
USING (
  dawqly_private.has_restaurant_role(
    restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  )
);

CREATE POLICY restaurant_payment_methods_staff_update
ON public.restaurant_payment_methods
FOR UPDATE TO authenticated
USING (
  dawqly_private.has_restaurant_role(
    restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  )
)
WITH CHECK (
  dawqly_private.has_restaurant_role(
    restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  )
);

CREATE POLICY restaurant_payment_methods_admin_update
ON public.restaurant_payment_methods
FOR UPDATE TO authenticated
USING (dawqly_private.is_platform_admin())
WITH CHECK (dawqly_private.is_platform_admin());

DROP INDEX IF EXISTS public.payment_submissions_reviewed_by_lookup;
DROP INDEX IF EXISTS public.payment_submissions_restaurant_method_lookup;
DROP INDEX IF EXISTS public.payment_submissions_order_restaurant_lookup;
DROP INDEX IF EXISTS public.payment_submissions_customer_lookup;
DROP INDEX IF EXISTS public.payment_submissions_currency_lookup;
DROP INDEX IF EXISTS public.restaurant_payment_methods_verified_by_lookup;
DROP INDEX IF EXISTS public.restaurant_payment_methods_branch_lookup;
DROP INDEX IF EXISTS public.restaurant_payment_methods_currency_lookup;
DROP INDEX IF EXISTS public.restaurant_payment_methods_created_by_lookup;
DROP INDEX IF EXISTS public.orders_restaurant_payment_method_lookup;

COMMIT;
