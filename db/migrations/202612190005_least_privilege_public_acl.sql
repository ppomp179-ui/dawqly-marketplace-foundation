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

-- Harden future objects as well as the objects that already exist. PostgreSQL
-- combines global and per-schema default ACLs, so both scopes must be revoked.
-- Supabase migrations commonly create objects as postgres; supabase_admin is
-- included because Production catalog inspection showed defaults for both owners.
DO $defaults$
DECLARE
  v_creator text;
  v_schema text;
BEGIN
  FOREACH v_creator IN ARRAY ARRAY['postgres', 'supabase_admin'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_creator) THEN
      EXECUTE format(
        'ALTER DEFAULT PRIVILEGES FOR ROLE %I REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated',
        v_creator
      );
      EXECUTE format(
        'ALTER DEFAULT PRIVILEGES FOR ROLE %I REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated',
        v_creator
      );
      EXECUTE format(
        'ALTER DEFAULT PRIVILEGES FOR ROLE %I REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated',
        v_creator
      );

      FOREACH v_schema IN ARRAY ARRAY['public', 'dawqly_private'] LOOP
        IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = v_schema) THEN
          EXECUTE format(
            'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated',
            v_creator, v_schema
          );
          EXECUTE format(
            'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated',
            v_creator, v_schema
          );
          EXECUTE format(
            'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated',
            v_creator, v_schema
          );
        END IF;
      END LOOP;
    END IF;
  END LOOP;
END
$defaults$;

COMMIT;
