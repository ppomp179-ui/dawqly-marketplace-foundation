-- Optimize the platform-role audit read policy for PostgreSQL's RLS init plan.
-- auth.jwt() is stable for the request; a scalar SELECT lets PostgreSQL evaluate
-- it once per statement instead of re-evaluating it for every candidate row.
BEGIN;

ALTER POLICY platform_role_audit_admin_read
  ON public.platform_role_audit
  USING (
    (SELECT dawqly_private.is_platform_admin())
    AND NOT coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
  );

COMMIT;
