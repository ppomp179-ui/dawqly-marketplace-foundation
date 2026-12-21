-- Enrich the platform-admin restaurant list with database-derived publication readiness.
-- The publication RPC and deferred database triggers remain the final enforcement boundary.
BEGIN;

DROP FUNCTION public.admin_list_restaurants(text, text, integer, integer);

CREATE FUNCTION public.admin_list_restaurants(
  p_status text DEFAULT 'all',
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  slug text,
  name_ar text,
  name_en text,
  currency_code text,
  is_published boolean,
  created_at timestamptz,
  updated_at timestamptz,
  published_branch_count integer,
  published_category_count integer,
  publishable_menu_item_count integer,
  can_publish boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
BEGIN
  IF NOT dawqly_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Platform administrator access required'
      USING ERRCODE = '42501';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('all', 'published', 'unpublished') THEN
    RAISE EXCEPTION 'Invalid restaurant publication filter'
      USING ERRCODE = '22023';
  END IF;

  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 10000 THEN
    RAISE EXCEPTION 'Invalid restaurant pagination'
      USING ERRCODE = '22023';
  END IF;

  IF v_search IS NOT NULL AND length(v_search) > 80 THEN
    RAISE EXCEPTION 'Search query is too long'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    r.slug,
    r.name_ar,
    r.name_en,
    r.currency_code,
    r.is_published,
    r.created_at,
    r.updated_at,
    branch_stats.published_branch_count,
    category_stats.published_category_count,
    item_stats.publishable_menu_item_count,
    (
      branch_stats.published_branch_count > 0
      AND category_stats.published_category_count > 0
      AND item_stats.publishable_menu_item_count > 0
    ) AS can_publish
  FROM public.restaurants AS r
  LEFT JOIN LATERAL (
    SELECT count(*)::integer AS published_branch_count
    FROM public.branches AS b
    WHERE b.restaurant_id = r.id
      AND b.is_published
  ) AS branch_stats ON true
  LEFT JOIN LATERAL (
    SELECT count(*)::integer AS published_category_count
    FROM public.categories AS c
    WHERE c.restaurant_id = r.id
      AND c.is_published
  ) AS category_stats ON true
  LEFT JOIN LATERAL (
    SELECT count(*)::integer AS publishable_menu_item_count
    FROM public.menu_items AS mi
    JOIN public.categories AS c
      ON c.restaurant_id = mi.restaurant_id
     AND c.id = mi.category_id
    WHERE mi.restaurant_id = r.id
      AND mi.is_published
      AND mi.is_available
      AND c.is_published
  ) AS item_stats ON true
  WHERE
    (p_status = 'all'
      OR (p_status = 'published' AND r.is_published)
      OR (p_status = 'unpublished' AND NOT r.is_published))
    AND (
      v_search IS NULL
      OR r.slug ILIKE '%' || v_search || '%'
      OR r.name_ar ILIKE '%' || v_search || '%'
      OR r.name_en ILIKE '%' || v_search || '%'
    )
  ORDER BY r.created_at DESC, r.id
  LIMIT p_limit
  OFFSET p_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_restaurants(text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_restaurants(text, text, integer, integer) TO authenticated;

COMMIT;
