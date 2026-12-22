-- Restore the pre-optimization expression for the platform-role audit read policy.
BEGIN;

ALTER POLICY platform_role_audit_admin_read
  ON public.platform_role_audit
  USING (
    (SELECT dawqly_private.is_platform_admin())
    AND NOT coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
  );

COMMIT;
