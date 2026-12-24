-- Publication readiness must hold across RPC and direct table writes.
-- Run only on disposable/local/Staging databases. All synthetic rows are rolled back.
BEGIN;

INSERT INTO auth.users(id, email, is_anonymous) VALUES
  ('f2100000-0000-4000-8000-000000000001', 'publication-owner-a@example.invalid', false),
  ('f2100000-0000-4000-8000-000000000002', 'publication-owner-b@example.invalid', false);

INSERT INTO public.restaurants(id, slug, name_ar, name_en, currency_code, is_published) VALUES
  ('f2200000-0000-4000-8000-000000000001', 'publication-ready-a', 'مطعم جاهز أ', 'Ready A', 'ILS', true),
  ('f2200000-0000-4000-8000-000000000002', 'publication-ready-b', 'مطعم جاهز ب', 'Ready B', 'ILS', false),
  ('f2200000-0000-4000-8000-000000000003', 'publication-empty-c', 'مطعم فارغ ج', 'Empty C', 'ILS', false);

INSERT INTO public.restaurant_memberships(restaurant_id, user_id, role) VALUES
  ('f2200000-0000-4000-8000-000000000001', 'f2100000-0000-4000-8000-000000000001', 'owner'),
  ('f2200000-0000-4000-8000-000000000002', 'f2100000-0000-4000-8000-000000000002', 'owner'),
  ('f2200000-0000-4000-8000-000000000003', 'f2100000-0000-4000-8000-000000000002', 'owner');

INSERT INTO public.branches(id, restaurant_id, name_ar, name_en, service_area, is_published) VALUES
  ('f2300000-0000-4000-8000-000000000001', 'f2200000-0000-4000-8000-000000000001', 'فرع أ', 'Branch A', 'gaza', true),
  ('f2300000-0000-4000-8000-000000000002', 'f2200000-0000-4000-8000-000000000002', 'فرع ب', 'Branch B', 'north-gaza', true);

INSERT INTO public.categories(id, restaurant_id, name_ar, name_en, is_published) VALUES
  ('f2400000-0000-4000-8000-000000000001', 'f2200000-0000-4000-8000-000000000001', 'وجبات أ', 'Meals A', true),
  ('f2400000-0000-4000-8000-000000000002', 'f2200000-0000-4000-8000-000000000002', 'وجبات ب', 'Meals B', true);

INSERT INTO public.menu_items(
  id, restaurant_id, category_id, name_ar, name_en, price, is_available, is_published
) VALUES
  ('f2500000-0000-4000-8000-000000000001', 'f2200000-0000-4000-8000-000000000001',
   'f2400000-0000-4000-8000-000000000001', 'وجبة أ', 'Meal A', 20, true, true),
  ('f2500000-0000-4000-8000-000000000002', 'f2200000-0000-4000-8000-000000000002',
   'f2400000-0000-4000-8000-000000000002', 'وجبة ب', 'Meal B', 25, true, true);

-- Force deferred checks at each statement so expected failures can be caught.
SET CONSTRAINTS ALL IMMEDIATE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'f2100000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"f2100000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}', true);

DO $owner_a$
DECLARE
  v_rejected boolean;
BEGIN
  -- A restaurant may always be taken offline.
  UPDATE public.restaurants
  SET is_published = false
  WHERE id = 'f2200000-0000-4000-8000-000000000001';

  UPDATE public.restaurants
  SET is_published = true
  WHERE id = 'f2200000-0000-4000-8000-000000000001';

  v_rejected := false;
  BEGIN
    UPDATE public.branches
    SET is_published = false
    WHERE id = 'f2300000-0000-4000-8000-000000000001';
  EXCEPTION WHEN SQLSTATE '22023' THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'The last published branch cannot be disabled while the restaurant is public';
  END IF;

  v_rejected := false;
  BEGIN
    UPDATE public.categories
    SET is_published = false
    WHERE id = 'f2400000-0000-4000-8000-000000000001';
  EXCEPTION WHEN SQLSTATE '22023' THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'The last published category cannot be disabled while the restaurant is public';
  END IF;

  v_rejected := false;
  BEGIN
    UPDATE public.menu_items
    SET is_available = false
    WHERE id = 'f2500000-0000-4000-8000-000000000001';
  EXCEPTION WHEN SQLSTATE '22023' THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'The last published available item cannot be disabled while the restaurant is public';
  END IF;
END
$owner_a$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'f2100000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"f2100000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}', true);

DO $owner_b$
DECLARE
  v_rejected boolean := false;
BEGIN
  BEGIN
    UPDATE public.restaurants
    SET is_published = true
    WHERE id = 'f2200000-0000-4000-8000-000000000003';
  EXCEPTION WHEN SQLSTATE '22023' THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Direct owner publication of an incomplete restaurant must be rejected';
  END IF;

  UPDATE public.restaurants
  SET is_published = true
  WHERE id = 'f2200000-0000-4000-8000-000000000002';

  v_rejected := false;
  BEGIN
    UPDATE public.menu_items
    SET is_available = false
    WHERE id = 'f2500000-0000-4000-8000-000000000002';
  EXCEPTION WHEN SQLSTATE '22023' THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'The last available published item cannot be disabled while restaurant B is public';
  END IF;

  UPDATE public.restaurants
  SET is_published = false
  WHERE id = 'f2200000-0000-4000-8000-000000000002';

  UPDATE public.menu_items
  SET is_available = false
  WHERE id = 'f2500000-0000-4000-8000-000000000002';
END
$owner_b$;

RESET ROLE;
DO $security$
DECLARE
  v_trigger_count integer;
BEGIN
  SELECT count(*) INTO v_trigger_count
  FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND t.tgname LIKE 'restaurant_publication_readiness_%'
    AND NOT t.tgisinternal
    AND t.tgdeferrable
    AND t.tginitdeferred;
  IF v_trigger_count <> 4 THEN
    RAISE EXCEPTION 'Expected four deferred publication readiness triggers; found %', v_trigger_count;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'dawqly_private'
      AND p.proname IN (
        'assert_restaurant_publication_ready',
        'enforce_restaurant_publication_readiness'
      )
      AND (
        NOT p.prosecdef
        OR NOT coalesce(p.proconfig @> ARRAY['search_path=""']::text[], false)
      )
  ) THEN
    RAISE EXCEPTION 'Publication readiness functions must be SECURITY DEFINER with fixed empty search_path';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'dawqly_private'
      AND p.proname = 'assert_restaurant_publication_ready'
      AND position('pg_advisory_xact_lock' IN p.prosrc) > 0
      AND position('FOR UPDATE' IN p.prosrc) = 0
  ) THEN
    RAISE EXCEPTION 'Publication readiness must serialize through a transaction advisory lock, not a parent row lock';
  END IF;

  IF has_function_privilege(
       'anon',
       'dawqly_private.assert_restaurant_publication_ready(uuid)',
       'EXECUTE'
     )
     OR has_function_privilege(
       'authenticated',
       'dawqly_private.assert_restaurant_publication_ready(uuid)',
       'EXECUTE'
     )
     OR has_function_privilege(
       'anon',
       'dawqly_private.enforce_restaurant_publication_readiness()',
       'EXECUTE'
     )
     OR has_function_privilege(
       'authenticated',
       'dawqly_private.enforce_restaurant_publication_readiness()',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'Private publication readiness functions must not be directly executable by API roles';
  END IF;
END
$security$;

ROLLBACK;
SELECT 'restaurant publication readiness, advisory lock, function security and deferred trigger tests passed' AS result;
