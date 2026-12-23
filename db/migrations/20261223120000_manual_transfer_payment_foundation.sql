-- Manual transfer payment foundation for Gaza-first marketplace operations.
-- Funds move directly to the restaurant's verified bank/e-wallet destination.
-- DAWQLY does not receive, custody or settle customer funds.
-- Customer-submitted transfer references/receipts are claims, not proof of settlement.
BEGIN;

CREATE TYPE public.restaurant_payment_method_type AS ENUM (
  'bank_transfer',
  'wallet_transfer'
);

CREATE TYPE public.payment_submission_status AS ENUM (
  'submitted',
  'verified',
  'rejected'
);

-- A payment destination is tenant-owned. Customers may discover only active,
-- platform-verified destinations. Owners/managers can create destinations, but
-- only a platform administrator can verify the merchant's account ownership.
CREATE TABLE public.restaurant_payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid,
  method_type public.restaurant_payment_method_type NOT NULL,
  provider_name text NOT NULL CHECK (length(btrim(provider_name)) BETWEEN 2 AND 100),
  display_label text NOT NULL DEFAULT '' CHECK (length(display_label) <= 120),
  account_holder_name text NOT NULL CHECK (length(btrim(account_holder_name)) BETWEEN 2 AND 160),
  account_identifier text NOT NULL CHECK (length(btrim(account_identifier)) BETWEEN 3 AND 160),
  currency_code text NOT NULL REFERENCES public.currencies(code),
  instructions_ar text NOT NULL DEFAULT '' CHECK (length(instructions_ar) <= 1200),
  instructions_en text NOT NULL DEFAULT '' CHECK (length(instructions_en) <= 1200),
  is_active boolean NOT NULL DEFAULT false,
  is_verified boolean NOT NULL DEFAULT false,
  CONSTRAINT restaurant_payment_methods_active_requires_verification
    CHECK (NOT is_active OR is_verified),
  verified_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  verified_at timestamptz,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (restaurant_id, branch_id)
    REFERENCES public.branches(restaurant_id, id) ON DELETE RESTRICT,
  UNIQUE (restaurant_id, id),
  CHECK (
    (is_verified AND verified_by IS NOT NULL AND verified_at IS NOT NULL)
    OR (NOT is_verified AND verified_by IS NULL AND verified_at IS NULL)
  )
);

CREATE INDEX restaurant_payment_methods_public_lookup
  ON public.restaurant_payment_methods(restaurant_id, is_active, is_verified, currency_code);

ALTER TABLE public.restaurant_payment_methods ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.restaurant_payment_methods FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, restaurant_id, branch_id, method_type, provider_name, display_label,
  account_holder_name, account_identifier, currency_code, instructions_ar, instructions_en,
  is_active, is_verified
) ON public.restaurant_payment_methods TO anon;
GRANT SELECT (
  id, restaurant_id, branch_id, method_type, provider_name, display_label,
  account_holder_name, account_identifier, currency_code, instructions_ar, instructions_en,
  is_active, is_verified, created_at, updated_at
) ON public.restaurant_payment_methods TO authenticated;
GRANT INSERT (
  id, restaurant_id, branch_id, method_type, provider_name, display_label,
  account_holder_name, account_identifier, currency_code, instructions_ar, instructions_en, is_active
) ON public.restaurant_payment_methods TO authenticated;
GRANT UPDATE (
  branch_id, method_type, provider_name, display_label, account_holder_name,
  account_identifier, currency_code, instructions_ar, instructions_en, is_active, is_verified
) ON public.restaurant_payment_methods TO authenticated;
GRANT ALL ON public.restaurant_payment_methods TO service_role;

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

CREATE POLICY restaurant_payment_methods_staff_insert
ON public.restaurant_payment_methods
FOR INSERT TO authenticated
WITH CHECK (
  NOT is_verified
  AND dawqly_private.has_restaurant_role(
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

-- Staff can deactivate a verified destination, but cannot silently replace its
-- bank/wallet identity or self-approve it. Destination changes require a new row
-- and a fresh platform verification.
CREATE FUNCTION dawqly_private.validate_restaurant_payment_method()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_restaurant_currency text;
  v_is_admin boolean := coalesce(dawqly_private.is_platform_admin(), false);
  v_validate_tenant boolean := false;
  v_identity_changed boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NULL OR NOT dawqly_private.has_restaurant_role(
      NEW.restaurant_id,
      ARRAY['owner', 'manager']::public.restaurant_role[]
    ) THEN
      RAISE EXCEPTION 'Restaurant owner or manager access required'
        USING ERRCODE = '42501';
    END IF;

    NEW.created_by := auth.uid();
    -- Never allow a restaurant to pre-activate a destination before platform
    -- verification, even when bypassing the browser client and calling PostgREST.
    NEW.is_active := false;
    NEW.is_verified := false;
    NEW.verified_by := NULL;
    NEW.verified_at := NULL;
    v_validate_tenant := true;
  ELSE
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.restaurant_id IS DISTINCT FROM OLD.restaurant_id
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Payment destination identity is immutable'
        USING ERRCODE = '22023';
    END IF;

    IF NEW.is_verified IS DISTINCT FROM OLD.is_verified THEN
      IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Only a platform administrator can verify a payment destination'
          USING ERRCODE = '42501';
      END IF;
      IF NEW.is_verified THEN
        NEW.verified_by := auth.uid();
        NEW.verified_at := pg_catalog.now();
      ELSE
        NEW.verified_by := NULL;
        NEW.verified_at := NULL;
        -- Revoking ownership verification must immediately hide the destination.
        NEW.is_active := false;
      END IF;
    ELSIF NEW.verified_by IS DISTINCT FROM OLD.verified_by
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
      RAISE EXCEPTION 'Verification audit fields are system managed'
        USING ERRCODE = '22023';
    END IF;

    v_identity_changed :=
      NEW.method_type IS DISTINCT FROM OLD.method_type
      OR NEW.provider_name IS DISTINCT FROM OLD.provider_name
      OR NEW.account_holder_name IS DISTINCT FROM OLD.account_holder_name
      OR NEW.account_identifier IS DISTINCT FROM OLD.account_identifier
      OR NEW.currency_code IS DISTINCT FROM OLD.currency_code
      OR NEW.branch_id IS DISTINCT FROM OLD.branch_id;

    IF OLD.is_verified AND v_identity_changed THEN
      RAISE EXCEPTION 'A verified destination cannot be edited; create a new destination for re-verification'
        USING ERRCODE = '22023';
    END IF;
    IF v_is_admin AND v_identity_changed THEN
      RAISE EXCEPTION 'Platform administrators may verify a merchant destination but may not replace its bank or wallet details'
        USING ERRCODE = '22023';
    END IF;
    v_validate_tenant := v_identity_changed;
  END IF;

  IF v_validate_tenant THEN
    SELECT r.currency_code INTO v_restaurant_currency
    FROM public.restaurants r
    WHERE r.id = NEW.restaurant_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Restaurant not found'
        USING ERRCODE = 'P0002';
    END IF;
    IF NEW.currency_code <> v_restaurant_currency THEN
      RAISE EXCEPTION 'Payment destination currency must match the restaurant currency'
        USING ERRCODE = '22023';
    END IF;
    IF NEW.branch_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.branches b
      WHERE b.restaurant_id = NEW.restaurant_id
        AND b.id = NEW.branch_id
    ) THEN
      RAISE EXCEPTION 'Payment destination branch does not belong to this restaurant'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION dawqly_private.validate_restaurant_payment_method()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER restaurant_payment_methods_validate
BEFORE INSERT OR UPDATE ON public.restaurant_payment_methods
FOR EACH ROW
EXECUTE FUNCTION dawqly_private.validate_restaurant_payment_method();

ALTER TABLE public.orders
  ADD COLUMN payment_method_id uuid;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_method_tenant_fk
  FOREIGN KEY (restaurant_id, payment_method_id)
  REFERENCES public.restaurant_payment_methods(restaurant_id, id)
  ON DELETE RESTRICT;

CREATE INDEX orders_payment_method_lookup
  ON public.orders(payment_method_id)
  WHERE payment_method_id IS NOT NULL;

-- This policy is defined only after payment_method_id exists on orders.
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


-- The customer may attach exactly one active, verified destination to their own
-- pending order. Prices, order ownership, tenant and currency remain server-owned.
GRANT UPDATE (payment_method_id) ON public.orders TO authenticated;

CREATE POLICY orders_customer_attach_payment_method
ON public.orders
FOR UPDATE TO authenticated
USING (
  customer_id = (SELECT auth.uid())
  AND status = 'pending'
  AND payment_method_id IS NULL
)
WITH CHECK (
  customer_id = (SELECT auth.uid())
  AND status = 'pending'
  AND payment_method_id IS NOT NULL
);

CREATE FUNCTION dawqly_private.validate_order_payment_method()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_method record;
BEGIN
  IF NEW.payment_method_id IS NOT DISTINCT FROM OLD.payment_method_id THEN
    RETURN NEW;
  END IF;

  IF OLD.payment_method_id IS NOT NULL
     OR NEW.payment_method_id IS NULL
     OR OLD.status <> 'pending'
     OR NEW.status <> 'pending'
     OR NEW.customer_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'A payment destination can only be attached once by the customer to their pending order'
      USING ERRCODE = '42501';
  END IF;

  SELECT
    m.id, m.restaurant_id, m.branch_id, m.method_type, m.provider_name, m.display_label,
    m.account_holder_name, m.account_identifier, m.currency_code, m.instructions_ar,
    m.instructions_en, m.is_active, m.is_verified, m.created_at, m.updated_at
  INTO v_method
  FROM public.restaurant_payment_methods m
  WHERE m.id = NEW.payment_method_id
    AND m.restaurant_id = NEW.restaurant_id;

  IF NOT FOUND
     OR NOT v_method.is_active
     OR NOT v_method.is_verified
     OR v_method.currency_code <> NEW.currency_code
     OR (v_method.branch_id IS NOT NULL AND v_method.branch_id <> NEW.branch_id) THEN
    RAISE EXCEPTION 'Payment destination is not active, verified or eligible for this order'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION dawqly_private.validate_order_payment_method()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER orders_payment_method_validate
BEFORE UPDATE OF payment_method_id ON public.orders
FOR EACH ROW
EXECUTE FUNCTION dawqly_private.validate_order_payment_method();

-- These SECURITY INVOKER wrappers keep the existing secure checkout RPCs as the
-- single source of order pricing and validation. The destination is attached in
-- the same transaction; any invalid destination rolls back the inserted order.
CREATE FUNCTION public.submit_order_with_payment_method(
  p_restaurant_id uuid,
  p_branch_id uuid,
  p_delivery_zone_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_delivery_address text,
  p_customer_note text DEFAULT '',
  p_items jsonb DEFAULT '[]'::jsonb,
  p_request_key uuid DEFAULT NULL,
  p_payment_method_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_order_id uuid;
  v_existing_method_id uuid;
BEGIN
  IF p_payment_method_id IS NULL THEN
    RAISE EXCEPTION 'A verified restaurant payment destination is required'
      USING ERRCODE = '22023';
  END IF;

  v_order_id := public.submit_order(
    p_restaurant_id,
    p_branch_id,
    p_delivery_zone_id,
    p_customer_name,
    p_customer_phone,
    p_delivery_address,
    p_customer_note,
    p_items,
    p_request_key
  );

  SELECT o.payment_method_id INTO v_existing_method_id
  FROM public.orders o
  WHERE o.id = v_order_id
    AND o.customer_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The submitted order is not accessible to this customer'
      USING ERRCODE = '42501';
  END IF;

  IF v_existing_method_id IS NULL THEN
    UPDATE public.orders
    SET payment_method_id = p_payment_method_id
    WHERE id = v_order_id
      AND customer_id = auth.uid()
      AND status = 'pending'
      AND payment_method_id IS NULL;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Could not attach the selected payment destination'
        USING ERRCODE = '22023';
    END IF;
  ELSIF v_existing_method_id <> p_payment_method_id THEN
    RAISE EXCEPTION 'This checkout request key is already linked to a different payment destination'
      USING ERRCODE = '22023';
  END IF;

  RETURN v_order_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_order_with_payment_method(
  uuid, uuid, uuid, text, text, text, text, jsonb, uuid, uuid
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_order_with_payment_method(
  uuid, uuid, uuid, text, text, text, text, jsonb, uuid, uuid
) TO authenticated;

CREATE FUNCTION public.submit_dine_in_order_with_payment_method(
  p_restaurant_id uuid,
  p_branch_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_note text DEFAULT '',
  p_items jsonb DEFAULT '[]'::jsonb,
  p_request_key uuid DEFAULT NULL,
  p_payment_method_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_order_id uuid;
  v_existing_method_id uuid;
BEGIN
  IF p_payment_method_id IS NULL THEN
    RAISE EXCEPTION 'A verified restaurant payment destination is required'
      USING ERRCODE = '22023';
  END IF;

  v_order_id := public.submit_dine_in_order(
    p_restaurant_id,
    p_branch_id,
    p_customer_name,
    p_customer_phone,
    p_customer_note,
    p_items,
    p_request_key
  );

  SELECT o.payment_method_id INTO v_existing_method_id
  FROM public.orders o
  WHERE o.id = v_order_id
    AND o.customer_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The submitted order is not accessible to this customer'
      USING ERRCODE = '42501';
  END IF;

  IF v_existing_method_id IS NULL THEN
    UPDATE public.orders
    SET payment_method_id = p_payment_method_id
    WHERE id = v_order_id
      AND customer_id = auth.uid()
      AND status = 'pending'
      AND payment_method_id IS NULL;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Could not attach the selected payment destination'
        USING ERRCODE = '22023';
    END IF;
  ELSIF v_existing_method_id <> p_payment_method_id THEN
    RAISE EXCEPTION 'This checkout request key is already linked to a different payment destination'
      USING ERRCODE = '22023';
  END IF;

  RETURN v_order_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_dine_in_order_with_payment_method(
  uuid, uuid, text, text, text, jsonb, uuid, uuid
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_dine_in_order_with_payment_method(
  uuid, uuid, text, text, text, jsonb, uuid, uuid
) TO authenticated;

-- Customers provide a transfer reference and optional supporting receipt. The
-- expected amount/currency, tenant, customer, payment method and initial status
-- are always taken from the stored order by a database trigger.
CREATE TABLE public.payment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  restaurant_id uuid NOT NULL,
  customer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  payment_method_id uuid NOT NULL,
  transfer_reference text NOT NULL CHECK (length(btrim(transfer_reference)) BETWEEN 2 AND 120),
  payer_name text NOT NULL DEFAULT '' CHECK (length(payer_name) <= 160),
  transferred_at timestamptz,
  proof_path text CHECK (proof_path IS NULL OR length(proof_path) <= 500),
  expected_amount numeric(19,4) NOT NULL CHECK (expected_amount >= 0 AND expected_amount <> 'NaN'::numeric),
  currency_code text NOT NULL REFERENCES public.currencies(code),
  status public.payment_submission_status NOT NULL DEFAULT 'submitted',
  review_note text NOT NULL DEFAULT '' CHECK (length(review_note) <= 500),
  verified_reference text,
  verified_amount numeric(19,4),
  verified_currency_code text,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (order_id, restaurant_id)
    REFERENCES public.orders(id, restaurant_id) ON DELETE CASCADE,
  FOREIGN KEY (restaurant_id, payment_method_id)
    REFERENCES public.restaurant_payment_methods(restaurant_id, id) ON DELETE RESTRICT,
  CHECK (
    (status = 'submitted'
      AND reviewed_by IS NULL AND reviewed_at IS NULL
      AND verified_reference IS NULL AND verified_amount IS NULL
      AND verified_currency_code IS NULL)
    OR
    (status = 'verified'
      AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL
      AND verified_reference IS NOT NULL
      AND verified_amount IS NOT NULL
      AND verified_currency_code IS NOT NULL
      AND length(btrim(coalesce(verified_reference, ''))) BETWEEN 2 AND 120
      AND verified_amount = expected_amount
      AND verified_currency_code = currency_code)
    OR
    (status = 'rejected'
      AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL
      AND length(btrim(review_note)) BETWEEN 3 AND 500
      AND verified_reference IS NULL AND verified_amount IS NULL
      AND verified_currency_code IS NULL)
  )
);

CREATE INDEX payment_submissions_order_recent
  ON public.payment_submissions(order_id, created_at DESC);

CREATE INDEX payment_submissions_restaurant_pending
  ON public.payment_submissions(restaurant_id, created_at DESC)
  WHERE status = 'submitted';

CREATE UNIQUE INDEX payment_submissions_transfer_reference_unique
  ON public.payment_submissions(payment_method_id, pg_catalog.lower(transfer_reference));

CREATE UNIQUE INDEX payment_submissions_verified_reference_unique
  ON public.payment_submissions(payment_method_id, pg_catalog.lower(verified_reference))
  WHERE status = 'verified';

CREATE UNIQUE INDEX payment_submissions_one_open_or_verified_per_order
  ON public.payment_submissions(order_id)
  WHERE status IN ('submitted', 'verified');

ALTER TABLE public.payment_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_submissions FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, order_id, restaurant_id, customer_id, payment_method_id, transfer_reference,
  payer_name, transferred_at, proof_path, expected_amount, currency_code, status,
  review_note, verified_reference, verified_amount, verified_currency_code,
  reviewed_at, created_at, updated_at
) ON public.payment_submissions TO authenticated;
GRANT INSERT (order_id, transfer_reference, payer_name, transferred_at, proof_path)
  ON public.payment_submissions TO authenticated;
GRANT UPDATE (status, review_note, verified_reference, verified_amount, verified_currency_code)
  ON public.payment_submissions TO authenticated;
GRANT ALL ON public.payment_submissions TO service_role;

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

CREATE POLICY payment_submissions_customer_insert
ON public.payment_submissions
FOR INSERT TO authenticated
WITH CHECK (
  customer_id = (SELECT auth.uid())
  AND status = 'submitted'
);

CREATE POLICY payment_submissions_restaurant_manager_update
ON public.payment_submissions
FOR UPDATE TO authenticated
USING (
  status = 'submitted'
  AND dawqly_private.has_restaurant_role(
    restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  )
)
WITH CHECK (
  status IN ('verified', 'rejected')
  AND dawqly_private.has_restaurant_role(
    restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  )
);

CREATE FUNCTION dawqly_private.prepare_payment_submission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_method record;
  v_attempt_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'A signed-in customer session is required'
      USING ERRCODE = '42501';
  END IF;

  -- Serialize payment attempts for this order without requiring the customer
  -- to hold UPDATE privileges on the order row. This protects the attempt cap
  -- from concurrent submissions while preserving the narrow orders UPDATE policy.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('dawqly-payment-submission:' || NEW.order_id::text, 0)
  );

  SELECT * INTO v_order
  FROM public.orders o
  WHERE o.id = NEW.order_id
    AND o.customer_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found for this customer'
      USING ERRCODE = '42501';
  END IF;

  IF v_order.status <> 'pending' OR v_order.payment_method_id IS NULL THEN
    RAISE EXCEPTION 'Only a pending order with a selected transfer destination can receive payment evidence'
      USING ERRCODE = '22023';
  END IF;

  SELECT
    m.id, m.restaurant_id, m.branch_id, m.method_type, m.provider_name, m.display_label,
    m.account_holder_name, m.account_identifier, m.currency_code, m.instructions_ar,
    m.instructions_en, m.is_active, m.is_verified, m.created_at, m.updated_at
  INTO v_method
  FROM public.restaurant_payment_methods m
  WHERE m.id = v_order.payment_method_id
    AND m.restaurant_id = v_order.restaurant_id
    AND m.is_active
    AND m.is_verified
    AND m.currency_code = v_order.currency_code;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The selected payment destination is no longer active or verified'
      USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO v_attempt_count
  FROM public.payment_submissions ps
  WHERE ps.order_id = v_order.id;

  IF v_attempt_count >= 5 THEN
    RAISE EXCEPTION 'Payment submission attempt limit reached; contact restaurant support'
      USING ERRCODE = 'P0001';
  END IF;

  NEW.restaurant_id := v_order.restaurant_id;
  NEW.customer_id := v_order.customer_id;
  NEW.payment_method_id := v_order.payment_method_id;
  NEW.expected_amount := v_order.total;
  NEW.currency_code := v_order.currency_code;
  NEW.status := 'submitted';
  NEW.review_note := '';
  NEW.verified_reference := NULL;
  NEW.verified_amount := NULL;
  NEW.verified_currency_code := NULL;
  NEW.reviewed_by := NULL;
  NEW.reviewed_at := NULL;
  NEW.transfer_reference := pg_catalog.btrim(NEW.transfer_reference);
  NEW.payer_name := pg_catalog.btrim(coalesce(NEW.payer_name, ''));
  NEW.updated_at := pg_catalog.now();

  IF length(NEW.transfer_reference) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'A valid bank or wallet transfer reference is required'
      USING ERRCODE = '22023';
  END IF;

  IF NEW.proof_path IS NOT NULL THEN
    IF NEW.proof_path !~ (
      '^' || v_order.restaurant_id::text || '/'
      || v_order.id::text || '/'
      || v_order.customer_id::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|jpeg|png|webp|pdf)$'
    ) OR NOT EXISTS (
      SELECT 1
      FROM storage.objects so
      WHERE so.bucket_id = 'dawqly-payment-evidence'
        AND so.name = NEW.proof_path
    ) THEN
      RAISE EXCEPTION 'The uploaded payment receipt is missing or does not belong to this order'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION dawqly_private.prepare_payment_submission()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER payment_submissions_prepare
BEFORE INSERT ON public.payment_submissions
FOR EACH ROW
EXECUTE FUNCTION dawqly_private.prepare_payment_submission();

CREATE FUNCTION dawqly_private.review_payment_submission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF OLD.status <> 'submitted'
     OR NEW.status NOT IN ('verified', 'rejected')
     OR NEW.id IS DISTINCT FROM OLD.id
     OR NEW.order_id IS DISTINCT FROM OLD.order_id
     OR NEW.restaurant_id IS DISTINCT FROM OLD.restaurant_id
     OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
     OR NEW.payment_method_id IS DISTINCT FROM OLD.payment_method_id
     OR NEW.transfer_reference IS DISTINCT FROM OLD.transfer_reference
     OR NEW.payer_name IS DISTINCT FROM OLD.payer_name
     OR NEW.transferred_at IS DISTINCT FROM OLD.transferred_at
     OR NEW.proof_path IS DISTINCT FROM OLD.proof_path
     OR NEW.expected_amount IS DISTINCT FROM OLD.expected_amount
     OR NEW.currency_code IS DISTINCT FROM OLD.currency_code
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'A submitted transfer record is immutable except for one manager review'
      USING ERRCODE = '22023';
  END IF;

  IF NOT dawqly_private.has_restaurant_role(
    OLD.restaurant_id,
    ARRAY['owner', 'manager']::public.restaurant_role[]
  ) THEN
    RAISE EXCEPTION 'Restaurant owner or manager access required to review transfer evidence'
      USING ERRCODE = '42501';
  END IF;

  NEW.reviewed_by := auth.uid();
  NEW.reviewed_at := pg_catalog.now();
  NEW.updated_at := pg_catalog.now();

  IF NEW.status = 'verified' THEN
    IF length(pg_catalog.btrim(coalesce(NEW.verified_reference, ''))) NOT BETWEEN 2 AND 120
       OR NEW.verified_amount IS DISTINCT FROM OLD.expected_amount
       OR NEW.verified_currency_code IS DISTINCT FROM OLD.currency_code THEN
      RAISE EXCEPTION 'Verification requires an exact amount, currency and bank-record reference'
        USING ERRCODE = '22023';
    END IF;
    NEW.verified_reference := pg_catalog.btrim(NEW.verified_reference);
  ELSE
    IF length(pg_catalog.btrim(NEW.review_note)) NOT BETWEEN 3 AND 500 THEN
      RAISE EXCEPTION 'A clear reason is required when rejecting transfer evidence'
        USING ERRCODE = '22023';
    END IF;
    NEW.verified_reference := NULL;
    NEW.verified_amount := NULL;
    NEW.verified_currency_code := NULL;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION dawqly_private.review_payment_submission()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER payment_submissions_review
BEFORE UPDATE ON public.payment_submissions
FOR EACH ROW
EXECUTE FUNCTION dawqly_private.review_payment_submission();

-- A transfer-backed order cannot be accepted until the restaurant records a
-- verified payment. Cancellation remains available while payment is unresolved.
CREATE FUNCTION dawqly_private.require_verified_transfer_before_acceptance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status
     AND OLD.payment_method_id IS NOT NULL
     AND OLD.status = 'pending'
     AND NEW.status <> 'cancelled'
     AND NOT EXISTS (
       SELECT 1
       FROM public.payment_submissions ps
       WHERE ps.order_id = OLD.id
         AND ps.status = 'verified'
     ) THEN
    RAISE EXCEPTION 'Transfer payment must be verified before the restaurant accepts this order'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION dawqly_private.require_verified_transfer_before_acceptance()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER orders_require_verified_transfer
BEFORE UPDATE OF status ON public.orders
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION dawqly_private.require_verified_transfer_before_acceptance();

-- Private evidence bucket: no public URLs or anonymous reads. The customer and
-- restaurant owner/manager can read only evidence attached to their own orders.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dawqly-payment-evidence',
  'dawqly-payment-evidence',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']::text[]
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY dawqly_payment_evidence_insert
ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'dawqly-payment-evidence'
  AND CASE
    WHEN name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|jpeg|png|webp|pdf)$'
      AND split_part(name, '/', 3) = auth.uid()::text
    THEN EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.id = split_part(name, '/', 2)::uuid
        AND o.restaurant_id = split_part(name, '/', 1)::uuid
        AND o.customer_id = auth.uid()
        AND o.status = 'pending'
        AND o.payment_method_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM public.payment_submissions ps
          WHERE ps.order_id = o.id
            AND ps.status IN ('submitted', 'verified')
        )
    )
    ELSE false
  END
);

CREATE POLICY dawqly_payment_evidence_customer_or_manager_read
ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'dawqly-payment-evidence'
  AND CASE
    WHEN name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|jpeg|png|webp|pdf)$'
    THEN (
      (
        split_part(name, '/', 3) = auth.uid()::text
        AND EXISTS (
          SELECT 1 FROM public.orders o
          WHERE o.id = split_part(name, '/', 2)::uuid
            AND o.restaurant_id = split_part(name, '/', 1)::uuid
            AND o.customer_id = auth.uid()
            AND o.payment_method_id IS NOT NULL
        )
      )
      OR dawqly_private.has_restaurant_role(
        split_part(name, '/', 1)::uuid,
        ARRAY['owner', 'manager']::public.restaurant_role[]
      )
    )
    ELSE false
  END
);

GRANT SELECT, INSERT ON storage.objects TO authenticated;

COMMIT;
