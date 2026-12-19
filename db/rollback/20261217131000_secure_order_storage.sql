-- DESTRUCTIVE: disposable database only, and only after the secure order migration
-- was applied. Export data before any separately approved real rollback.
-- Removes the objects created by 20261217131000_secure_order_storage.sql.
BEGIN;
DROP FUNCTION IF EXISTS public.transition_order_status(uuid, public.order_status);
DROP FUNCTION IF EXISTS public.submit_order(uuid,uuid,uuid,text,text,text,text,jsonb,uuid);
DROP TABLE IF EXISTS public.order_items;
DROP TABLE IF EXISTS public.orders;
DROP TYPE IF EXISTS public.order_status;
COMMIT;
