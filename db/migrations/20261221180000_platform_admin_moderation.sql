-- Secure platform-admin restaurant moderation RPCs.
-- Platform-admin membership is bootstrap-only: no client may insert or update user_roles.
-- All moderation changes remain auditable through the existing restaurants_audit trigger.
BEGIN;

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
  updated_at timestamptz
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
    r.updated_at
  FROM public.restaurants AS r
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

CREATE FUNCTION public.admin_set_restaurant_publication(
  p_restaurant_id uuid,
  p_is_published boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_changed boolean;
BEGIN
  IF NOT dawqly_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Platform administrator access required'
      USING ERRCODE = '42501';
  END IF;

  IF p_restaurant_id IS NULL OR p_is_published IS NULL THEN
    RAISE EXCEPTION 'Restaurant and publication state are required'
      USING ERRCODE = '22023';
  END IF;

  IF p_is_published AND NOT EXISTS (
    SELECT 1
    FROM public.branches AS b
    WHERE b.restaurant_id = p_restaurant_id
      AND b.is_published
  ) THEN
    RAISE EXCEPTION 'A restaurant needs at least one published branch before publication'
      USING ERRCODE = '22023';
  END IF;

  IF p_is_published AND NOT EXISTS (
    SELECT 1
    FROM public.categories AS c
    WHERE c.restaurant_id = p_restaurant_id
      AND c.is_published
  ) THEN
    RAISE EXCEPTION 'A restaurant needs at least one published menu category before publication'
      USING ERRCODE = '22023';
  END IF;

  IF p_is_published AND NOT EXISTS (
    SELECT 1
    FROM public.menu_items AS mi
    JOIN public.categories AS c
      ON c.restaurant_id = mi.restaurant_id
     AND c.id = mi.category_id
    WHERE mi.restaurant_id = p_restaurant_id
      AND mi.is_published
      AND mi.is_available
      AND c.is_published
  ) THEN
    RAISE EXCEPTION 'A restaurant needs at least one published and available menu item before publication'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.restaurants AS r
  SET is_published = p_is_published
  WHERE r.id = p_restaurant_id
  RETURNING true INTO v_changed;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Restaurant not found'
      USING ERRCODE = 'P0002';
  END IF;

  -- restaurants_audit captures the authenticated actor and the publication update.
  RETURN v_changed;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_restaurant_publication(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_restaurant_publication(uuid, boolean) TO authenticated;

COMMIT;
