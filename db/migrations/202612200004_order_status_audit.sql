-- Persist who advanced each restaurant order and the exact state transition.
-- Only the trusted transition path updates order status; the trigger writes an
-- append-only audit event in the same transaction as the status change.
BEGIN;

ALTER TABLE public.audit_events
  ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.audit_events
  ADD CONSTRAINT audit_events_details_object
  CHECK (pg_catalog.jsonb_typeof(details) = 'object');

CREATE FUNCTION dawqly_private.audit_order_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  INSERT INTO public.audit_events (
    restaurant_id,
    actor_user_id,
    entity_type,
    entity_id,
    action,
    details
  )
  VALUES (
    NEW.restaurant_id,
    v_actor,
    'order_status',
    NEW.id::text,
    'UPDATE',
    pg_catalog.jsonb_build_object(
      'previous_status', OLD.status::text,
      'new_status', NEW.status::text,
      'actor_role', COALESCE(
        NULLIF(pg_catalog.current_setting('request.jwt.claim.role', true), ''),
        'database'
      )
    )
  );

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION dawqly_private.audit_order_status_change()
  FROM PUBLIC, anon, authenticated;

CREATE INDEX audit_events_entity_lookup
  ON public.audit_events(restaurant_id, entity_type, entity_id, occurred_at DESC, id DESC);

CREATE TRIGGER orders_status_audit
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION dawqly_private.audit_order_status_change();

COMMIT;
