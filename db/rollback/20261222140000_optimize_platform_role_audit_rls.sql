-- Restore the pre-optimization expression for the platform-role audit read policy.
BEGIN;

ALTER POLICY platform_role_audit_admin_read
  ON public.platform_role_audit
  USING (
    (SELECT dawqly_private.is_platform_admin())
    AND NOT coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
  );

DO $rollback_verify$
DECLARE
  v_expression text;
BEGIN
  SELECT pg_get_expr(polqual, polrelid)
  INTO v_expression
  FROM pg_policy
  WHERE polrelid = 'public.platform_role_audit'::regclass
    AND polname = 'platform_role_audit_admin_read';

  IF v_expression IS NULL
     OR position('auth.jwt() ->>' IN lower(v_expression)) = 0
     OR position('select auth.jwt()' IN lower(v_expression)) > 0 THEN
    RAISE EXCEPTION
      'Rollback did not restore the original row-level JWT expression: %',
      v_expression;
  END IF;

  IF position('select dawqly_private.is_platform_admin()' IN lower(v_expression)) = 0 THEN
    RAISE EXCEPTION
      'Rollback must preserve the scalar platform-admin authorization predicate';
  END IF;
END
$rollback_verify$;

COMMIT;
