DO $$
DECLARE
  v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.create_restaurant(text,text,text,text)'::regprocedure)
    INTO v_definition;
  IF position('Restaurant creation limit reached' IN v_definition) > 0 THEN
    RAISE EXCEPTION 'Restaurant creation quota logic remains after rollback';
  END IF;
  IF position('INSERT INTO public.restaurant_memberships' IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Original owner-membership assignment was not restored';
  END IF;
END $$;
