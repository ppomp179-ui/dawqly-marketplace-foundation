-- Platform-admin operational overview: aggregate, non-personal counters across
-- the marketplace for the central administration dashboard. No emails, phones,
-- addresses, customer names or per-order rows are exposed. Platform-admin only.
BEGIN;

CREATE FUNCTION public.admin_operational_overview()
RETURNS TABLE (
  generated_at timestamptz,
  registered_users bigint,
  guest_accounts bigint,
  platform_admins bigint,
  restaurants_total bigint,
  restaurants_published bigint,
  restaurants_unpublished bigint,
  restaurants_ready_to_publish bigint,
  orders_total bigint,
  orders_pending bigint,
  orders_in_progress bigint,
  orders_completed bigint,
  orders_cancelled bigint,
  orders_last_24h bigint,
  orders_delivery bigint,
  orders_dine_in bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT dawqly_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Platform administrator access required'
      USING ERRCODE = '42501';
  END IF;

  IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION 'A permanent account is required for platform administration'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    now(),
    (SELECT count(*) FROM auth.users AS u WHERE NOT u.is_anonymous),
    (SELECT count(*) FROM auth.users AS u WHERE u.is_anonymous),
    (SELECT count(*) FROM public.user_roles AS ur WHERE ur.role = 'admin'),
    (SELECT count(*) FROM public.restaurants AS r),
    (SELECT count(*) FROM public.restaurants AS r WHERE r.is_published),
    (SELECT count(*) FROM public.restaurants AS r WHERE NOT r.is_published),
    (
      SELECT count(*)
      FROM public.restaurants AS r
      WHERE NOT r.is_published
        AND EXISTS (
          SELECT 1 FROM public.branches AS b
          WHERE b.restaurant_id = r.id AND b.is_published
        )
        AND EXISTS (
          SELECT 1 FROM public.categories AS c
          WHERE c.restaurant_id = r.id AND c.is_published
        )
        AND EXISTS (
          SELECT 1
          FROM public.menu_items AS mi
          JOIN public.categories AS c
            ON c.restaurant_id = mi.restaurant_id
           AND c.id = mi.category_id
          WHERE mi.restaurant_id = r.id
            AND mi.is_published
            AND mi.is_available
            AND c.is_published
        )
    ),
    (SELECT count(*) FROM public.orders AS o),
    (SELECT count(*) FROM public.orders AS o WHERE o.status = 'pending'),
    (
      SELECT count(*)
      FROM public.orders AS o
      WHERE o.status IN ('accepted', 'preparing', 'ready', 'out_for_delivery')
    ),
    (SELECT count(*) FROM public.orders AS o WHERE o.status = 'completed'),
    (SELECT count(*) FROM public.orders AS o WHERE o.status = 'cancelled'),
    (
      SELECT count(*)
      FROM public.orders AS o
      WHERE o.created_at >= now() - interval '24 hours'
    ),
    (SELECT count(*) FROM public.orders AS o WHERE o.fulfillment_type = 'delivery'),
    (SELECT count(*) FROM public.orders AS o WHERE o.fulfillment_type = 'dine_in');
END;
$$;

REVOKE ALL ON FUNCTION public.admin_operational_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_operational_overview() TO authenticated;

COMMIT;
