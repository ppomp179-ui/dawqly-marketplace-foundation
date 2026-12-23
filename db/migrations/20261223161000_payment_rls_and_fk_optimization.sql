-- Cover payment-related foreign keys and consolidate equivalent RLS policy branches.
-- The policy predicates remain logically identical; separate anonymous visibility is preserved.
BEGIN;

CREATE INDEX orders_restaurant_payment_method_lookup
  ON public.orders(restaurant_id, payment_method_id)
  WHERE payment_method_id IS NOT NULL;

CREATE INDEX restaurant_payment_methods_created_by_lookup
  ON public.restaurant_payment_methods(created_by);

CREATE INDEX restaurant_payment_methods_currency_lookup
  ON public.restaurant_payment_methods(currency_code);

CREATE INDEX restaurant_payment_methods_branch_lookup
  ON public.restaurant_payment_methods(restaurant_id, branch_id)
  WHERE branch_id IS NOT NULL;

CREATE INDEX restaurant_payment_methods_verified_by_lookup
  ON public.restaurant_payment_methods(verified_by)
  WHERE verified_by IS NOT NULL;

CREATE INDEX payment_submissions_currency_lookup
  ON public.payment_submissions(currency_code);

CREATE INDEX payment_submissions_customer_lookup
  ON public.payment_submissions(customer_id);

CREATE INDEX payment_submissions_order_restaurant_lookup
  ON public.payment_submissions(order_id, restaurant_id);

CREATE INDEX payment_submissions_restaurant_method_lookup
  ON public.payment_submissions(restaurant_id, payment_method_id);

CREATE INDEX payment_submissions_reviewed_by_lookup
  ON public.payment_submissions(reviewed_by)
  WHERE reviewed_by IS NOT NULL;

-- Anonymous visitors retain only the active + verified + published destination
-- visibility. Authenticated customer, restaurant and platform-admin paths are
-- combined into one permissive SELECT policy with equivalent OR semantics.
DROP POLICY restaurant_payment_methods_public_verified_read
  ON public.restaurant_payment_methods;
DROP POLICY restaurant_payment_methods_staff_read
  ON public.restaurant_payment_methods;
DROP POLICY restaurant_payment_methods_admin_read
  ON public.restaurant_payment_methods;
DROP POLICY restaurant_payment_methods_selected_order_read
  ON public.restaurant_payment_methods;

CREATE POLICY restaurant_payment_methods_public_verified_read
ON public.restaurant_payment_methods
FOR SELECT TO anon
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

CREATE POLICY restaurant_payment_methods_authenticated_read
ON public.restaurant_payment_methods
FOR SELECT TO authenticated
USING (
  (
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
  )
  OR dawqly_private.has_restaurant_role(
    restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  )
  OR dawqly_private.is_platform_admin()
  OR EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.restaurant_id = restaurant_payment_methods.restaurant_id
      AND o.payment_method_id = restaurant_payment_methods.id
      AND o.customer_id = (SELECT auth.uid())
  )
);

-- A single customer-or-manager predicate keeps the same read visibility while
-- removing overlapping permissive SELECT policies.
DROP POLICY payment_submissions_customer_read
  ON public.payment_submissions;
DROP POLICY payment_submissions_restaurant_manager_read
  ON public.payment_submissions;

CREATE POLICY payment_submissions_authenticated_read
ON public.payment_submissions
FOR SELECT TO authenticated
USING (
  customer_id = (SELECT auth.uid())
  OR dawqly_private.has_restaurant_role(
    restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  )
);

-- The platform-admin and owner/manager UPDATE paths remain separate in logic,
-- but are evaluated by one policy to avoid duplicate permissive UPDATE policies.
DROP POLICY restaurant_payment_methods_staff_update
  ON public.restaurant_payment_methods;
DROP POLICY restaurant_payment_methods_admin_update
  ON public.restaurant_payment_methods;

CREATE POLICY restaurant_payment_methods_authorized_update
ON public.restaurant_payment_methods
FOR UPDATE TO authenticated
USING (
  dawqly_private.is_platform_admin()
  OR dawqly_private.has_restaurant_role(
    restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  )
)
WITH CHECK (
  dawqly_private.is_platform_admin()
  OR dawqly_private.has_restaurant_role(
    restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  )
);

COMMIT;
