-- Verification for the reverse migration chain (0004 -> 0003 -> 0002 -> 0001).
-- Run only on a disposable PostgreSQL database AFTER all four rollback files.
-- Fails if any application object remains. Tolerated on purpose:
--   - PostgreSQL system schemas (pg_*, information_schema) and the public schema;
--   - the synthetic auth shim from db/tests/local-auth-bootstrap.sql
--     (schema auth, table auth.users, function auth.uid());
--   - the synthetic roles created by that shim (anon, authenticated, service_role).
DO $verify$
DECLARE
  v_left text;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'auth' AND c.relname = 'users' AND c.relkind = 'r'
  ) THEN
    RAISE EXCEPTION 'Expected auth shim table auth.users is missing; cannot run residue check';
  END IF;

  SELECT string_agg(item, '; ') INTO v_left FROM (
    SELECT 'schema ' || n.nspname AS item
    FROM pg_namespace n
    WHERE n.nspname NOT LIKE 'pg\_%'
      AND n.nspname NOT IN ('information_schema', 'public', 'auth')
    UNION ALL
    SELECT 'relation ' || n.nspname || '.' || c.relname || ' (' || c.relkind::text || ')'
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('public', 'dawqly_private')
      AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
    UNION ALL
    SELECT 'type ' || n.nspname || '.' || t.typname
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname IN ('public', 'dawqly_private')
      AND t.typtype IN ('e', 'd', 'c', 'r')
    UNION ALL
    SELECT 'function ' || n.nspname || '.' || p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname IN ('public', 'dawqly_private')
    UNION ALL
    SELECT 'policy ' || schemaname || '.' || tablename || '.' || policyname
    FROM pg_policies
    WHERE schemaname IN ('public', 'dawqly_private')
    UNION ALL
    SELECT 'trigger ' || n.nspname || '.' || c.relname || '.' || t.tgname
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE NOT t.tgisinternal
      AND n.nspname IN ('public', 'dawqly_private')
    UNION ALL
    SELECT 'grant ' || table_schema || '.' || table_name || ':' || grantee || ':' || privilege_type
    FROM information_schema.role_table_grants
    WHERE table_schema IN ('public', 'dawqly_private')
    UNION ALL
    SELECT 'schema privilege CREATE on public for ' || r.rolname
    FROM pg_roles r
    WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND has_schema_privilege(r.rolname, 'public', 'CREATE')
    UNION ALL
    SELECT 'default privilege for ' || pg_get_userbyid(d.defaclrole)
      || ' in ' || coalesce(n.nspname, '(global)')
    FROM pg_default_acl d
    LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
    WHERE d.defaclnamespace = 0
      OR n.nspname IN ('public', 'dawqly_private')
    UNION ALL
    SELECT 'extension ' || e.extname
    FROM pg_extension e
    WHERE e.extnamespace <> 'pg_catalog'::regnamespace
    UNION ALL
    SELECT 'unexpected auth relation auth.' || c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'auth'
      AND c.relname <> 'users'
      AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
    UNION ALL
    SELECT 'unexpected auth function auth.' || p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'auth' AND p.proname <> 'uid'
  ) residue;

  IF v_left IS NOT NULL THEN
    RAISE EXCEPTION 'Rollback residue check FAILED: unexpected application objects remain: %', v_left;
  END IF;

  RAISE NOTICE 'PASS: full reverse migration chain left no application objects (auth shim and PostgreSQL defaults tolerated)';
END
$verify$;
