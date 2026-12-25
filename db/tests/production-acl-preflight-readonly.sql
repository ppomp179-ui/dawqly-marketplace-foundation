-- DAWQLY Production release preflight.
-- READ-ONLY diagnostic only: reports table RLS, effective client grants,
-- SECURITY DEFINER function ACLs and future default privileges.
-- Safe to run against Staging or Production. It never changes schema or data.
BEGIN TRANSACTION READ ONLY;

SELECT
  current_database() AS database_name,
  current_setting('transaction_read_only') AS transaction_read_only,
  current_setting('server_version') AS postgres_version;

-- 1. Exposed public-table inventory and RLS coverage.
SELECT
  count(*)::integer AS public_tables,
  count(*) FILTER (WHERE c.relrowsecurity)::integer AS rls_enabled,
  count(*) FILTER (WHERE NOT c.relrowsecurity)::integer AS rls_disabled,
  count(*) FILTER (WHERE c.relforcerowsecurity)::integer AS force_rls_enabled
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p');

-- 2. Effective structural privileges held by API client roles.
-- has_table_privilege includes inherited and PUBLIC grants, unlike a raw ACL-only listing.
WITH client_roles(role_name) AS (
  VALUES ('anon'::text), ('authenticated'::text)
),
structural_privileges(privilege_name) AS (
  VALUES
    ('TRUNCATE'::text),
    ('REFERENCES'::text),
    ('TRIGGER'::text),
    ('MAINTAIN'::text)
),
public_tables AS (
  SELECT c.oid, c.relname
  FROM pg_catalog.pg_class AS c
  JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p')
)
SELECT
  cr.role_name AS grantee,
  sp.privilege_name,
  count(*) FILTER (
    WHERE has_table_privilege(cr.role_name, pt.oid, sp.privilege_name)
  )::integer AS tables_with_privilege,
  count(*)::integer AS public_tables_checked
FROM client_roles AS cr
CROSS JOIN structural_privileges AS sp
CROSS JOIN public_tables AS pt
GROUP BY cr.role_name, sp.privilege_name
HAVING count(*) FILTER (
  WHERE has_table_privilege(cr.role_name, pt.oid, sp.privilege_name)
) > 0
ORDER BY cr.role_name, sp.privilege_name;

-- 3. Exact affected table list for the same structural privileges.
WITH client_roles(role_name) AS (
  VALUES ('anon'::text), ('authenticated'::text)
),
structural_privileges(privilege_name) AS (
  VALUES
    ('TRUNCATE'::text),
    ('REFERENCES'::text),
    ('TRIGGER'::text),
    ('MAINTAIN'::text)
),
public_tables AS (
  SELECT c.oid, c.relname
  FROM pg_catalog.pg_class AS c
  JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p')
)
SELECT
  cr.role_name AS grantee,
  sp.privilege_name,
  pt.relname AS table_name
FROM client_roles AS cr
CROSS JOIN structural_privileges AS sp
CROSS JOIN public_tables AS pt
WHERE has_table_privilege(cr.role_name, pt.oid, sp.privilege_name)
ORDER BY cr.role_name, sp.privilege_name, pt.relname;

-- 4. SECURITY DEFINER functions exposed in application schemas.
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_arguments,
  pg_catalog.pg_get_userbyid(p.proowner) AS owner_name,
  coalesce(p.proconfig @> ARRAY['search_path=""'], false) AS fixed_empty_search_path,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
  EXISTS (
    SELECT 1
    FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) AS a
    WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
  ) AS public_can_execute
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE p.prosecdef
  AND n.nspname IN ('public', 'dawqly_private')
ORDER BY n.nspname, p.proname, identity_arguments;

-- 5. Global and schema-specific future default ACLs affecting client roles/PUBLIC.
SELECT
  pg_catalog.pg_get_userbyid(d.defaclrole) AS object_owner,
  coalesce(n.nspname, '(global)') AS schema_scope,
  d.defaclobjtype AS object_type,
  CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE grantee.rolname END AS grantee,
  a.privilege_type
FROM pg_catalog.pg_default_acl AS d
LEFT JOIN pg_catalog.pg_namespace AS n ON n.oid = d.defaclnamespace
CROSS JOIN LATERAL aclexplode(d.defaclacl) AS a
LEFT JOIN pg_catalog.pg_roles AS grantee ON grantee.oid = a.grantee
WHERE (d.defaclnamespace = 0 OR n.nspname IN ('public', 'dawqly_private'))
  AND (
    a.grantee = 0
    OR grantee.rolname IN ('anon', 'authenticated')
  )
ORDER BY object_owner, schema_scope, object_type, grantee, a.privilege_type;

ROLLBACK;
