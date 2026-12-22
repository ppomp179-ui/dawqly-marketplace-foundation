-- Platform-admin central user and role management with an immutable audit trail.
-- The first platform administrator remains a trusted operator bootstrap action.
-- No client role may write user_roles directly; every grant/revoke goes through
-- these audited SECURITY DEFINER RPCs and requires a permanent admin identity.
BEGIN;

CREATE TABLE public.platform_role_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid NOT NULL,
  target_user_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('GRANT_ADMIN', 'REVOKE_ADMIN')),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_role_audit TO authenticated;
GRANT ALL ON public.platform_role_audit TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.platform_role_audit_id_seq TO service_role;
ALTER TABLE public.platform_role_audit ENABLE ROW LEVEL SECURITY;
CREATE INDEX platform_role_audit_time ON public.platform_role_audit(occurred_at DESC);
CREATE INDEX platform_role_audit_target ON public.platform_role_audit(target_user_id, occurred_at DESC);
CREATE POLICY platform_role_audit_admin_read ON public.platform_role_audit FOR SELECT TO authenticated
  USING (
    (SELECT dawqly_private.is_platform_admin())
    AND NOT coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
  );

-- List accounts for platform administration. Email and profile data are visible
-- only to a permanent platform administrator.
CREATE FUNCTION public.admin_list_users(
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  user_id uuid,
  email text,
  display_name text,
  preferred_locale text,
  is_anonymous boolean,
  is_platform_admin boolean,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
BEGIN
  IF auth.uid() IS NULL OR NOT dawqly_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Platform administrator access required'
      USING ERRCODE = '42501';
  END IF;

  IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION 'A permanent account is required for platform administration'
      USING ERRCODE = '42501';
  END IF;

  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 10000 THEN
    RAISE EXCEPTION 'Invalid user pagination'
      USING ERRCODE = '22023';
  END IF;

  IF v_search IS NOT NULL AND length(v_search) > 80 THEN
    RAISE EXCEPTION 'Search query is too long'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT
    u.id,
    coalesce(u.email::text, ''),
    coalesce(pr.display_name, ''),
    coalesce(pr.preferred_locale, 'ar'),
    u.is_anonymous,
    EXISTS (
      SELECT 1
      FROM public.user_roles AS ur
      WHERE ur.user_id = u.id
        AND ur.role = 'admin'
    ),
    u.created_at
  FROM auth.users AS u
  LEFT JOIN public.profiles AS pr ON pr.user_id = u.id
  WHERE v_search IS NULL
     OR position(lower(v_search) IN lower(coalesce(u.email, ''))) > 0
     OR position(lower(v_search) IN lower(coalesce(pr.display_name, ''))) > 0
     OR u.id::text = v_search
  ORDER BY u.created_at DESC, u.id
  LIMIT p_limit
  OFFSET p_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_users(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users(text, integer, integer) TO authenticated;

-- Grant the central platform-admin role to an existing permanent account.
-- Idempotent: an existing admin returns false and writes no duplicate audit row.
CREATE FUNCTION public.admin_grant_platform_admin(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL OR NOT dawqly_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Platform administrator access required'
      USING ERRCODE = '42501';
  END IF;

  IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION 'A permanent account is required for platform administration'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Target user is required'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize role changes so concurrent requests cannot bypass the audit trail
  -- or remove the last remaining platform administrator.
  PERFORM pg_advisory_xact_lock(hashtextextended('platform-admin-role-management', 0));

  IF NOT EXISTS (SELECT 1 FROM auth.users AS u WHERE u.id = p_user_id) THEN
    RAISE EXCEPTION 'User not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM auth.users AS u
    WHERE u.id = p_user_id
      AND u.is_anonymous
  ) THEN
    RAISE EXCEPTION 'Anonymous identities cannot become platform administrators'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.user_roles(user_id, role)
  VALUES (p_user_id, 'admin')
  ON CONFLICT DO NOTHING;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.platform_role_audit(actor_user_id, target_user_id, action)
  VALUES (v_actor, p_user_id, 'GRANT_ADMIN');

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_grant_platform_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_platform_admin(uuid) TO authenticated;

-- Revoke the central platform-admin role. Self-revocation is refused, and the
-- last remaining administrator can never be removed.
CREATE FUNCTION public.admin_revoke_platform_admin(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL OR NOT dawqly_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Platform administrator access required'
      USING ERRCODE = '42501';
  END IF;

  IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION 'A permanent account is required for platform administration'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Target user is required'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('platform-admin-role-management', 0));

  IF p_user_id = v_actor THEN
    RAISE EXCEPTION 'You cannot revoke your own platform administrator role'
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.user_roles AS ur
    WHERE ur.user_id = p_user_id
      AND ur.role = 'admin'
  ) THEN
    RETURN false;
  END IF;

  IF (
    SELECT count(*)
    FROM public.user_roles AS ur
    WHERE ur.role = 'admin'
  ) <= 1 THEN
    RAISE EXCEPTION 'At least one platform administrator must remain'
      USING ERRCODE = 'P0001';
  END IF;

  DELETE FROM public.user_roles AS ur
  WHERE ur.user_id = p_user_id
    AND ur.role = 'admin';

  INSERT INTO public.platform_role_audit(actor_user_id, target_user_id, action)
  VALUES (v_actor, p_user_id, 'REVOKE_ADMIN');

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_revoke_platform_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_platform_admin(uuid) TO authenticated;

COMMIT;
