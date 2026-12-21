-- Assert that every order/order-item foreign key has a covering child index.
BEGIN;

DO $indexes$
DECLARE
  v_expected text;
BEGIN
  FOREACH v_expected IN ARRAY ARRAY[
    'orders_currency_lookup',
    'orders_restaurant_branch_lookup',
    'orders_restaurant_delivery_zone_lookup',
    'order_items_menu_item_lookup',
    'order_items_order_restaurant_lookup'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_indexes
      WHERE schemaname='public'
        AND indexname=v_expected
    ) THEN
      RAISE EXCEPTION 'Required order foreign-key index % is missing', v_expected;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public'
      AND indexname='orders_restaurant_branch_lookup'
      AND indexdef LIKE '%(restaurant_id, branch_id)%'
  ) THEN
    RAISE EXCEPTION 'orders restaurant/branch index has unexpected columns';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public'
      AND indexname='orders_restaurant_delivery_zone_lookup'
      AND indexdef LIKE '%(restaurant_id, delivery_zone_id)%'
  ) THEN
    RAISE EXCEPTION 'orders restaurant/delivery-zone index has unexpected columns';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public'
      AND indexname='order_items_order_restaurant_lookup'
      AND indexdef LIKE '%(order_id, restaurant_id)%'
  ) THEN
    RAISE EXCEPTION 'order_items order/restaurant index has unexpected columns';
  END IF;
END
$indexes$;

ROLLBACK;
SELECT 'order foreign-key covering index checks passed' AS result;
