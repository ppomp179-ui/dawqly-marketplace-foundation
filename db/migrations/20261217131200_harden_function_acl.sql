-- DAWQLY review-only hardening migration. Do not apply to production before review.
-- Re-asserts fixed search_path and least-privilege ACLs for the SECURITY DEFINER
-- RPCs that Supabase Security Advisor reports as executable by authenticated.
-- No behavior, signature or data is changed. PostgreSQL 17 / Supabase expected.
BEGIN;

ALTER FUNCTION public.create_restaurant(text, text, text, text) SET search_path = '';
ALTER FUNCTION public.set_restaurant_member(uuid, uuid, public.restaurant_role) SET search_path = '';
ALTER FUNCTION public.submit_order(uuid, uuid, uuid, text, text, text, text, jsonb, uuid) SET search_path = '';
ALTER FUNCTION public.transition_order_status(uuid, public.order_status) SET search_path = '';
ALTER FUNCTION dawqly_private.has_restaurant_role(uuid, public.restaurant_role[]) SET search_path = '';
ALTER FUNCTION dawqly_private.is_platform_admin() SET search_path = '';

REVOKE ALL ON FUNCTION public.create_restaurant(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_restaurant(text, text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.set_restaurant_member(uuid, uuid, public.restaurant_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_restaurant_member(uuid, uuid, public.restaurant_role) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_order(uuid, uuid, uuid, text, text, text, text, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_order(uuid, uuid, uuid, text, text, text, text, jsonb, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.transition_order_status(uuid, public.order_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_order_status(uuid, public.order_status) TO authenticated;

REVOKE ALL ON FUNCTION dawqly_private.has_restaurant_role(uuid, public.restaurant_role[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION dawqly_private.has_restaurant_role(uuid, public.restaurant_role[]) TO authenticated, service_role;

REVOKE ALL ON FUNCTION dawqly_private.is_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION dawqly_private.is_platform_admin() TO authenticated, service_role;

COMMIT;
