-- Remove the universal restaurant publication-readiness guard.
BEGIN;

DROP TRIGGER IF EXISTS restaurant_publication_readiness_restaurants ON public.restaurants;
DROP TRIGGER IF EXISTS restaurant_publication_readiness_branches ON public.branches;
DROP TRIGGER IF EXISTS restaurant_publication_readiness_categories ON public.categories;
DROP TRIGGER IF EXISTS restaurant_publication_readiness_menu_items ON public.menu_items;

DROP FUNCTION IF EXISTS dawqly_private.enforce_restaurant_publication_readiness();
DROP FUNCTION IF EXISTS dawqly_private.assert_restaurant_publication_ready(uuid);

COMMIT;
