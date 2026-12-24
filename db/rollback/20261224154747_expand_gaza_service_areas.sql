-- Roll back Khan Yunis and Rafah service-area values only when no branch uses them.
BEGIN;

DO $rollback$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.branches
    WHERE service_area IN ('khan-yunis', 'rafah')
  ) THEN
    RAISE EXCEPTION 'Cannot roll back Gaza governorate coverage while Khan Yunis or Rafah branches exist';
  END IF;
END
$rollback$;

ALTER TABLE public.branches
  DROP CONSTRAINT branches_service_area_check;

ALTER TABLE public.branches
  ADD CONSTRAINT branches_service_area_check
  CHECK (
    service_area IS NULL
    OR service_area IN ('gaza', 'north-gaza', 'deir-al-balah')
  );

COMMENT ON COLUMN public.branches.service_area IS
  'Canonical Gaza service area: gaza, north-gaza, or deir-al-balah. NULL legacy rows stay outside discovery; new or changed published branches must have a service area.';

COMMIT;
