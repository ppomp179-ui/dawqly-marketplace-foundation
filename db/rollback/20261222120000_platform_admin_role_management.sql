-- Remove platform-admin role management RPCs and audit table.
BEGIN;
REVOKE ALL ON FUNCTION public.admin_list_users(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_grant_platform_admin(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_revoke_platform_admin(uuid) FROM PUBLIC, anon, authenticated;
DROP FUNCTION IF EXISTS public.admin_list_users(text, integer, integer);
DROP FUNCTION IF EXISTS public.admin_grant_platform_admin(uuid);
DROP FUNCTION IF EXISTS public.admin_revoke_platform_admin(uuid);
DROP TABLE IF EXISTS public.platform_role_audit;
COMMIT;
