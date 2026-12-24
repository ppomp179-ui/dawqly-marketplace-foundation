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

ALTER TABLE public.branches
  ADD CONSTRAINT branches_published_service_area_required
  CHECK (NOT is_published OR service_area IS NOT NULL) NOT VALID;

CREATE INDEX branches_service_area_publication_idx
  ON public.branches (service_area, restaurant_id)
  WHERE is_published AND service_area IS NOT NULL;

COMMENT ON COLUMN public.branches.service_area IS
  'Canonical Gaza service area: gaza, north-gaza, or deir-al-balah. NULL legacy rows stay outside discovery; new or changed published branches must have a service area.';

COMMIT;
