-- Roll back canonical branch service areas.
BEGIN;

DROP INDEX IF EXISTS public.branches_service_area_publication_idx;
ALTER TABLE public.branches
  DROP CONSTRAINT IF EXISTS branches_published_service_area_required;
ALTER TABLE public.branches
  DROP CONSTRAINT IF EXISTS branches_service_area_check;
ALTER TABLE public.branches
  DROP COLUMN IF EXISTS service_area;

COMMIT;
