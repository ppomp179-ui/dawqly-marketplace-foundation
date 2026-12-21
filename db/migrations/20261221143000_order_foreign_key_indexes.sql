-- Cover all child-side order foreign keys with indexes.
-- This reduces parent-delete/update lookup work and protects tenant/order joins.
BEGIN;

CREATE INDEX orders_currency_lookup
  ON public.orders(currency_code);

CREATE INDEX orders_restaurant_branch_lookup
  ON public.orders(restaurant_id, branch_id);

CREATE INDEX orders_restaurant_delivery_zone_lookup
  ON public.orders(restaurant_id, delivery_zone_id);

CREATE INDEX order_items_menu_item_lookup
  ON public.order_items(menu_item_id);

CREATE INDEX order_items_order_restaurant_lookup
  ON public.order_items(order_id, restaurant_id);

COMMIT;
