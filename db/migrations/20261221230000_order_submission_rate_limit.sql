-- Per-account order submission rate limit shared by delivery and dine-in checkout.
-- Adds a rolling cap of 5 orders per 10 minutes and 20 orders per 24 hours per
-- authenticated Auth account (including anonymous Auth guests).
--
-- The limit is enforced by a BEFORE INSERT trigger on public.orders so both
-- submit_order and submit_dine_in_order (and any future order insert path) share
-- one counter. The trigger only applies when the inserted row belongs to the
-- Auth subject of the current request; trusted backend writes without an Auth
-- subject are not part of the client quota. Failed validation creates no row and
-- consumes no quota. Idempotent retries return the existing order inside the
-- RPCs before any insert, so they are never blocked by the quota.
--
-- The trigger function is SECURITY INVOKER in dawqly_private with an empty
-- search_path and no client EXECUTE grant. It adds no SECURITY DEFINER routine.
-- No table, column, policy or existing order data changes. Forward-only: no
-- rollback file, consistent with migrations 20261221180000 and later.

BEGIN;

CREATE OR REPLACE FUNCTION dawqly_private.enforce_order_submission_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_customer uuid := auth.uid();
  v_last_10m integer;
  v_last_24h integer;
BEGIN
  -- Trusted backend writes without an Auth subject, or rows inserted for a
  -- different customer, are not part of this client submission quota.
  IF v_customer IS NULL OR NEW.customer_id IS DISTINCT FROM v_customer THEN
    RETURN NEW;
  END IF;

  -- Serialize client submissions per account so concurrent inserts observe
  -- previously committed orders before evaluating the rolling windows.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_customer::text || ':order-submit', 0));

  SELECT count(*) FILTER (WHERE created_at >= now() - interval '10 minutes'),
         count(*)
    INTO v_last_10m, v_last_24h
    FROM public.orders
    WHERE customer_id = v_customer
      AND created_at >= now() - interval '24 hours';

  IF v_last_10m >= 5 THEN
    RAISE EXCEPTION 'Order rate limit reached (maximum 5 orders per 10 minutes)'
      USING ERRCODE = 'P0001';
  END IF;
  IF v_last_24h >= 20 THEN
    RAISE EXCEPTION 'Order rate limit reached (maximum 20 orders per 24 hours)'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION dawqly_private.enforce_order_submission_rate_limit()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_submission_rate_limit ON public.orders;
CREATE TRIGGER orders_submission_rate_limit
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION dawqly_private.enforce_order_submission_rate_limit();

COMMIT;
