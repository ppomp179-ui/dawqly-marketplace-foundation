-- Revert automatic profile creation for new auth.users rows.
-- Existing profile rows are deliberately retained.
BEGIN;

DROP TRIGGER IF EXISTS dawqly_auth_user_profile_created ON auth.users;
DROP FUNCTION IF EXISTS dawqly_private.create_profile_for_auth_user();

COMMIT;
