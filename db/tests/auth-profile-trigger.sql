-- Disposable database only: verify new Auth identities receive an own profile row.
BEGIN;

DO $test$
DECLARE
  v_user_id uuid := 'f2800000-0000-4000-8000-000000000001';
BEGIN
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES (
    v_user_id,
    'profile-trigger@example.invalid',
    '{"display_name":"Profile Trigger Test"}'::jsonb
  );

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = v_user_id
      AND display_name = 'Profile Trigger Test'
      AND preferred_locale = 'ar'
  ) THEN
    RAISE EXCEPTION 'New Auth user did not receive a default profile row';
  END IF;
END
$test$;

ROLLBACK;

SELECT 'PASS: new auth.users insert creates a default own-profile row' AS result;
