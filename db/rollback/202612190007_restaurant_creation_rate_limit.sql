-- Restore the pre-rate-limit self-service restaurant RPC implementation.
-- Only apply after reviewing the migration history; this does not drop restaurants.
BEGIN;

CREATE OR REPLACE FUNCTION public.create_restaurant(p_slug text, p_name_ar text, p_name_en text, p_currency_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user uuid := auth.uid(); v_restaurant uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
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
