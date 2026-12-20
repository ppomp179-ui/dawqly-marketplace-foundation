-- Remove only the status-audit trigger and private trigger function.
-- Keep audit_events.details and its historical values when rolling back this
-- feature independently; the base-schema rollback removes audit_events itself.
BEGIN;

DROP TRIGGER IF EXISTS orders_status_audit ON public.orders;
DROP FUNCTION IF EXISTS dawqly_private.audit_order_status_change();

COMMIT;
