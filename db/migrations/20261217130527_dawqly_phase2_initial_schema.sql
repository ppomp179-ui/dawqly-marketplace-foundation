-- DAWQLY Phase 2: review-only foundation. Never run against a live database.
-- PostgreSQL 17 / Supabase auth.users and auth.uid() expected.
-- Atomic migration: every statement rolls back on failure.
BEGIN;

CREATE SCHEMA dawqly_private;
REVOKE ALL ON SCHEMA dawqly_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA dawqly_private TO authenticated, service_role;

CREATE TYPE public.restaurant_role AS ENUM ('owner', 'manager', 'editor');
CREATE TYPE public.app_role AS ENUM ('admin');

-- This is a supported ISO 4217 subset, not an ILS-only enum.
CREATE TABLE public.currencies (
  code text PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
  minor_units smallint NOT NULL CHECK (minor_units BETWEEN 0 AND 4)
);
GRANT SELECT ON public.currencies TO anon, authenticated;
GRANT ALL ON public.currencies TO service_role;
ALTER TABLE public.currencies ENABLE ROW LEVEL SECURITY;
CREATE POLICY currency_read ON public.currencies FOR SELECT TO anon, authenticated USING (true);
INSERT INTO public.currencies(code, minor_units) VALUES
  ('ILS',2), ('USD',2), ('EUR',2), ('GBP',2), ('JOD',3), ('AED',2),
  ('SAR',2), ('EGP',2), ('QAR',2), ('KWD',3), ('BHD',3), ('OMR',3), ('JPY',0), ('CLF',4);

-- Only public business fields belong on restaurants. Staff identity lives elsewhere.
CREATE TABLE public.restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text NOT NULL CHECK (length(btrim(name_ar)) BETWEEN 1 AND 160),
  name_en text NOT NULL CHECK (length(btrim(name_en)) BETWEEN 1 AND 160),
  description_ar text NOT NULL DEFAULT '',
  description_en text NOT NULL DEFAULT '',
  currency_code text NOT NULL REFERENCES public.currencies(code),
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.restaurants TO authenticated;
GRANT SELECT ON public.restaurants TO anon;
GRANT ALL ON public.restaurants TO service_role;
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '' CHECK (length(display_name) <= 160),
  preferred_locale text NOT NULL DEFAULT 'ar' CHECK (preferred_locale IN ('ar','en')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_profile_read ON public.profiles FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY own_profile_insert ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY own_profile_update ON public.profiles FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE TABLE public.user_roles (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  PRIMARY KEY (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_app_role_read ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
-- No client INSERT/UPDATE/DELETE grant or policy. Trusted operator bootstrap only.

CREATE TABLE public.restaurant_memberships (
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  role public.restaurant_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (restaurant_id, user_id)
);
GRANT SELECT ON public.restaurant_memberships TO authenticated;
GRANT ALL ON public.restaurant_memberships TO service_role;
ALTER TABLE public.restaurant_memberships ENABLE ROW LEVEL SECURITY;
CREATE INDEX restaurant_memberships_user_lookup ON public.restaurant_memberships(user_id, restaurant_id, role);

-- Read the membership table through a definer owned by the migration role, never via its RLS policy.
-- Helpers derive the caller from auth.uid(); they cannot be used to probe another user's roles.
CREATE FUNCTION dawqly_private.has_restaurant_role(p_restaurant_id uuid, p_roles public.restaurant_role[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.restaurant_memberships m
    WHERE m.restaurant_id = p_restaurant_id AND m.user_id = (SELECT auth.uid()) AND m.role = ANY(p_roles));
$$;
REVOKE ALL ON FUNCTION dawqly_private.has_restaurant_role(uuid, public.restaurant_role[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION dawqly_private.has_restaurant_role(uuid, public.restaurant_role[]) TO authenticated, service_role;

CREATE FUNCTION dawqly_private.is_platform_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = (SELECT auth.uid()) AND role = 'admin');
$$;
REVOKE ALL ON FUNCTION dawqly_private.is_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION dawqly_private.is_platform_admin() TO authenticated, service_role;

CREATE POLICY membership_read ON public.restaurant_memberships FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[]));
CREATE POLICY restaurant_public_read ON public.restaurants FOR SELECT TO anon USING (is_published);
CREATE POLICY restaurant_staff_read ON public.restaurants FOR SELECT TO authenticated
  USING (is_published OR dawqly_private.has_restaurant_role(id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY restaurant_operator_update ON public.restaurants FOR UPDATE TO authenticated
  USING (dawqly_private.has_restaurant_role(id, ARRAY['owner','manager']::public.restaurant_role[]))
  WITH CHECK (dawqly_private.has_restaurant_role(id, ARRAY['owner','manager']::public.restaurant_role[]));

CREATE TABLE public.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name_ar text NOT NULL, name_en text NOT NULL,
  public_address_ar text NOT NULL DEFAULT '', public_address_en text NOT NULL DEFAULT '',
  timezone text NOT NULL DEFAULT 'Asia/Gaza',
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.branches TO authenticated;
GRANT SELECT ON public.branches TO anon;
GRANT ALL ON public.branches TO service_role;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
CREATE INDEX branches_publication_lookup ON public.branches(restaurant_id, is_published);

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name_ar text NOT NULL, name_en text NOT NULL, sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT SELECT ON public.categories TO anon;
GRANT ALL ON public.categories TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
CREATE INDEX categories_publication_lookup ON public.categories(restaurant_id, is_published);

CREATE TABLE public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category_id uuid NOT NULL,
  name_ar text NOT NULL, name_en text NOT NULL,
  description_ar text NOT NULL DEFAULT '', description_en text NOT NULL DEFAULT '',
  price numeric(19,4) NOT NULL CHECK (price >= 0 AND price <> 'NaN'::numeric),
  is_available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  FOREIGN KEY (restaurant_id, category_id) REFERENCES public.categories(restaurant_id, id) ON DELETE RESTRICT,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_items TO authenticated;
GRANT SELECT ON public.menu_items TO anon;
GRANT ALL ON public.menu_items TO service_role;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
CREATE INDEX menu_items_publication_lookup ON public.menu_items(restaurant_id, is_published);
CREATE INDEX menu_items_category_id_lookup ON public.menu_items(restaurant_id, category_id);

CREATE TABLE public.ingredients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name_ar text NOT NULL, name_en text NOT NULL,
  allergen_code text CHECK (allergen_code IS NULL OR length(allergen_code) <= 80),
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ingredients TO authenticated;
GRANT SELECT ON public.ingredients TO anon;
GRANT ALL ON public.ingredients TO service_role;
ALTER TABLE public.ingredients ENABLE ROW LEVEL SECURITY;
CREATE INDEX ingredients_publication_lookup ON public.ingredients(restaurant_id, is_published);

CREATE TABLE public.modifier_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name_ar text NOT NULL, name_en text NOT NULL,
  min_selections integer NOT NULL DEFAULT 0 CHECK (min_selections >= 0),
  max_selections integer NOT NULL DEFAULT 1 CHECK (max_selections >= min_selections),
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.modifier_groups TO authenticated;
GRANT SELECT ON public.modifier_groups TO anon;
GRANT ALL ON public.modifier_groups TO service_role;
ALTER TABLE public.modifier_groups ENABLE ROW LEVEL SECURITY;
CREATE INDEX modifier_groups_publication_lookup ON public.modifier_groups(restaurant_id, is_published);

CREATE TABLE public.modifier_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  modifier_group_id uuid NOT NULL, ingredient_id uuid,
  name_ar text NOT NULL, name_en text NOT NULL,
  price_delta numeric(19,4) NOT NULL DEFAULT 0 CHECK (price_delta >= 0 AND price_delta <> 'NaN'::numeric),
  is_available boolean NOT NULL DEFAULT true,
  FOREIGN KEY (restaurant_id, modifier_group_id) REFERENCES public.modifier_groups(restaurant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (restaurant_id, ingredient_id) REFERENCES public.ingredients(restaurant_id, id) ON DELETE RESTRICT,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.modifier_options TO authenticated;
GRANT SELECT ON public.modifier_options TO anon;
GRANT ALL ON public.modifier_options TO service_role;
ALTER TABLE public.modifier_options ENABLE ROW LEVEL SECURITY;
CREATE INDEX modifier_options_publication_lookup ON public.modifier_options(restaurant_id, is_published);
CREATE INDEX modifier_options_modifier_group_id_lookup ON public.modifier_options(restaurant_id, modifier_group_id);
CREATE INDEX modifier_options_ingredient_id_lookup ON public.modifier_options(restaurant_id, ingredient_id);

CREATE TABLE public.menu_item_ingredients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL, ingredient_id uuid NOT NULL,
  is_removable boolean NOT NULL DEFAULT false,
  UNIQUE (restaurant_id, menu_item_id, ingredient_id),
  FOREIGN KEY (restaurant_id, menu_item_id) REFERENCES public.menu_items(restaurant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (restaurant_id, ingredient_id) REFERENCES public.ingredients(restaurant_id, id) ON DELETE RESTRICT,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_item_ingredients TO authenticated;
GRANT SELECT ON public.menu_item_ingredients TO anon;
GRANT ALL ON public.menu_item_ingredients TO service_role;
ALTER TABLE public.menu_item_ingredients ENABLE ROW LEVEL SECURITY;
CREATE INDEX menu_item_ingredients_publication_lookup ON public.menu_item_ingredients(restaurant_id, is_published);
CREATE INDEX menu_item_ingredients_menu_item_id_lookup ON public.menu_item_ingredients(restaurant_id, menu_item_id);
CREATE INDEX menu_item_ingredients_ingredient_id_lookup ON public.menu_item_ingredients(restaurant_id, ingredient_id);

CREATE TABLE public.menu_item_modifier_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL, modifier_group_id uuid NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  UNIQUE (restaurant_id, menu_item_id, modifier_group_id),
  FOREIGN KEY (restaurant_id, menu_item_id) REFERENCES public.menu_items(restaurant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (restaurant_id, modifier_group_id) REFERENCES public.modifier_groups(restaurant_id, id) ON DELETE CASCADE,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_item_modifier_groups TO authenticated;
GRANT SELECT ON public.menu_item_modifier_groups TO anon;
GRANT ALL ON public.menu_item_modifier_groups TO service_role;
ALTER TABLE public.menu_item_modifier_groups ENABLE ROW LEVEL SECURITY;
CREATE INDEX menu_item_modifier_groups_publication_lookup ON public.menu_item_modifier_groups(restaurant_id, is_published);
CREATE INDEX menu_item_modifier_groups_menu_item_id_lookup ON public.menu_item_modifier_groups(restaurant_id, menu_item_id);
CREATE INDEX menu_item_modifier_groups_modifier_group_id_lookup ON public.menu_item_modifier_groups(restaurant_id, modifier_group_id);

CREATE TABLE public.business_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  opens_at time NOT NULL, closes_at time NOT NULL,
  closes_next_day boolean NOT NULL DEFAULT false,
  CHECK (closes_next_day OR closes_at > opens_at),
  UNIQUE (restaurant_id, branch_id, weekday, opens_at),
  FOREIGN KEY (restaurant_id, branch_id) REFERENCES public.branches(restaurant_id, id) ON DELETE CASCADE,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_hours TO authenticated;
GRANT SELECT ON public.business_hours TO anon;
GRANT ALL ON public.business_hours TO service_role;
ALTER TABLE public.business_hours ENABLE ROW LEVEL SECURITY;
CREATE INDEX business_hours_publication_lookup ON public.business_hours(restaurant_id, is_published);
CREATE INDEX business_hours_branch_id_lookup ON public.business_hours(restaurant_id, branch_id);

CREATE TABLE public.delivery_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL, name_ar text NOT NULL, name_en text NOT NULL,
  delivery_fee numeric(19,4) NOT NULL CHECK (delivery_fee >= 0 AND delivery_fee <> 'NaN'::numeric),
  minimum_order numeric(19,4) NOT NULL DEFAULT 0 CHECK (minimum_order >= 0 AND minimum_order <> 'NaN'::numeric),
  FOREIGN KEY (restaurant_id, branch_id) REFERENCES public.branches(restaurant_id, id) ON DELETE CASCADE,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.delivery_zones TO authenticated;
GRANT SELECT ON public.delivery_zones TO anon;
GRANT ALL ON public.delivery_zones TO service_role;
ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
CREATE INDEX delivery_zones_publication_lookup ON public.delivery_zones(restaurant_id, is_published);
CREATE INDEX delivery_zones_branch_id_lookup ON public.delivery_zones(restaurant_id, branch_id);

CREATE FUNCTION dawqly_private.restaurant_is_published(p_restaurant_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.restaurants WHERE id = p_restaurant_id AND is_published);
$$;
REVOKE ALL ON FUNCTION dawqly_private.restaurant_is_published(uuid) FROM PUBLIC;
GRANT USAGE ON SCHEMA dawqly_private TO anon;
GRANT EXECUTE ON FUNCTION dawqly_private.restaurant_is_published(uuid) TO anon, authenticated, service_role;

CREATE POLICY branches_public_read ON public.branches FOR SELECT TO anon USING (is_published AND dawqly_private.restaurant_is_published(restaurant_id));
CREATE POLICY branches_staff_read ON public.branches FOR SELECT TO authenticated
  USING ((is_published AND dawqly_private.restaurant_is_published(restaurant_id)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY branches_insert ON public.branches FOR INSERT TO authenticated WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[]));
CREATE POLICY branches_update ON public.branches FOR UPDATE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[])) WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[]));
CREATE POLICY branches_delete ON public.branches FOR DELETE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[]));

CREATE POLICY categories_public_read ON public.categories FOR SELECT TO anon USING (is_published AND dawqly_private.restaurant_is_published(restaurant_id));
CREATE POLICY categories_staff_read ON public.categories FOR SELECT TO authenticated
  USING ((is_published AND dawqly_private.restaurant_is_published(restaurant_id)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY categories_insert ON public.categories FOR INSERT TO authenticated WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY categories_update ON public.categories FOR UPDATE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[])) WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY categories_delete ON public.categories FOR DELETE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));

CREATE POLICY menu_items_public_read ON public.menu_items FOR SELECT TO anon USING (is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.categories p WHERE p.restaurant_id = menu_items.restaurant_id AND p.id = menu_items.category_id AND p.is_published));
CREATE POLICY menu_items_staff_read ON public.menu_items FOR SELECT TO authenticated
  USING ((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.categories p WHERE p.restaurant_id = menu_items.restaurant_id AND p.id = menu_items.category_id AND p.is_published)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY menu_items_insert ON public.menu_items FOR INSERT TO authenticated WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY menu_items_update ON public.menu_items FOR UPDATE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[])) WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY menu_items_delete ON public.menu_items FOR DELETE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));

CREATE POLICY ingredients_public_read ON public.ingredients FOR SELECT TO anon USING (is_published AND dawqly_private.restaurant_is_published(restaurant_id));
CREATE POLICY ingredients_staff_read ON public.ingredients FOR SELECT TO authenticated
  USING ((is_published AND dawqly_private.restaurant_is_published(restaurant_id)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY ingredients_insert ON public.ingredients FOR INSERT TO authenticated WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY ingredients_update ON public.ingredients FOR UPDATE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[])) WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY ingredients_delete ON public.ingredients FOR DELETE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));

CREATE POLICY modifier_groups_public_read ON public.modifier_groups FOR SELECT TO anon USING (is_published AND dawqly_private.restaurant_is_published(restaurant_id));
CREATE POLICY modifier_groups_staff_read ON public.modifier_groups FOR SELECT TO authenticated
  USING ((is_published AND dawqly_private.restaurant_is_published(restaurant_id)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY modifier_groups_insert ON public.modifier_groups FOR INSERT TO authenticated WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY modifier_groups_update ON public.modifier_groups FOR UPDATE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[])) WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY modifier_groups_delete ON public.modifier_groups FOR DELETE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));

CREATE POLICY modifier_options_public_read ON public.modifier_options FOR SELECT TO anon USING (is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.modifier_groups p WHERE p.restaurant_id = modifier_options.restaurant_id AND p.id = modifier_options.modifier_group_id AND p.is_published) AND (ingredient_id IS NULL OR EXISTS (SELECT 1 FROM public.ingredients p WHERE p.restaurant_id = modifier_options.restaurant_id AND p.id = modifier_options.ingredient_id AND p.is_published)));
CREATE POLICY modifier_options_staff_read ON public.modifier_options FOR SELECT TO authenticated
  USING ((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.modifier_groups p WHERE p.restaurant_id = modifier_options.restaurant_id AND p.id = modifier_options.modifier_group_id AND p.is_published) AND (ingredient_id IS NULL OR EXISTS (SELECT 1 FROM public.ingredients p WHERE p.restaurant_id = modifier_options.restaurant_id AND p.id = modifier_options.ingredient_id AND p.is_published))) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY modifier_options_insert ON public.modifier_options FOR INSERT TO authenticated WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY modifier_options_update ON public.modifier_options FOR UPDATE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[])) WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY modifier_options_delete ON public.modifier_options FOR DELETE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));

CREATE POLICY menu_item_ingredients_public_read ON public.menu_item_ingredients FOR SELECT TO anon USING (is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.menu_items p WHERE p.restaurant_id = menu_item_ingredients.restaurant_id AND p.id = menu_item_ingredients.menu_item_id AND p.is_published AND EXISTS (SELECT 1 FROM public.categories c WHERE c.restaurant_id = p.restaurant_id AND c.id = p.category_id AND c.is_published)) AND EXISTS (SELECT 1 FROM public.ingredients p WHERE p.restaurant_id = menu_item_ingredients.restaurant_id AND p.id = menu_item_ingredients.ingredient_id AND p.is_published));
CREATE POLICY menu_item_ingredients_staff_read ON public.menu_item_ingredients FOR SELECT TO authenticated
  USING ((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.menu_items p WHERE p.restaurant_id = menu_item_ingredients.restaurant_id AND p.id = menu_item_ingredients.menu_item_id AND p.is_published AND EXISTS (SELECT 1 FROM public.categories c WHERE c.restaurant_id = p.restaurant_id AND c.id = p.category_id AND c.is_published)) AND EXISTS (SELECT 1 FROM public.ingredients p WHERE p.restaurant_id = menu_item_ingredients.restaurant_id AND p.id = menu_item_ingredients.ingredient_id AND p.is_published)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY menu_item_ingredients_insert ON public.menu_item_ingredients FOR INSERT TO authenticated WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY menu_item_ingredients_update ON public.menu_item_ingredients FOR UPDATE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[])) WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY menu_item_ingredients_delete ON public.menu_item_ingredients FOR DELETE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));

CREATE POLICY menu_item_modifier_groups_public_read ON public.menu_item_modifier_groups FOR SELECT TO anon USING (is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.menu_items p WHERE p.restaurant_id = menu_item_modifier_groups.restaurant_id AND p.id = menu_item_modifier_groups.menu_item_id AND p.is_published AND EXISTS (SELECT 1 FROM public.categories c WHERE c.restaurant_id = p.restaurant_id AND c.id = p.category_id AND c.is_published)) AND EXISTS (SELECT 1 FROM public.modifier_groups p WHERE p.restaurant_id = menu_item_modifier_groups.restaurant_id AND p.id = menu_item_modifier_groups.modifier_group_id AND p.is_published));
CREATE POLICY menu_item_modifier_groups_staff_read ON public.menu_item_modifier_groups FOR SELECT TO authenticated
  USING ((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.menu_items p WHERE p.restaurant_id = menu_item_modifier_groups.restaurant_id AND p.id = menu_item_modifier_groups.menu_item_id AND p.is_published AND EXISTS (SELECT 1 FROM public.categories c WHERE c.restaurant_id = p.restaurant_id AND c.id = p.category_id AND c.is_published)) AND EXISTS (SELECT 1 FROM public.modifier_groups p WHERE p.restaurant_id = menu_item_modifier_groups.restaurant_id AND p.id = menu_item_modifier_groups.modifier_group_id AND p.is_published)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY menu_item_modifier_groups_insert ON public.menu_item_modifier_groups FOR INSERT TO authenticated WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY menu_item_modifier_groups_update ON public.menu_item_modifier_groups FOR UPDATE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[])) WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY menu_item_modifier_groups_delete ON public.menu_item_modifier_groups FOR DELETE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));

CREATE POLICY business_hours_public_read ON public.business_hours FOR SELECT TO anon USING (is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.branches p WHERE p.restaurant_id = business_hours.restaurant_id AND p.id = business_hours.branch_id AND p.is_published));
CREATE POLICY business_hours_staff_read ON public.business_hours FOR SELECT TO authenticated
  USING ((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.branches p WHERE p.restaurant_id = business_hours.restaurant_id AND p.id = business_hours.branch_id AND p.is_published)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY business_hours_insert ON public.business_hours FOR INSERT TO authenticated WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[]));
CREATE POLICY business_hours_update ON public.business_hours FOR UPDATE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[])) WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[]));
CREATE POLICY business_hours_delete ON public.business_hours FOR DELETE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[]));

CREATE POLICY delivery_zones_public_read ON public.delivery_zones FOR SELECT TO anon USING (is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.branches p WHERE p.restaurant_id = delivery_zones.restaurant_id AND p.id = delivery_zones.branch_id AND p.is_published));
CREATE POLICY delivery_zones_staff_read ON public.delivery_zones FOR SELECT TO authenticated
  USING ((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND EXISTS (SELECT 1 FROM public.branches p WHERE p.restaurant_id = delivery_zones.restaurant_id AND p.id = delivery_zones.branch_id AND p.is_published)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));
CREATE POLICY delivery_zones_insert ON public.delivery_zones FOR INSERT TO authenticated WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[]));
CREATE POLICY delivery_zones_update ON public.delivery_zones FOR UPDATE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[])) WITH CHECK (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[]));
CREATE POLICY delivery_zones_delete ON public.delivery_zones FOR DELETE TO authenticated USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[]));

CREATE TABLE public.audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  actor_user_id uuid, -- historical ID; deliberately no auth.users cascade
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  action text NOT NULL CHECK (action IN ('INSERT','UPDATE','DELETE')),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.audit_events TO authenticated;
GRANT ALL ON public.audit_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.audit_events_id_seq TO service_role;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX audit_events_tenant_time ON public.audit_events(restaurant_id, occurred_at DESC);
CREATE POLICY audit_operator_read ON public.audit_events FOR SELECT TO authenticated
  USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager']::public.restaurant_role[])
    OR (SELECT dawqly_private.is_platform_admin()));

CREATE FUNCTION dawqly_private.audit_tenant_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_row jsonb; v_tenant uuid; v_entity text;
BEGIN
  IF TG_OP = 'DELETE' THEN v_row := to_jsonb(OLD); ELSE v_row := to_jsonb(NEW); END IF;
  IF TG_TABLE_NAME = 'restaurants' THEN v_tenant := (v_row->>'id')::uuid;
  ELSE v_tenant := (v_row->>'restaurant_id')::uuid; END IF;
  v_entity := COALESCE(v_row->>'id', v_row->>'user_id');
  INSERT INTO public.audit_events(restaurant_id, actor_user_id, entity_type, entity_id, action)
    VALUES (v_tenant, auth.uid(), TG_TABLE_NAME, v_entity, TG_OP);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION dawqly_private.audit_tenant_change() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION dawqly_private.protect_identity_and_timestamp()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.restaurant_id IS DISTINCT FROM OLD.restaurant_id THEN
    RAISE EXCEPTION 'Tenant and entity identity are immutable' USING ERRCODE = '23514';
  END IF;
  NEW.created_at := OLD.created_at;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION dawqly_private.protect_identity_and_timestamp() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION dawqly_private.protect_restaurant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN RAISE EXCEPTION 'Restaurant identity is immutable' USING ERRCODE = '23514'; END IF;
  IF NEW.currency_code IS DISTINCT FROM OLD.currency_code AND
    (EXISTS (SELECT 1 FROM public.menu_items WHERE restaurant_id = OLD.id)
    OR EXISTS (SELECT 1 FROM public.modifier_options WHERE restaurant_id = OLD.id)
    OR EXISTS (SELECT 1 FROM public.delivery_zones WHERE restaurant_id = OLD.id)) THEN
    RAISE EXCEPTION 'Currency cannot change while priced catalog rows exist' USING ERRCODE = '23514';
  END IF;
  NEW.created_at := OLD.created_at; NEW.updated_at := now(); RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION dawqly_private.protect_restaurant() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION dawqly_private.validate_money()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_units smallint; v_value numeric; v_column text;
BEGIN
  -- Serialize currency changes with price writes. No client controls this reference lookup.
  SELECT c.minor_units INTO v_units FROM public.restaurants r JOIN public.currencies c ON c.code = r.currency_code
    WHERE r.id = NEW.restaurant_id FOR SHARE OF r;
  IF v_units IS NULL THEN RAISE EXCEPTION 'Unknown restaurant currency' USING ERRCODE = '23503'; END IF;
  FOREACH v_column IN ARRAY TG_ARGV LOOP
    v_value := (to_jsonb(NEW)->>v_column)::numeric;
    IF v_value IS DISTINCT FROM trunc(v_value, v_units) THEN
      RAISE EXCEPTION 'Amount exceeds currency minor units' USING ERRCODE = '23514';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION dawqly_private.validate_money() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION dawqly_private.validate_timezone()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = NEW.timezone) THEN
    RAISE EXCEPTION 'Unknown timezone' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION dawqly_private.validate_timezone() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER restaurants_guard BEFORE UPDATE ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_restaurant();
CREATE TRIGGER branches_timezone BEFORE INSERT OR UPDATE ON public.branches
  FOR EACH ROW EXECUTE FUNCTION dawqly_private.validate_timezone();
CREATE TRIGGER menu_items_money BEFORE INSERT OR UPDATE ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION dawqly_private.validate_money('price');
CREATE TRIGGER modifier_options_money BEFORE INSERT OR UPDATE ON public.modifier_options
  FOR EACH ROW EXECUTE FUNCTION dawqly_private.validate_money('price_delta');
CREATE TRIGGER delivery_zones_money BEFORE INSERT OR UPDATE ON public.delivery_zones
  FOR EACH ROW EXECUTE FUNCTION dawqly_private.validate_money('delivery_fee', 'minimum_order');
CREATE TRIGGER branches_identity BEFORE UPDATE ON public.branches FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp();
CREATE TRIGGER categories_identity BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp();
CREATE TRIGGER menu_items_identity BEFORE UPDATE ON public.menu_items FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp();
CREATE TRIGGER ingredients_identity BEFORE UPDATE ON public.ingredients FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp();
CREATE TRIGGER modifier_groups_identity BEFORE UPDATE ON public.modifier_groups FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp();
CREATE TRIGGER modifier_options_identity BEFORE UPDATE ON public.modifier_options FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp();
CREATE TRIGGER menu_item_ingredients_identity BEFORE UPDATE ON public.menu_item_ingredients FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp();
CREATE TRIGGER menu_item_modifier_groups_identity BEFORE UPDATE ON public.menu_item_modifier_groups FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp();
CREATE TRIGGER business_hours_identity BEFORE UPDATE ON public.business_hours FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp();
CREATE TRIGGER delivery_zones_identity BEFORE UPDATE ON public.delivery_zones FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp();
CREATE TRIGGER restaurants_audit AFTER INSERT OR UPDATE ON public.restaurants FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();
CREATE TRIGGER restaurant_memberships_audit AFTER INSERT OR UPDATE OR DELETE ON public.restaurant_memberships FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();
CREATE TRIGGER branches_audit AFTER INSERT OR UPDATE OR DELETE ON public.branches FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();
CREATE TRIGGER categories_audit AFTER INSERT OR UPDATE OR DELETE ON public.categories FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();
CREATE TRIGGER menu_items_audit AFTER INSERT OR UPDATE OR DELETE ON public.menu_items FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();
CREATE TRIGGER ingredients_audit AFTER INSERT OR UPDATE OR DELETE ON public.ingredients FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();
CREATE TRIGGER modifier_groups_audit AFTER INSERT OR UPDATE OR DELETE ON public.modifier_groups FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();
CREATE TRIGGER modifier_options_audit AFTER INSERT OR UPDATE OR DELETE ON public.modifier_options FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();
CREATE TRIGGER menu_item_ingredients_audit AFTER INSERT OR UPDATE OR DELETE ON public.menu_item_ingredients FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();
CREATE TRIGGER menu_item_modifier_groups_audit AFTER INSERT OR UPDATE OR DELETE ON public.menu_item_modifier_groups FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();
CREATE TRIGGER business_hours_audit AFTER INSERT OR UPDATE OR DELETE ON public.business_hours FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();
CREATE TRIGGER delivery_zones_audit AFTER INSERT OR UPDATE OR DELETE ON public.delivery_zones FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change();

-- Atomic tenant provisioning. No owner/user ID parameter is accepted from clients.
CREATE FUNCTION public.create_restaurant(p_slug text, p_name_ar text, p_name_en text, p_currency_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user uuid := auth.uid(); v_restaurant uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.restaurants(slug, name_ar, name_en, currency_code)
    VALUES(p_slug, p_name_ar, p_name_en, p_currency_code) RETURNING id INTO v_restaurant;
  INSERT INTO public.restaurant_memberships(restaurant_id, user_id, role) VALUES(v_restaurant, v_user, 'owner');
  RETURN v_restaurant;
END;
$$;
REVOKE ALL ON FUNCTION public.create_restaurant(text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_restaurant(text,text,text,text) TO authenticated;

-- Conservative ownership model: owners can manage manager/editor members, never create or remove owners.
-- Owner transfer, admin bootstrap and account deletion require a trusted separately reviewed operator process.
CREATE FUNCTION public.set_restaurant_member(p_restaurant_id uuid, p_user_id uuid, p_role public.restaurant_role)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Serialize membership changes and re-check permission after acquiring the tenant lock.
  PERFORM 1 FROM public.restaurants WHERE id = p_restaurant_id FOR UPDATE;
  IF NOT dawqly_private.has_restaurant_role(p_restaurant_id, ARRAY['owner']::public.restaurant_role[]) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;
  IF p_role = 'owner' OR EXISTS (SELECT 1 FROM public.restaurant_memberships
    WHERE restaurant_id = p_restaurant_id AND user_id = p_user_id AND role = 'owner') THEN
    RAISE EXCEPTION 'Owner membership cannot be assigned or changed by this function' USING ERRCODE = '42501';
  END IF;
  IF p_role IS NULL THEN
    DELETE FROM public.restaurant_memberships WHERE restaurant_id = p_restaurant_id AND user_id = p_user_id;
  ELSE
    INSERT INTO public.restaurant_memberships(restaurant_id,user_id,role) VALUES(p_restaurant_id,p_user_id,p_role)
      ON CONFLICT (restaurant_id,user_id) DO UPDATE SET role = EXCLUDED.role;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_restaurant_member(uuid,uuid,public.restaurant_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_restaurant_member(uuid,uuid,public.restaurant_role) TO authenticated;

COMMIT;
