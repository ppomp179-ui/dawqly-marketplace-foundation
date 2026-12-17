-- DAWQLY order foundation / review only. Do not apply to production before staged validation.
BEGIN;

CREATE TYPE public.order_status AS ENUM (
  'pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled'
);

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  branch_id uuid NOT NULL,
  delivery_zone_id uuid,
  status public.order_status NOT NULL DEFAULT 'pending',
  currency_code text NOT NULL REFERENCES public.currencies(code),
  customer_name text NOT NULL CHECK (length(btrim(customer_name)) BETWEEN 1 AND 160),
  customer_phone text NOT NULL CHECK (length(btrim(customer_phone)) BETWEEN 5 AND 40),
  delivery_address text NOT NULL CHECK (length(btrim(delivery_address)) BETWEEN 3 AND 500),
  customer_note text NOT NULL DEFAULT '' CHECK (length(customer_note) <= 1000),
  subtotal numeric(19,4) NOT NULL CHECK (subtotal >= 0 AND subtotal <> 'NaN'::numeric),
  delivery_fee numeric(19,4) NOT NULL CHECK (delivery_fee >= 0 AND delivery_fee <> 'NaN'::numeric),
  total numeric(19,4) NOT NULL CHECK (total >= 0 AND total <> 'NaN'::numeric AND total = subtotal + delivery_fee),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (restaurant_id, branch_id) REFERENCES public.branches(restaurant_id, id),
  FOREIGN KEY (restaurant_id, delivery_zone_id) REFERENCES public.delivery_zones(restaurant_id, id),
  UNIQUE (id, restaurant_id)
);
CREATE INDEX orders_customer_recent ON public.orders(customer_id, created_at DESC);
CREATE INDEX orders_restaurant_status_recent ON public.orders(restaurant_id, status, created_at DESC);
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
CREATE POLICY customer_reads_own_orders ON public.orders FOR SELECT TO authenticated
  USING (customer_id = (SELECT auth.uid()));
CREATE POLICY restaurant_staff_reads_orders ON public.orders FOR SELECT TO authenticated
  USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  restaurant_id uuid NOT NULL,
  menu_item_id uuid,
  item_name_ar text NOT NULL,
  item_name_en text NOT NULL,
  unit_price numeric(19,4) NOT NULL CHECK (unit_price >= 0 AND unit_price <> 'NaN'::numeric),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  selected_options jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(selected_options) = 'array'),
  line_total numeric(19,4) NOT NULL CHECK (line_total >= 0 AND line_total <> 'NaN'::numeric),
  FOREIGN KEY (order_id, restaurant_id) REFERENCES public.orders(id, restaurant_id) ON DELETE CASCADE,
  FOREIGN KEY (menu_item_id) REFERENCES public.menu_items(id) ON DELETE SET NULL
);
CREATE INDEX order_items_order_lookup ON public.order_items(order_id);
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
CREATE POLICY customer_reads_own_order_items ON public.order_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.customer_id = (SELECT auth.uid())));
CREATE POLICY restaurant_staff_reads_order_items ON public.order_items FOR SELECT TO authenticated
  USING (dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner','manager','editor']::public.restaurant_role[]));

-- Clients must never insert or update orders/items directly. Submission must go through
-- a trusted RPC that reads current menu prices, validates option-group limits and branch/
-- delivery-zone ownership, then writes order + snapshots atomically. This migration only
-- establishes secure storage; RPC is intentionally a separate reviewed change.
REVOKE INSERT, UPDATE, DELETE ON public.orders, public.order_items FROM anon, authenticated;

COMMIT;
