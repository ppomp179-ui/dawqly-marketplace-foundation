-- DAWQLY F22: remove inherited broad ACLs and secure future object defaults.
-- Review-only migration. Apply only in a dedicated staging database after approval.
-- This migration does not change row data, table definitions, RLS policies or application behavior.
BEGIN;

-- Supabase environments can carry broad grants from role-level and schema-level
-- default privileges. Explicit GRANT statements in earlier migrations do not cancel
-- those grants. Revoke effective privileges from PUBLIC/anon/authenticated first.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public
  FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA dawqly_private
  FROM PUBLIC, anon, authenticated;

-- Rebuild the intended client access matrix explicitly.
GRANT SELECT ON public.currencies TO anon, authenticated;

GRANT SELECT ON public.restaurants TO anon, authenticated;
GRANT UPDATE ON public.restaurants TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT SELECT ON public.restaurant_memberships TO authenticated;

GRANT SELECT ON public.branches, public.categories, public.menu_items,
  public.ingredients, public.modifier_groups, public.modifier_options,
  public.menu_item_ingredients, public.menu_item_modifier_groups,
  public.business_hours, public.delivery_zones TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.branches, public.categories,
  public.menu_items, public.ingredients, public.modifier_groups,
  public.modifier_options, public.menu_item_ingredients,
  public.menu_item_modifier_groups, public.business_hours,
  public.delivery_zones TO authenticated;

GRANT SELECT ON public.audit_events, public.orders, public.order_items
  TO authenticated;

-- The trusted Supabase service role retains full table/sequence access.
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Restore only the explicitly intended callable functions.
GRANT EXECUTE ON FUNCTION public.create_restaurant(text, text, text, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_restaurant_member(uuid, uuid, public.restaurant_role)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_order(uuid, uuid, uuid, text, text, text, text, jsonb, uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_order_status(uuid, public.order_status)
  TO authenticated;

GRANT EXECUTE ON FUNCTION dawqly_private.restaurant_is_published(uuid)
  TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION dawqly_private.has_restaurant_role(uuid, public.restaurant_role[])
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION dawqly_private.is_platform_admin()
  TO authenticated, service_role;

-- Harden future objects created by the application migration owner. Production
-- catalog inspection confirms current DAWQLY public tables/sequences are owned by
-- postgres. Supabase-managed supabase_admin defaults are outside this application's
-- role authority and are not changed by this migration.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- Preserve an explicit service-role path for application objects created in future migrations.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  GRANT EXECUTE ON FUNCTIONS TO service_role;

-- Revoke both global and per-schema defaults; schema-level ACLs are additive.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA dawqly_private
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA dawqly_private
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA dawqly_private
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

COMMIT;
