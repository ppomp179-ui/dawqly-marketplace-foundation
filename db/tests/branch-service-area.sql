-- Validate canonical branch service areas and preserve the unclassified legacy state.
-- Run only on disposable local PostgreSQL/Supabase. All synthetic rows are rolled back.
BEGIN;

INSERT INTO public.restaurants(id, slug, name_ar, name_en, currency_code, is_published) VALUES
  ('f3200000-0000-4000-8000-000000000001', 'area-gaza-fixture', 'مطعم غزة', 'Gaza Fixture', 'ILS', false),
  ('f3200000-0000-4000-8000-000000000002', 'area-north-fixture', 'مطعم الشمال', 'North Fixture', 'ILS', false),
  ('f3200000-0000-4000-8000-000000000003', 'area-deir-fixture', 'مطعم دير البلح', 'Deir Fixture', 'ILS', false),
  ('f3200000-0000-4000-8000-000000000004', 'area-khan-yunis-fixture', 'مطعم خان يونس', 'Khan Yunis Fixture', 'ILS', false),
  ('f3200000-0000-4000-8000-000000000005', 'area-rafah-fixture', 'مطعم رفح', 'Rafah Fixture', 'ILS', false),
  ('f3200000-0000-4000-8000-000000000006', 'area-unclassified-fixture', 'مطعم غير مصنف', 'Unclassified Fixture', 'ILS', false);

INSERT INTO public.branches(
  id, restaurant_id, name_ar, name_en, service_area, is_published
) VALUES
  ('f3300000-0000-4000-8000-000000000001', 'f3200000-0000-4000-8000-000000000001', 'فرع غزة', 'Gaza Branch', 'gaza', true),
  ('f3300000-0000-4000-8000-000000000002', 'f3200000-0000-4000-8000-000000000002', 'فرع الشمال', 'North Branch', 'north-gaza', true),
  ('f3300000-0000-4000-8000-000000000003', 'f3200000-0000-4000-8000-000000000003', 'فرع دير البلح', 'Deir Branch', 'deir-al-balah', true),
  ('f3300000-0000-4000-8000-000000000004', 'f3200000-0000-4000-8000-000000000004', 'فرع خان يونس', 'Khan Yunis Branch', 'khan-yunis', true),
  ('f3300000-0000-4000-8000-000000000005', 'f3200000-0000-4000-8000-000000000005', 'فرع رفح', 'Rafah Branch', 'rafah', true),
  ('f3300000-0000-4000-8000-000000000006', 'f3200000-0000-4000-8000-000000000006', 'فرع قديم', 'Legacy Branch', NULL, false);

DO $service_area$
DECLARE
  v_rejected boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.branches(
      id, restaurant_id, name_ar, name_en, service_area, is_published
    ) VALUES (
      'f3300000-0000-4000-8000-000000000099',
      'f3200000-0000-4000-8000-000000000001',
      'فرع بقيمة خاطئة', 'Invalid Branch', 'unknown-area', false
    );
  EXCEPTION WHEN check_violation THEN
    v_rejected := true;
  END;

  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Unsupported service area values must be rejected';
  END IF;

  v_rejected := false;
  BEGIN
    UPDATE public.branches
    SET is_published = true
    WHERE id = 'f3300000-0000-4000-8000-000000000006';
  EXCEPTION WHEN check_violation THEN
    v_rejected := true;
  END;

  IF NOT v_rejected THEN
    RAISE EXCEPTION 'An unclassified branch must not be published or re-published';
  END IF;

  IF (
    SELECT count(*)
    FROM public.branches
    WHERE id IN (
      'f3300000-0000-4000-8000-000000000001',
      'f3300000-0000-4000-8000-000000000002',
      'f3300000-0000-4000-8000-000000000003',
      'f3300000-0000-4000-8000-000000000004',
      'f3300000-0000-4000-8000-000000000005'
    )
      AND service_area IN ('gaza', 'north-gaza', 'deir-al-balah', 'khan-yunis', 'rafah')
  ) <> 5 THEN
    RAISE EXCEPTION 'All five supported Gaza governorate service areas must be persisted';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.branches
    WHERE id = 'f3300000-0000-4000-8000-000000000006'
      AND service_area IS NULL
      AND NOT is_published
  ) THEN
    RAISE EXCEPTION 'Legacy unclassified branches must remain unpublished until verified';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'branches_service_area_publication_idx'
  ) THEN
    RAISE EXCEPTION 'Service-area discovery index is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.branches'::regclass
      AND conname = 'branches_published_service_area_required'
      AND NOT convalidated
  ) THEN
    RAISE EXCEPTION 'Published branch area guard must be installed and preserve unclassified legacy rows';
  END IF;
END
$service_area$;

ROLLBACK;
