-- Roll back the manual transfer payment foundation.
-- Intended only for a disposable/local database in the reverse migration test.
-- No live/Production rollback is authorized by this file.
BEGIN;

DROP TRIGGER IF EXISTS orders_require_verified_transfer ON public.orders;
DROP FUNCTION IF EXISTS dawqly_private.require_verified_transfer_before_acceptance();

DROP TRIGGER IF EXISTS payment_submissions_review ON public.payment_submissions;
DROP FUNCTION IF EXISTS dawqly_private.review_payment_submission();

DROP TRIGGER IF EXISTS payment_submissions_prepare ON public.payment_submissions;
DROP FUNCTION IF EXISTS dawqly_private.prepare_payment_submission();

DROP POLICY IF EXISTS dawqly_payment_evidence_customer_or_manager_read ON storage.objects;
DROP POLICY IF EXISTS dawqly_payment_evidence_insert ON storage.objects;
DELETE FROM storage.buckets
WHERE id = 'dawqly-payment-evidence';

DROP TRIGGER IF EXISTS orders_payment_method_validate ON public.orders;
DROP FUNCTION IF EXISTS dawqly_private.validate_order_payment_method();

DROP TRIGGER IF EXISTS restaurant_payment_methods_validate ON public.restaurant_payment_methods;
DROP FUNCTION IF EXISTS dawqly_private.validate_restaurant_payment_method();

DROP FUNCTION IF EXISTS public.submit_dine_in_order_with_payment_method(
  uuid, uuid, text, text, text, jsonb, uuid, uuid
);
DROP FUNCTION IF EXISTS public.submit_order_with_payment_method(
  uuid, uuid, uuid, text, text, text, text, jsonb, uuid, uuid
);

DROP POLICY IF EXISTS payment_submissions_restaurant_manager_update ON public.payment_submissions;
DROP POLICY IF EXISTS payment_submissions_customer_insert ON public.payment_submissions;
DROP POLICY IF EXISTS payment_submissions_restaurant_manager_read ON public.payment_submissions;
DROP POLICY IF EXISTS payment_submissions_customer_read ON public.payment_submissions;

DROP POLICY IF EXISTS restaurant_payment_methods_selected_order_read ON public.restaurant_payment_methods;
DROP POLICY IF EXISTS orders_customer_attach_payment_method ON public.orders;
REVOKE UPDATE (payment_method_id) ON public.orders FROM authenticated;
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_payment_method_tenant_fk;
ALTER TABLE public.orders
  DROP COLUMN IF EXISTS payment_method_id;

DROP TABLE IF EXISTS public.payment_submissions;
DROP TABLE IF EXISTS public.restaurant_payment_methods;

DROP TYPE IF EXISTS public.payment_submission_status;
DROP TYPE IF EXISTS public.restaurant_payment_method_type;

COMMIT;
