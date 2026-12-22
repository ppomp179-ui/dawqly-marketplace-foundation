-- Platform-admin central user and platform-role management with audit trail.
-- Run only on disposable/local/Staging databases. Synthetic data is rolled back.
BEGIN;

INSERT INTO auth.users(id, email, is_anonymous) VALUES
  ('a2100000-0000-4000-8000-000000000001', 'role-admin-a@example.invalid', false),
  ('a2100000-0000-4000-8000-000000000002', 'role-admin-b@example.invalid', false),
  ('a2100000-0000-4000-8000-000000000003', 'role-customer@example.invalid', false),
  ('a2100000-0000-4000-8000-000000000004', NULL, true);

INSERT INTO public.user_roles(user_id, role) VALUES
  ('a2100000-0000-4000-8000-000000000001', 'admin'),
  ('a2100000-0000-4000-8000-000000000002', 'admin');

UPDATE public.profiles
SET display_name = 'Nadia Customer'
WHERE user_id = 'a2100000-0000-4000-8000-000000000003';

-- Admin A lists, grants, revokes and audits through the audited RPCs.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a2100000-0000-4000-8000-000000000001', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"a2100000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',
  true
);

DO $admin_a$
DECLARE
  v_count integer;
  v_row record;
  v_result boolean;
  v_rejected boolean;
  v_audit_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.admin_list_users(null, 50, 0)
  WHERE user_id IN (
    'a2100000-0000-4000-8000-000000000001',
    'a2100000-0000-4000-8000-000000000002',
    'a2100000-0000-4000-8000-000000000003',
    'a2100000-0000-4000-8000-000000000004'
  );
  IF v_count <> 4 THEN
    RAISE EXCEPTION 'Platform admin must list all four synthetic accounts; found %', v_count;
  END IF;

  SELECT * INTO v_row
  FROM public.admin_list_users('nadia', 50, 0);
  IF v_row.user_id <> 'a2100000-0000-4000-8000-000000000003'
     OR v_row.email <> 'role-customer@example.invalid'
     OR v_row.display_name <> 'Nadia Customer'
     OR v_row.is_anonymous
     OR v_row.is_platform_admin THEN
    RAISE EXCEPTION 'Display-name search must return the matching ordinary account only';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.admin_list_users('role-customer@example.invalid', 50, 0);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Email search must return exactly one matching account';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.admin_list_users('a2100000-0000-4000-8000-000000000004', 50, 0);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Exact user-id search must return the anonymous account';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.admin_list_users(null, 1, 1);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'User pagination must honour limit and offset';
  END IF;

  -- LIKE wildcards in a search string are treated as literal characters.
  SELECT count(*) INTO v_count FROM public.admin_list_users('%', 50, 0);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Wildcard characters must not match every account';
  END IF;

  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_users(null, 0, 0);
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Invalid user limit was accepted'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_users(repeat('x', 81), 50, 0);
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Overlong user search was accepted'; END IF;

  -- Grant is idempotent and audited once.
  v_result := public.admin_grant_platform_admin('a2100000-0000-4000-8000-000000000003');
  IF v_result IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'First admin grant must return true';
  END IF;
  v_result := public.admin_grant_platform_admin('a2100000-0000-4000-8000-000000000003');
  IF v_result IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Repeated admin grant must return false';
  END IF;

  SELECT is_platform_admin INTO v_result
  FROM public.admin_list_users('role-customer@example.invalid', 50, 0);
  IF v_result IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Granted user must appear as a platform administrator';
  END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin('a2100000-0000-4000-8000-000000000004');
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous account received platform-admin role'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin('a2100000-0000-4000-8000-000000000099');
  EXCEPTION WHEN SQLSTATE 'P0002' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Grant to a missing user was accepted'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin(NULL);
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Grant with a null user was accepted'; END IF;

  -- Revoke is idempotent and audited once per actual change.
  v_result := public.admin_revoke_platform_admin('a2100000-0000-4000-8000-000000000003');
  IF v_result IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'First admin revoke must return true';
  END IF;
  v_result := public.admin_revoke_platform_admin('a2100000-0000-4000-8000-000000000003');
  IF v_result IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Repeated admin revoke must return false';
  END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_revoke_platform_admin('a2100000-0000-4000-8000-000000000001');
  EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Administrator revoked its own role'; END IF;

  -- Admin B can be removed while admin A remains.
  v_result := public.admin_revoke_platform_admin('a2100000-0000-4000-8000-000000000002');
  IF v_result IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Revoking another administrator must succeed while one remains';
  END IF;
  SELECT is_platform_admin INTO v_result
  FROM public.admin_list_users('role-admin-b@example.invalid', 50, 0);
  IF v_result IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Revoked administrator still appears as platform admin';
  END IF;

  -- Re-granting restores the role and creates another audit row.
  v_result := public.admin_grant_platform_admin('a2100000-0000-4000-8000-000000000002');
  IF v_result IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Re-granting the admin role must return true';
  END IF;

  SELECT count(*) INTO v_audit_count FROM public.platform_role_audit;
  IF v_audit_count <> 4 THEN
    RAISE EXCEPTION 'Expected four audit rows for grant, revoke, revoke and re-grant; found %', v_audit_count;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.platform_role_audit
    WHERE actor_user_id <> 'a2100000-0000-4000-8000-000000000001'
       OR target_user_id NOT IN (
         'a2100000-0000-4000-8000-000000000003',
         'a2100000-0000-4000-8000-000000000002'
       )
  ) THEN
    RAISE EXCEPTION 'Audit rows must record the acting admin and the target account';
  END IF;

  -- Clients cannot write roles or audit history directly, even an admin.
  v_rejected := false;
  BEGIN
    INSERT INTO public.user_roles(user_id, role)
    VALUES ('a2100000-0000-4000-8000-000000000003', 'admin');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Admin inserted user_roles directly'; END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO public.platform_role_audit(actor_user_id, target_user_id, action)
    VALUES (
      'a2100000-0000-4000-8000-000000000001',
      'a2100000-0000-4000-8000-000000000003',
      'GRANT_ADMIN'
    );
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Admin inserted a platform role audit row directly'; END IF;

  v_rejected := false;
  BEGIN
    DELETE FROM public.platform_role_audit;
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Admin deleted platform role audit rows'; END IF;
END
$admin_a$;

-- An ordinary authenticated account cannot list users, change roles or read audit.
SELECT set_config('request.jwt.claim.sub', 'a2100000-0000-4000-8000-000000000003', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"a2100000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',
  true
);
DO $customer$
DECLARE
  v_rejected boolean;
  v_count integer;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_users(null, 50, 0);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Ordinary user listed platform accounts'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin('a2100000-0000-4000-8000-000000000003');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Ordinary user promoted itself to platform admin'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_revoke_platform_admin('a2100000-0000-4000-8000-000000000001');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Ordinary user revoked another admin'; END IF;

  SELECT count(*) INTO v_count FROM public.platform_role_audit;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'RLS must hide platform role audit rows from ordinary users';
  END IF;
END
$customer$;

-- Anonymous Auth identity is denied even if an operator mistakenly seeded the role.
SELECT set_config('request.jwt.claim.sub', 'a2100000-0000-4000-8000-000000000004', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"a2100000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":true}',
  true
);
DO $anonymous$
DECLARE
  v_rejected boolean;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_users(null, 50, 0);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous identity listed platform accounts'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin('a2100000-0000-4000-8000-000000000003');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous identity granted a platform role'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_revoke_platform_admin('a2100000-0000-4000-8000-000000000002');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Anonymous identity revoked a platform role'; END IF;
END
$anonymous$;

-- Missing auth subject is rejected.
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated"}', true);
DO $no_subject$
DECLARE
  v_rejected boolean;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_users(null, 50, 0);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Missing subject listed platform accounts'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin('a2100000-0000-4000-8000-000000000003');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Missing subject granted a platform role'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_revoke_platform_admin('a2100000-0000-4000-8000-000000000002');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Missing subject revoked a platform role'; END IF;
END
$no_subject$;
RESET ROLE;

-- A mis-seeded anonymous admin still cannot use the RPCs or read the audit.
INSERT INTO public.user_roles(user_id, role)
VALUES ('a2100000-0000-4000-8000-000000000004', 'admin');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a2100000-0000-4000-8000-000000000004', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"a2100000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":true}',
  true
);
DO $seeded_anonymous$
DECLARE
  v_rejected boolean;
  v_count integer;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_users(null, 50, 0);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Seeded anonymous admin listed platform accounts'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin('a2100000-0000-4000-8000-000000000003');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Seeded anonymous admin granted a role'; END IF;

  SELECT count(*) INTO v_count FROM public.platform_role_audit;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Audit policy must hide rows from anonymous identities';
  END IF;
END
$seeded_anonymous$;
RESET ROLE;

-- anon database role has no table or RPC access.
SET LOCAL ROLE anon;
DO $anon_role$
DECLARE
  v_rejected boolean;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM * FROM public.platform_role_audit;
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon read platform role audit'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM * FROM public.admin_list_users(null, 50, 0);
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon listed platform accounts'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_grant_platform_admin('a2100000-0000-4000-8000-000000000003');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon granted a platform role'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_revoke_platform_admin('a2100000-0000-4000-8000-000000000002');
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'anon revoked a platform role'; END IF;
END
$anon_role$;
RESET ROLE;

-- Actual role rows are unchanged: A and B remain admins, customer is not.
DO $final_state$
DECLARE
  v_admins text;
BEGIN
  SELECT string_agg(user_id::text, ',' ORDER BY user_id)
  INTO v_admins
  FROM public.user_roles
  WHERE role = 'admin'
    AND user_id IN (
      'a2100000-0000-4000-8000-000000000001',
      'a2100000-0000-4000-8000-000000000002',
      'a2100000-0000-4000-8000-000000000003',
      'a2100000-0000-4000-8000-000000000004'
    )
    AND user_id <> 'a2100000-0000-4000-8000-000000000004';
  IF v_admins IS DISTINCT FROM
     'a2100000-0000-4000-8000-000000000001,a2100000-0000-4000-8000-000000000002' THEN
    RAISE EXCEPTION 'Unexpected final platform-admin membership: %', v_admins;
  END IF;
END
$final_state$;

ROLLBACK;
SELECT 'platform admin user listing, role grant/revoke, audit and ACL tests passed' AS result;
