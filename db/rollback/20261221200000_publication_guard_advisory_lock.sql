-- Restore the row-lock implementation used by the previous guard migration.
BEGIN;

CREATE OR REPLACE FUNCTION dawqly_private.assert_restaurant_publication_ready(
  p_restaurant_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_published boolean;
BEGIN
  IF p_restaurant_id IS NULL THEN
    RETURN;
  END IF;

  SELECT r.is_published
  INTO v_is_published
  FROM public.restaurants AS r
  WHERE r.id = p_restaurant_id
  FOR UPDATE;

  IF NOT FOUND OR NOT v_is_published THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.branches AS b
    WHERE b.restaurant_id = p_restaurant_id AND b.is_published
  ) THEN
    RAISE EXCEPTION 'A published restaurant must have at least one published branch'
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.categories AS c
    WHERE c.restaurant_id = p_restaurant_id AND c.is_published
  ) THEN
    RAISE EXCEPTION 'A published restaurant must have at least one published category'
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.menu_items AS mi
    JOIN public.categories AS c
      ON c.restaurant_id = mi.restaurant_id AND c.id = mi.category_id
    WHERE mi.restaurant_id = p_restaurant_id
      AND mi.is_published AND mi.is_available AND c.is_published
  ) THEN
    RAISE EXCEPTION 'A published restaurant must have at least one published and available menu item'
      USING ERRCODE = '22023';
  END IF;
END;
$$;

COMMIT;
