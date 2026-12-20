-- Create an own-profile row automatically for every new Supabase Auth identity.
-- This migration is safe for existing users: it only affects future auth.users inserts.
BEGIN;

CREATE OR REPLACE FUNCTION dawqly_private.create_profile_for_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION dawqly_private.create_profile_for_auth_user()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER dawqly_auth_user_profile_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION dawqly_private.create_profile_for_auth_user();

COMMIT;
