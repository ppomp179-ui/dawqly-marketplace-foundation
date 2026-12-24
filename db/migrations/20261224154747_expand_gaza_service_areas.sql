-- Expand branch service areas to all five official Gaza Strip governorates.
-- Existing branches retain their verified area; NULL legacy branches remain unpublished until classified.
BEGIN;

ALTER TABLE public.branches
  DROP CONSTRAINT branches_service_area_check;

ALTER TABLE public.branches
  ADD CONSTRAINT branches_service_area_check
  CHECK (
    service_area IS NULL
    OR service_area IN ('gaza', 'north-gaza', 'deir-al-balah', 'khan-yunis', 'rafah')
  );

COMMENT ON COLUMN public.branches.service_area IS
  'Canonical Gaza Strip governorate: north-gaza, gaza, deir-al-balah, khan-yunis, or rafah. NULL legacy rows stay outside discovery; new or changed published branches must have a service area.';

COMMIT;
