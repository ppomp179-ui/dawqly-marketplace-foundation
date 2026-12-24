-- Store the canonical Gaza service area on each restaurant branch.
-- Existing branches remain NULL until a restaurant operator assigns their actual area.
BEGIN;

ALTER TABLE public.branches
  ADD COLUMN service_area text;

ALTER TABLE public.branches
  ADD CONSTRAINT branches_service_area_check
  CHECK (
    service_area IS NULL
    OR service_area IN ('gaza', 'north-gaza', 'deir-al-balah')
  );

CREATE INDEX branches_service_area_publication_idx
  ON public.branches (service_area, restaurant_id)
  WHERE is_published AND service_area IS NOT NULL;

COMMENT ON COLUMN public.branches.service_area IS
  'Canonical Gaza service area: gaza, north-gaza, or deir-al-balah. NULL means not yet classified and is excluded from area-filtered public discovery.';

COMMIT;
