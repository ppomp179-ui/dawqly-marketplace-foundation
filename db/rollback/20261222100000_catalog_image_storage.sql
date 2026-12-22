-- Remove catalog image columns and Storage policies.
-- This deliberately does not delete bucket records or stored object bytes.
-- Existing media must be retained until a separately approved cleanup is performed.
BEGIN;

DROP POLICY IF EXISTS dawqly_catalog_images_insert ON storage.objects;
DROP POLICY IF EXISTS dawqly_catalog_images_delete ON storage.objects;

ALTER TABLE public.menu_items
  DROP CONSTRAINT IF EXISTS menu_items_image_path_tenant_check;
ALTER TABLE public.restaurants
  DROP CONSTRAINT IF EXISTS restaurants_cover_image_path_tenant_check;

ALTER TABLE public.menu_items
  DROP COLUMN IF EXISTS image_path;
ALTER TABLE public.restaurants
  DROP COLUMN IF EXISTS cover_image_path;

COMMIT;
