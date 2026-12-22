-- Public restaurant/menu imagery with tenant-scoped Storage policies.
-- Bucket settings are also declared in supabase/config.toml for reproducible local setup.
-- This migration idempotently provisions the bucket metadata; it never edits Storage object bytes.
BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dawqly-public-catalog',
  'dawqly-public-catalog',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']::text[]
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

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

COMMIT;
