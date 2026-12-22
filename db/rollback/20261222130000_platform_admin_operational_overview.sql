-- Roll back the platform-admin operational overview RPC. Read-only function,
-- so rollback removes only the function and its grants.
BEGIN;

DROP FUNCTION IF EXISTS public.admin_operational_overview();

COMMIT;
