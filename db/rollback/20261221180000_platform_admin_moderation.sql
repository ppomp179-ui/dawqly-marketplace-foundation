-- Remove platform-admin moderation RPCs.
BEGIN;
REVOKE ALL ON FUNCTION public.admin_list_restaurants(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_set_restaurant_publication(uuid, boolean) FROM PUBLIC, anon, authenticated;
DROP FUNCTION IF EXISTS public.admin_list_restaurants(text, text, integer, integer);
DROP FUNCTION IF EXISTS public.admin_set_restaurant_publication(uuid, boolean);
COMMIT;
