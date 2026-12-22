-- Storage image isolation tests. Disposable/local Supabase only.
-- Every synthetic row and object metadata row is rolled back.
BEGIN;

DO $bucket$
DECLARE
  v_public boolean;
  v_limit bigint;
  v_mimes text[];
BEGIN
  SELECT public, file_size_limit, allowed_mime_types
    INTO v_public, v_limit, v_mimes
  FROM storage.buckets
  WHERE id = 'dawqly-public-catalog';

  IF v_public IS DISTINCT FROM true OR v_limit <> 5242880
     OR cardinality(v_mimes) <> 4
     OR NOT (v_mimes @> ARRAY['image/jpeg','image/png','image/webp','image/avif']::text[]) THEN
    RAISE EXCEPTION 'DAWQLY catalog Storage bucket configuration is unsafe or incomplete';
  END IF;

  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'storage.objects'::regclass) THEN
    RAISE EXCEPTION 'Storage object RLS must remain enabled';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'dawqly_catalog_images_insert' AND cmd = 'INSERT'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'dawqly_catalog_images_delete' AND cmd = 'DELETE'
  ) THEN
    RAISE EXCEPTION 'Tenant-scoped Storage INSERT/DELETE policies are missing';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname LIKE 'dawqly_catalog_images_%' AND cmd = 'SELECT'
  ) THEN
    RAISE EXCEPTION 'Public catalog bucket must not expose Storage object listing through RLS';
  END IF;

  IF to_regprocedure('storage.protect_delete()') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
       FROM pg_trigger AS trigger_row
       WHERE trigger_row.tgrelid = 'storage.objects'::regclass
         AND trigger_row.tgfoid = 'storage.protect_delete()'::regprocedure
         AND trigger_row.tgenabled <> 'D'
     ) THEN
    RAISE EXCEPTION 'Supabase Storage delete-protection trigger must be enabled before this isolated policy test';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_trigger AS trigger_row
    JOIN pg_proc AS trigger_function ON trigger_function.oid = trigger_row.tgfoid
    JOIN pg_namespace AS trigger_schema ON trigger_schema.oid = trigger_function.pronamespace
    WHERE trigger_row.tgrelid = 'storage.objects'::regclass
      AND trigger_schema.nspname = 'storage'
      AND trigger_function.proname = 'protect_delete'
      AND trigger_row.tgenabled = 'D'
  ) THEN
    RAISE EXCEPTION 'Supabase Storage delete-protection trigger must be enabled before this isolated policy test';
  END IF;
END
$bucket$;

INSERT INTO auth.users(id, email) VALUES
 ('f3100000-0000-4000-8000-000000000001', 'image-owner@example.invalid'),
 ('f3100000-0000-4000-8000-000000000002', 'image-manager@example.invalid'),
 ('f3100000-0000-4000-8000-000000000003', 'image-editor@example.invalid'),
 ('f3100000-0000-4000-8000-000000000004', 'image-other-owner@example.invalid'),
 ('f3100000-0000-4000-8000-000000000005', 'image-outsider@example.invalid');

INSERT INTO public.restaurants(id, slug, name_ar, name_en, currency_code, is_published) VALUES
 ('f3200000-0000-4000-8000-000000000001', 'image-tenant-one', 'مطعم الصور الأول', 'Image Tenant One', 'ILS', false),
 ('f3200000-0000-4000-8000-000000000002', 'image-tenant-two', 'مطعم الصور الثاني', 'Image Tenant Two', 'ILS', false);

INSERT INTO public.categories(id, restaurant_id, name_ar, name_en, is_published) VALUES
 ('f3300000-0000-4000-8000-000000000001', 'f3200000-0000-4000-8000-000000000001', 'صور', 'Images', false);

INSERT INTO public.menu_items(id, restaurant_id, category_id, name_ar, name_en, price, is_available, is_published) VALUES
 ('f3400000-0000-4000-8000-000000000001', 'f3200000-0000-4000-8000-000000000001', 'f3300000-0000-4000-8000-000000000001', 'صنف الصور', 'Image Dish', 10, true, false);

INSERT INTO public.restaurant_memberships(restaurant_id, user_id, role) VALUES
 ('f3200000-0000-4000-8000-000000000001', 'f3100000-0000-4000-8000-000000000001', 'owner'),
 ('f3200000-0000-4000-8000-000000000001', 'f3100000-0000-4000-8000-000000000002', 'manager'),
 ('f3200000-0000-4000-8000-000000000001', 'f3100000-0000-4000-8000-000000000003', 'editor'),
 ('f3200000-0000-4000-8000-000000000002', 'f3100000-0000-4000-8000-000000000004', 'owner');

-- The owner can upload a restaurant cover.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"f3100000-0000-4000-8000-000000000001","role":"authenticated"}', true);
INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES
 ('dawqly-public-catalog', 'f3200000-0000-4000-8000-000000000001/restaurants/f3300000-0000-4000-8000-000000000001.webp', 'f3100000-0000-4000-8000-000000000001');
RESET ROLE;

-- The manager may also upload a restaurant cover.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"f3100000-0000-4000-8000-000000000002","role":"authenticated"}', true);
INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES
 ('dawqly-public-catalog', 'f3200000-0000-4000-8000-000000000001/restaurants/f3300000-0000-4000-8000-000000000002.jpg', 'f3100000-0000-4000-8000-000000000002');
RESET ROLE;

-- An editor may upload menu images in the editor's own restaurant.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims', '{"sub":"f3100000-0000-4000-8000-000000000003","role":"authenticated"}', true);
INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES
 ('dawqly-public-catalog', 'f3200000-0000-4000-8000-000000000001/menu-items/f3300000-0000-4000-8000-000000000003.png', 'f3100000-0000-4000-8000-000000000003');
DO $editor_denials$
DECLARE
  v_denied boolean;
BEGIN
  v_denied := false;
  BEGIN
    INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES
     ('dawqly-public-catalog', 'f3200000-0000-4000-8000-000000000001/restaurants/f3300000-0000-4000-8000-000000000004.webp', 'f3100000-0000-4000-8000-000000000003');
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'Editor must not upload restaurant cover images'; END IF;

  v_denied := false;
  BEGIN
    INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES
     ('dawqly-public-catalog', 'f3200000-0000-4000-8000-000000000002/menu-items/f3300000-0000-4000-8000-000000000005.webp', 'f3100000-0000-4000-8000-000000000003');
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'Editor must not upload into another restaurant tenant'; END IF;

  v_denied := false;
  BEGIN
    INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES
     ('dawqly-public-catalog', 'f3200000-0000-4000-8000-000000000001/menu-items/not-a-uuid.svg', 'f3100000-0000-4000-8000-000000000003');
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'Unsupported extension or malformed object path must be denied'; END IF;
END
$editor_denials$;
RESET ROLE;

-- An owner from a different restaurant cannot write to the first tenant.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claims', '{"sub":"f3100000-0000-4000-8000-000000000004","role":"authenticated"}', true);
DO $cross_tenant$
DECLARE
  v_denied boolean := false;
BEGIN
  BEGIN
    INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES
     ('dawqly-public-catalog', 'f3200000-0000-4000-8000-000000000001/menu-items/f3300000-0000-4000-8000-000000000006.webp', 'f3100000-0000-4000-8000-000000000004');
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'Cross-tenant Storage upload must be denied'; END IF;
END
$cross_tenant$;
RESET ROLE;

-- A user without restaurant membership cannot upload.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000005', true);
SELECT set_config('request.jwt.claims', '{"sub":"f3100000-0000-4000-8000-000000000005","role":"authenticated"}', true);
DO $outsider$
DECLARE
  v_denied boolean := false;
BEGIN
  BEGIN
    INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES
     ('dawqly-public-catalog', 'f3200000-0000-4000-8000-000000000001/menu-items/f3300000-0000-4000-8000-000000000007.webp', 'f3100000-0000-4000-8000-000000000005');
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'Non-member Storage upload must be denied'; END IF;
END
$outsider$;
RESET ROLE;

-- Supabase Storage intentionally blocks direct SQL deletion from storage.objects.
-- Disable only that protection trigger inside this disposable, rollback-only transaction
-- so this test can isolate the table's RLS DELETE policy. The production Storage API
-- continues to use the trigger normally; this test restores it immediately afterwards.
DO $disable_storage_delete_guard$
DECLARE
  v_trigger_name text;
BEGIN
  FOR v_trigger_name IN
    SELECT trigger_row.tgname
    FROM pg_trigger AS trigger_row
    JOIN pg_proc AS trigger_function ON trigger_function.oid = trigger_row.tgfoid
    JOIN pg_namespace AS trigger_schema ON trigger_schema.oid = trigger_function.pronamespace
    WHERE trigger_row.tgrelid = 'storage.objects'::regclass
      AND trigger_schema.nspname = 'storage'
      AND trigger_function.proname = 'protect_delete'
      AND trigger_row.tgenabled <> 'D'
  LOOP
    EXECUTE format('ALTER TABLE storage.objects DISABLE TRIGGER %I', v_trigger_name);
  END LOOP;
END
$disable_storage_delete_guard$;

-- The editor can delete menu images in the editor's own restaurant, but not covers.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims', '{"sub":"f3100000-0000-4000-8000-000000000003","role":"authenticated"}', true);
DELETE FROM storage.objects
WHERE bucket_id = 'dawqly-public-catalog'
  AND name = 'f3200000-0000-4000-8000-000000000001/menu-items/f3300000-0000-4000-8000-000000000003.png';
DO $delete_denials$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM storage.objects
  WHERE bucket_id = 'dawqly-public-catalog'
    AND name = 'f3200000-0000-4000-8000-000000000001/restaurants/f3300000-0000-4000-8000-000000000001.webp';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 0 THEN RAISE EXCEPTION 'Editor must not delete restaurant cover images'; END IF;

  DELETE FROM storage.objects
  WHERE bucket_id = 'dawqly-public-catalog'
    AND name = 'f3200000-0000-4000-8000-000000000002/menu-items/f3300000-0000-4000-8000-000000000006.webp';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 0 THEN RAISE EXCEPTION 'Editor must not delete another tenant image'; END IF;
END
$delete_denials$;
RESET ROLE;

DO $enable_storage_delete_guard$
DECLARE
  v_trigger_name text;
BEGIN
  FOR v_trigger_name IN
    SELECT trigger_row.tgname
    FROM pg_trigger AS trigger_row
    JOIN pg_proc AS trigger_function ON trigger_function.oid = trigger_row.tgfoid
    JOIN pg_namespace AS trigger_schema ON trigger_schema.oid = trigger_function.pronamespace
    WHERE trigger_row.tgrelid = 'storage.objects'::regclass
      AND trigger_schema.nspname = 'storage'
      AND trigger_function.proname = 'protect_delete'
      AND trigger_row.tgenabled = 'D'
  LOOP
    EXECUTE format('ALTER TABLE storage.objects ENABLE TRIGGER %I', v_trigger_name);
  END LOOP;
END
$enable_storage_delete_guard$;

-- Public images can be fetched by their public Storage URL, but the Storage
-- object listing remains closed to client roles through the table API.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"f3100000-0000-4000-8000-000000000001","role":"authenticated"}', true);
DO $listing$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM storage.objects WHERE bucket_id = 'dawqly-public-catalog';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Clients must not be able to list catalog Storage objects';
  END IF;
END
$listing$;
RESET ROLE;

-- Database paths cannot point at another tenant or an unsupported location.
DO $path_constraints$
BEGIN
  BEGIN
    UPDATE public.restaurants
    SET cover_image_path = 'f3200000-0000-4000-8000-000000000002/restaurants/f3300000-0000-4000-8000-000000000008.webp'
    WHERE id = 'f3200000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Cross-tenant restaurant cover path should violate a constraint';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  UPDATE public.menu_items
  SET image_path = 'f3200000-0000-4000-8000-000000000001/menu-items/f3300000-0000-4000-8000-000000000009.webp'
  WHERE id = 'f3400000-0000-4000-8000-000000000001';

  BEGIN
    UPDATE public.menu_items
    SET image_path = 'f3200000-0000-4000-8000-000000000002/menu-items/f3300000-0000-4000-8000-000000000009.webp'
    WHERE id = 'f3400000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Cross-tenant menu item image path should violate a constraint';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END
$path_constraints$;

ROLLBACK;
