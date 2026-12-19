-- Account-level self-service restaurant creation limit.
-- A rolling 24-hour cap prevents low-effort restaurant spam without relying on IP
-- addresses (which may be shared or unstable). Owners can still create up to three
-- restaurants per day; approved admin/onboarding workflows are separate.
BEGIN;

CREATE OR REPLACE FUNCTION public.create_restaurant(p_slug text, p_name_ar text, p_name_en text, p_currency_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user uuid := auth.uid(); v_restaurant uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  -- Serialize self-service restaurant creation per account to prevent parallel requests
  -- from bypassing the per-account rolling 24-hour quota.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text || ':restaurant-create', 0));
  IF (
    SELECT count(*)
    FROM public.restaurant_memberships rm
    JOIN public.restaurants r ON r.id = rm.restaurant_id
    WHERE rm.user_id = v_user
      AND rm.role = 'owner'
      AND r.created_at >= now() - interval '24 hours'
  ) >= 3 THEN
    RAISE EXCEPTION 'Restaurant creation limit reached (3 per 24 hours)' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.restaurants(slug, name_ar, name_en, currency_code)
    VALUES(p_slug, p_name_ar, p_name_en, p_currency_code) RETURNING id INTO v_restaurant;
  INSERT INTO public.restaurant_memberships(restaurant_id, user_id, role) VALUES(v_restaurant, v_user, 'owner');
  RETURN v_restaurant;
END;
$$;
REVOKE ALL ON FUNCTION public.create_restaurant(text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_restaurant(text,text,text,text) TO authenticated;

-- Conservative ownership model: owners can manage manager/editor members, never create or remove owners.
-- Owner transfer, admin bootstrap and account deletion require a trusted separately reviewed operator process.

COMMIT;
