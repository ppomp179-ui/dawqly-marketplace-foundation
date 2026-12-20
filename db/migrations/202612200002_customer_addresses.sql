-- Customer-owned delivery addresses.
-- All records belong to the authenticated customer; no public/anonymous access is granted.
BEGIN;

CREATE TABLE public.customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'home' CHECK (label IN ('home', 'work', 'other')),
  recipient_name text NOT NULL CHECK (length(btrim(recipient_name)) BETWEEN 1 AND 160),
  phone text NOT NULL CHECK (phone ~ '^[+0-9() -]{5,40}$'),
  city text NOT NULL CHECK (length(btrim(city)) BETWEEN 1 AND 120),
  address_line text NOT NULL CHECK (length(btrim(address_line)) BETWEEN 3 AND 500),
  details text NOT NULL DEFAULT '' CHECK (length(details) <= 500),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX customer_addresses_user_created_idx
  ON public.customer_addresses (user_id, created_at DESC, id ASC);
CREATE UNIQUE INDEX customer_addresses_one_default_per_user_idx
  ON public.customer_addresses (user_id)
  WHERE is_default;

ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

CREATE POLICY customer_addresses_own_read
  ON public.customer_addresses
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY customer_addresses_own_insert
  ON public.customer_addresses
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY customer_addresses_own_update
  ON public.customer_addresses
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY customer_addresses_own_delete
  ON public.customer_addresses
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_addresses TO authenticated;
GRANT ALL PRIVILEGES ON public.customer_addresses TO service_role;
REVOKE ALL PRIVILEGES ON public.customer_addresses FROM PUBLIC, anon;

-- Keep ids, ownership and creation time immutable; update the timestamp on edits.
CREATE FUNCTION dawqly_private.touch_customer_address()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Customer address identity is immutable' USING ERRCODE = '23514';
  END IF;
  NEW.created_at := OLD.created_at;
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION dawqly_private.touch_customer_address()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER customer_addresses_protect_identity_and_timestamp
  BEFORE UPDATE ON public.customer_addresses
  FOR EACH ROW
  EXECUTE FUNCTION dawqly_private.touch_customer_address();

-- Serialize default-address changes per user by locking their own profile row.
-- The function is SECURITY INVOKER: normal grants and RLS remain in force.
CREATE FUNCTION public.set_default_customer_address(p_address_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_address_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.profiles
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer profile is unavailable' USING ERRCODE = '42501';
  END IF;

  IF p_address_id IS NOT NULL THEN
    SELECT address.id
    INTO v_address_id
    FROM public.customer_addresses AS address
    WHERE address.id = p_address_id
      AND address.user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Customer address was not found' USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.customer_addresses
  SET is_default = false
  WHERE user_id = v_user_id
    AND is_default = true
    AND (v_address_id IS NULL OR id <> v_address_id);

  IF v_address_id IS NOT NULL THEN
    UPDATE public.customer_addresses
    SET is_default = true
    WHERE id = v_address_id
      AND user_id = v_user_id;
  END IF;

  RETURN v_address_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_default_customer_address(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_default_customer_address(uuid) TO authenticated;

COMMENT ON TABLE public.customer_addresses IS
  'Private customer-owned delivery addresses; access is restricted by auth.uid() RLS.';
COMMENT ON FUNCTION public.set_default_customer_address(uuid) IS
  'Atomically sets or clears one customer default address while serializing changes per profile.';

COMMIT;
