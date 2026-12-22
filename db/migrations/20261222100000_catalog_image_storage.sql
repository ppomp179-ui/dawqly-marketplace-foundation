-- Public restaurant/menu imagery with tenant-scoped Storage policies.
-- Bucket settings are declared in supabase/config.toml and seeded by Supabase CLI.
-- Never create/delete Storage objects by editing storage.objects through SQL.
BEGIN;

DO $bucket$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM storage.buckets
    WHERE id = 'dawqly-public-catalog'
      AND name = 'dawqly-public-catalog'
      AND public IS TRUE
      AND file_size_limit = 5242880
      AND allowed_mime_types @> ARRAY[
        'image/jpeg', 'image/png', 'image/webp', 'image/avif'
      ]::text[]
      AND cardinality(allowed_mime_types) = 4
  ) THEN
    RAISE EXCEPTION
      'Storage bucket dawqly-public-catalog is missing or has unsafe settings; seed the bucket declared in supabase/config.toml before applying this migration';
  END IF;
END
$bucket$;

ALTER TABLE public.restaurants
  ADD COLUMN cover_image_path text;

ALTER TABLE public.menu_items
  ADD COLUMN image_path text;

ALTER TABLE public.restaurants
  ADD CONSTRAINT restaurants_cover_image_path_tenant_check
  CHECK (
    cover_image_path IS NULL
    OR cover_image_path ~ (
      '^' || id::text ||
      '/restaurants/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|jpeg|png|webp|avif)$'
    )
  );

ALTER TABLE public.menu_items
  ADD CONSTRAINT menu_items_image_path_tenant_check
  CHECK (
    image_path IS NULL
    OR image_path ~ (
      '^' || restaurant_id::text ||
      '/menu-items/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|jpeg|png|webp|avif)$'
    )
  );

COMMENT ON COLUMN public.restaurants.cover_image_path IS
  'Optional public Storage path in dawqly-public-catalog; path is constrained to this restaurant tenant.';
COMMENT ON COLUMN public.menu_items.image_path IS
  'Optional public Storage path in dawqly-public-catalog; path is constrained to this restaurant tenant.';

-- Upload only to a UUID-named file in the caller's own tenant folder.
-- Editors may manage menu-item images; only owners/managers may manage restaurant covers.
CREATE POLICY dawqly_catalog_images_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'dawqly-public-catalog'
  AND name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/(restaurants|menu-items)/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|jpeg|png|webp|avif)$'
  AND CASE
    WHEN split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      AND split_part(name, '/', 2) = 'restaurants'
    THEN dawqly_private.has_restaurant_role(
      split_part(name, '/', 1)::uuid,
      ARRAY['owner', 'manager']::public.restaurant_role[]
    )
    WHEN split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      AND split_part(name, '/', 2) = 'menu-items'
    THEN dawqly_private.has_restaurant_role(
      split_part(name, '/', 1)::uuid,
      ARRAY['owner', 'manager', 'editor']::public.restaurant_role[]
    )
    ELSE false
  END
);

-- Replacement uploads use new UUID paths. Once the database points to the new path,
-- owners/managers/editors can remove only obsolete files within their own allowed folders.
CREATE POLICY dawqly_catalog_images_delete
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'dawqly-public-catalog'
  AND name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/(restaurants|menu-items)/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{12}[.](jpg|jpeg|png|webp|avif)$'
  AND CASE
    WHEN split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      AND split_part(name, '/', 2) = 'restaurants'
    THEN dawqly_private.has_restaurant_role(
      split_part(name, '/', 1)::uuid,
      ARRAY['owner', 'manager']::public.restaurant_role[]
    )
    WHEN split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      AND split_part(name, '/', 2) = 'menu-items'
    THEN dawqly_private.has_restaurant_role(
      split_part(name, '/', 1)::uuid,
      ARRAY['owner', 'manager', 'editor']::public.restaurant_role[]
    )
    ELSE false
  END
);

COMMIT;
