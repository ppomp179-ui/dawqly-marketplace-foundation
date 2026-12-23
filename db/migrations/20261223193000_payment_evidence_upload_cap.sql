-- Bound private payment evidence uploads per order and serialize them with
-- payment submission attempts. This prevents storage abuse via orphaned receipts.
BEGIN;

CREATE FUNCTION dawqly_private.enforce_payment_evidence_upload_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_restaurant_id uuid;
  v_order_id uuid;
  v_customer_id uuid;
  v_upload_count integer;
  v_submission_count integer;
  v_order_status text;
  v_payment_method_id uuid;
BEGIN
  IF NEW.bucket_id IS DISTINCT FROM 'dawqly-payment-evidence' THEN
    RETURN NEW;
  END IF;

  IF pg_catalog.array_length(pg_catalog.string_to_array(NEW.name, '/'), 1) <> 4
     OR pg_catalog.split_part(NEW.name, '/', 4) !~ '^[0-9a-f-]{36}[.](jpg|jpeg|png|webp|pdf)$' THEN
    RAISE EXCEPTION 'Invalid private payment evidence path' USING ERRCODE = '42501';
  END IF;

  -- Validate path identifiers by casting them to UUID. Storage RLS independently
  -- enforces the canonical customer upload path.
  v_restaurant_id := pg_catalog.split_part(NEW.name, '/', 1)::uuid;
  v_order_id := pg_catalog.split_part(NEW.name, '/', 2)::uuid;
  v_customer_id := pg_catalog.split_part(NEW.name, '/', 3)::uuid;
  PERFORM pg_catalog.split_part(pg_catalog.split_part(NEW.name, '/', 4), '.', 1)::uuid;

  v_restaurant_id := pg_catalog.split_part(NEW.name, '/', 1)::uuid;
  v_order_id := pg_catalog.split_part(NEW.name, '/', 2)::uuid;
  v_customer_id := pg_catalog.split_part(NEW.name, '/', 3)::uuid;

  IF auth.uid() IS NULL OR v_customer_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Payment evidence must be uploaded by the order customer' USING ERRCODE = '42501';
  END IF;

  -- Share the lock with prepare_payment_submission() so concurrent uploads and
  -- payment submissions cannot race the per-order counters.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('dawqly-payment-submission:' || v_order_id::text, 0)
  );

  SELECT o.status::text, o.payment_method_id
  INTO v_order_status, v_payment_method_id
  FROM public.orders o
  WHERE o.id = v_order_id
    AND o.restaurant_id = v_restaurant_id
    AND o.customer_id = v_customer_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment evidence path does not match this customer order' USING ERRCODE = '42501';
  END IF;

  IF v_order_status <> 'pending' OR v_payment_method_id IS NULL THEN
    RAISE EXCEPTION 'Payment evidence requires a pending order with a transfer destination' USING ERRCODE = '22023';
  END IF;

  SELECT pg_catalog.count(*) INTO v_upload_count
  FROM storage.objects so
  WHERE so.bucket_id = 'dawqly-payment-evidence'
    AND pg_catalog.split_part(so.name, '/', 2) = v_order_id::text;

  IF v_upload_count >= 5 THEN
    RAISE EXCEPTION 'A maximum of five evidence files may be uploaded per order' USING ERRCODE = 'P0001';
  END IF;

  SELECT pg_catalog.count(*) INTO v_submission_count
  FROM public.payment_submissions ps WHERE ps.order_id = v_order_id;

  IF v_submission_count >= 5 THEN
    RAISE EXCEPTION 'The payment submission attempt limit has been reached' USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.payment_submissions ps
    WHERE ps.order_id = v_order_id AND ps.status IN ('submitted', 'verified')
  ) THEN
    RAISE EXCEPTION 'A new evidence file cannot be uploaded after transfer submission' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION dawqly_private.enforce_payment_evidence_upload_limit()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER dawqly_payment_evidence_upload_limit
BEFORE INSERT ON storage.objects
FOR EACH ROW EXECUTE FUNCTION dawqly_private.enforce_payment_evidence_upload_limit();

COMMIT;
