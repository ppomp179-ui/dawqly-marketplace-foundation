-- Regression test for the RLS init-plan optimization on platform_role_audit.
-- Run only on a disposable/local/Staging database. No persistent rows are written.
BEGIN;

DO $policy_check$
DECLARE
  v_expression text;
BEGIN
  SELECT pg_get_expr(polqual, polrelid)
  INTO v_expression
  FROM pg_policy
  WHERE polrelid = 'public.platform_role_audit'::regclass
    AND polname = 'platform_role_audit_admin_read';

  IF v_expression IS NULL THEN
    RAISE EXCEPTION 'Expected platform_role_audit_admin_read policy to exist';
  END IF;

  IF v_expression !~* 'SELECT[[:space:]]+auth\.jwt\(\)' THEN
    RAISE EXCEPTION
      'auth.jwt() must be wrapped in a scalar SELECT for an RLS init plan; expression: %',
      v_expression;
  END IF;

  IF v_expression ~* 'auth\.jwt\(\)[[:space:]]*->>' THEN
    RAISE EXCEPTION
      'Direct row-by-row auth.jwt() call remains in the policy expression: %',
      v_expression;
  END IF;

  IF v_expression !~* 'SELECT[[:space:]]+dawqly_private\.is_platform_admin\(\)' THEN
    RAISE EXCEPTION
      'Platform-admin authorization predicate must remain protected by its scalar SELECT';
  END IF;
END
$policy_check$;

ROLLBACK;
SELECT 'platform role audit RLS init-plan optimization regression tests passed' AS result;
