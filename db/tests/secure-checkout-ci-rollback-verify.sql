-- Verification for the reverse migration chain (0005 -> 0001).
-- Run only on a disposable PostgreSQL database AFTER all rollback files.
-- Fails if application objects remain. Tolerated on purpose:
--   - PostgreSQL system schemas and the public schema;
--   - the exact synthetic auth shim: auth.users, its two expected indexes/constraints,
--     the users composite/array types, and auth.uid(), auth.jwt();
--   - the auth roles anon/authenticated/service_role/supabase_admin;
--   - the disposable Storage shim schema created only by local-auth-bootstrap.sql;
--   - service_role-only default ACLs retained by the F22 hardening migration.
DO $verify$
DECLARE
  v_left text;
BEGIN
  IF to_regclass('auth.users') IS NULL THEN
    RAISE EXCEPTION 'Expected auth shim table auth.users is missing; cannot run residue check';
  END IF;
  IF to_regprocedure('auth.uid()') IS NULL OR to_regprocedure('auth.jwt()') IS NULL THEN
    RAISE EXCEPTION 'Expected auth shim functions auth.uid() and auth.jwt() are missing; cannot run residue check';
  END IF;

  SELECT string_agg(item, '; ') INTO v_left FROM (
    SELECT 'schema ' || n.nspname AS item
    FROM pg_namespace n
    WHERE n.nspname NOT LIKE 'pg\_%'
      AND n.nspname NOT IN ('information_schema', 'public', 'auth', 'storage')

    UNION ALL
    SELECT 'relation ' || n.nspname || '.' || c.relname || ' (' || c.relkind::text || ')'
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('public', 'dawqly_private')
      AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f', 'i', 'I')

    UNION ALL
    SELECT 'type ' || n.nspname || '.' || t.typname
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname IN ('public', 'dawqly_private')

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
    SELECT 'unsafe default privilege for ' || pg_get_userbyid(d.defaclrole)
      || ' in ' || coalesce(n.nspname, '(global)')
    FROM pg_default_acl d
    LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
    WHERE (d.defaclnamespace = 0 OR n.nspname IN ('public', 'dawqly_private'))
      AND EXISTS (
        SELECT 1
        FROM aclexplode(d.defaclacl) a
        WHERE a.grantee = 0
           OR a.grantee IN (
             SELECT oid FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
           )
      )

    UNION ALL
    SELECT 'extension ' || e.extname
    FROM pg_extension e
    WHERE e.extnamespace <> 'pg_catalog'::regnamespace

    -- Only auth.users and the two indexes created by the shim are permitted.
    UNION ALL
    SELECT 'unexpected auth relation auth.' || c.relname || ' (' || c.relkind::text || ')'
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'auth'
      AND NOT (
        (c.relname = 'users' AND c.relkind = 'r')
        OR (c.relname IN ('users_pkey', 'users_email_key') AND c.relkind = 'i')
      )
      AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f', 'i', 'I')

    UNION ALL
    SELECT 'unexpected auth type auth.' || t.typname
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'auth'
      AND t.typname NOT IN ('users', '_users')

    UNION ALL
    SELECT 'unexpected auth constraint ' || con.conname
    FROM pg_constraint con
    WHERE con.conrelid = 'auth.users'::regclass
      AND con.conname NOT IN ('users_pkey', 'users_email_key')

    UNION ALL
    SELECT 'unexpected auth policy ' || schemaname || '.' || tablename || '.' || policyname
    FROM pg_policies
    WHERE schemaname = 'auth'

    UNION ALL
    SELECT 'unexpected auth trigger ' || t.tgname
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'auth' AND NOT t.tgisinternal

    UNION ALL
    SELECT 'unexpected auth function auth.' || p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'auth'
      AND NOT (p.proname IN ('uid', 'jwt') AND p.pronargs = 0)
  ) residue;

  IF v_left IS NOT NULL THEN
    RAISE EXCEPTION 'Rollback residue check FAILED: unexpected application objects remain: %', v_left;
  END IF;

  RAISE NOTICE 'PASS: full reverse migration chain left no application objects; exact auth shim and service_role-only defaults tolerated';
END
$verify$;
