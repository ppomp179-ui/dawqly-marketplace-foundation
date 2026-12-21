-- Remove the order foreign-key support indexes introduced by this migration.
BEGIN;
DROP INDEX IF EXISTS public.orders_currency_lookup;
DROP INDEX IF EXISTS public.orders_restaurant_branch_lookup;
DROP INDEX IF EXISTS public.orders_restaurant_delivery_zone_lookup;
DROP INDEX IF EXISTS public.order_items_menu_item_lookup;
DROP INDEX IF EXISTS public.order_items_order_restaurant_lookup;
COMMIT;
