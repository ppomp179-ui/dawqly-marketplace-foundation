-- Enforce restaurant publication readiness across RPC and direct PostgREST writes.
-- Deferred constraint triggers inspect final transaction state. The parent-row lock
-- serializes concurrent readiness changes for the same restaurant.
BEGIN;

CREATE FUNCTION dawqly_private.assert_restaurant_publication_ready(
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

  -- Serialize concurrent changes to the same restaurant before checking its children.
  SELECT r.is_published
  INTO v_is_published
  FROM public.restaurants AS r
  WHERE r.id = p_restaurant_id
  FOR UPDATE;

  IF NOT FOUND OR NOT v_is_published THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.branches AS b
    WHERE b.restaurant_id = p_restaurant_id
      AND b.is_published
  ) THEN
    RAISE EXCEPTION 'A published restaurant must have at least one published branch'
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.categories AS c
    WHERE c.restaurant_id = p_restaurant_id
      AND c.is_published
  ) THEN
    RAISE EXCEPTION 'A published restaurant must have at least one published category'
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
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
    RAISE EXCEPTION 'A published restaurant must have at least one published and available menu item'
      USING ERRCODE = '22023';
  END IF;
END;
$$;

CREATE FUNCTION dawqly_private.enforce_restaurant_publication_readiness()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_old_restaurant_id uuid;
  v_new_restaurant_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'restaurants' THEN
    IF TG_OP <> 'INSERT' THEN
      v_old_restaurant_id := OLD.id;
    END IF;
    IF TG_OP <> 'DELETE' THEN
      v_new_restaurant_id := NEW.id;
    END IF;
  ELSE
    IF TG_OP <> 'INSERT' THEN
      v_old_restaurant_id := OLD.restaurant_id;
    END IF;
    IF TG_OP <> 'DELETE' THEN
      v_new_restaurant_id := NEW.restaurant_id;
    END IF;
  END IF;

  IF v_old_restaurant_id IS NOT NULL THEN
    PERFORM dawqly_private.assert_restaurant_publication_ready(v_old_restaurant_id);
  END IF;

  IF v_new_restaurant_id IS NOT NULL
     AND v_new_restaurant_id IS DISTINCT FROM v_old_restaurant_id THEN
    PERFORM dawqly_private.assert_restaurant_publication_ready(v_new_restaurant_id);
  ELSIF v_new_restaurant_id IS NOT NULL AND v_old_restaurant_id IS NULL THEN
    PERFORM dawqly_private.assert_restaurant_publication_ready(v_new_restaurant_id);
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION dawqly_private.assert_restaurant_publication_ready(uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION dawqly_private.enforce_restaurant_publication_readiness()
  FROM PUBLIC, anon, authenticated;

CREATE CONSTRAINT TRIGGER restaurant_publication_readiness_restaurants
AFTER INSERT OR UPDATE OR DELETE ON public.restaurants
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION dawqly_private.enforce_restaurant_publication_readiness();

CREATE CONSTRAINT TRIGGER restaurant_publication_readiness_branches
AFTER INSERT OR UPDATE OR DELETE ON public.branches
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION dawqly_private.enforce_restaurant_publication_readiness();

CREATE CONSTRAINT TRIGGER restaurant_publication_readiness_categories
AFTER INSERT OR UPDATE OR DELETE ON public.categories
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION dawqly_private.enforce_restaurant_publication_readiness();

CREATE CONSTRAINT TRIGGER restaurant_publication_readiness_menu_items
AFTER INSERT OR UPDATE OR DELETE ON public.menu_items
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION dawqly_private.enforce_restaurant_publication_readiness();

COMMIT;
