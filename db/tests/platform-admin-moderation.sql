-- Platform-admin restaurant listing and publication moderation.
-- Run only on disposable/local/Staging databases. Synthetic data is rolled back.
BEGIN;

INSERT INTO auth.users(id, email, is_anonymous) VALUES
  ('f1100000-0000-4000-8000-000000000001', 'platform-admin@example.invalid', false),
  ('f1100000-0000-4000-8000-000000000002', 'ordinary-user@example.invalid', false);

INSERT INTO public.user_roles(user_id, role) VALUES
  ('f1100000-0000-4000-8000-000000000001', 'admin');

INSERT INTO public.restaurants(id, slug, name_ar, name_en, currency_code, is_published) VALUES
  ('f1200000-0000-4000-8000-000000000001', 'admin-published-test', 'مطعم منشور', 'Published Test', 'ILS', true),
  ('f1200000-0000-4000-8000-000000000002', 'admin-draft-test', 'مطعم مسودة', 'Draft Test', 'ILS', false);

SET LOCAL ROLE authenticated;
SELECT set_config(
  'request.jwt.claim.sub',
  'f1100000-0000-4000-8000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f1100000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',
  true
);

DO $admin$
DECLARE
  v_count integer;
  v_found boolean;
  v_result boolean;
  v_rejected boolean := false;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.admin_list_restaurants('all', null, 50, 0)
  WHERE id IN (
    'f1200000-0000-4000-8000-000000000001',
    'f1200000-0000-4000-8000-000000000002'
  );
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Platform admin must list both published and unpublished restaurants';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.admin_list_restaurants('unpublished', 'Draft', 20, 0)
    WHERE id = 'f1200000-0000-4000-8000-000000000002'
  ) INTO v_found;
  IF NOT v_found THEN
    RAISE EXCEPTION 'Admin publication filter/search must find the draft restaurant';
  END IF;

  v_result := public.admin_set_restaurant_publication(
    'f1200000-0000-4000-8000-000000000002',
    true
  );
  IF NOT v_result OR NOT EXISTS (
    SELECT 1 FROM public.restaurants
    WHERE id = 'f1200000-0000-4000-8000-000000000002' AND is_published
  ) THEN
    RAISE EXCEPTION 'Admin must be able to publish an approved restaurant';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.audit_events
    WHERE restaurant_id = 'f1200000-0000-4000-8000-000000000002'
      AND actor_user_id = auth.uid()
      AND entity_type = 'restaurants'
      AND entity_id = 'f1200000-0000-4000-8000-000000000002'
      AND action = 'UPDATE'
  ) THEN
    RAISE EXCEPTION 'Publication changes must generate an actor-bound audit event';
  END IF;

  BEGIN
    PERFORM * FROM public.admin_list_restaurants('invalid', null, 10, 0);
  EXCEPTION WHEN SQLSTATE '22023' THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Invalid admin publication filter must be rejected';
  END IF;
END
$admin$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config(
  'request.jwt.claim.sub',
  'f1100000-0000-4000-8000-000000000002',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f1100000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',
  true
);

DO $ordinary$
DECLARE
  v_rejected boolean := false;
BEGIN
  BEGIN
    PERFORM * FROM public.admin_list_restaurants('all', null, 10, 0);
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Non-admin users must not list all restaurants';
  END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.admin_set_restaurant_publication(
      'f1200000-0000-4000-8000-000000000001',
      false
    );
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Non-admin users must not publish or unpublish restaurants';
  END IF;
END
$ordinary$;

RESET ROLE;

DO $acl$
BEGIN
  IF has_function_privilege('anon', 'public.admin_list_restaurants(text,text,integer,integer)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.admin_set_restaurant_publication(uuid,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous users must not execute platform-admin RPCs';
  END IF;
  IF has_function_privilege('authenticated', 'public.admin_list_restaurants(text,text,integer,integer)', 'EXECUTE') IS NOT TRUE
     OR has_function_privilege('authenticated', 'public.admin_set_restaurant_publication(uuid,boolean)', 'EXECUTE') IS NOT TRUE THEN
    RAISE EXCEPTION 'Authenticated role must have RPC entrypoint grants, with admin-only checks inside';
  END IF;
END
$acl$;

ROLLBACK;
SELECT 'platform admin listing, moderation, audit, non-admin denial and ACL tests passed' AS result;
