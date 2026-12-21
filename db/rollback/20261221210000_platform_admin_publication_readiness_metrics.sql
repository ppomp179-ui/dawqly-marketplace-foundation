-- Restore the original platform-admin restaurant listing response.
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

COMMIT;
