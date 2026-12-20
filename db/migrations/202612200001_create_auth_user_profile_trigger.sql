-- Create an own-profile row automatically for every new Supabase Auth identity.
-- The migration safely backfills existing identities and creates profiles for future Auth users.
BEGIN;

CREATE OR REPLACE FUNCTION dawqly_private.create_profile_for_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $profile$
BEGIN
  INSERT INTO public.profiles (user_id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'display_name'), ''), '')
  )
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$profile$;

REVOKE ALL ON FUNCTION dawqly_private.create_profile_for_auth_user()
  FROM PUBLIC, anon, authenticated;

-- Install the trigger before backfilling so concurrent Auth signups cannot be missed.
CREATE TRIGGER dawqly_auth_user_profile_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION dawqly_private.create_profile_for_auth_user();

INSERT INTO public.profiles (user_id, display_name)
SELECT
  auth_user.id,
  COALESCE(NULLIF(pg_catalog.btrim(auth_user.raw_user_meta_data ->> 'display_name'), ''), '')
FROM auth.users AS auth_user
ON CONFLICT (user_id) DO NOTHING;

COMMIT;
