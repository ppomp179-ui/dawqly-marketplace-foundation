-- DAWQLY production schema comparison — read-only catalog queries.
-- Do NOT run against production without owner approval; this file was not executed by the audit.
-- Use a read-only role/session. Every statement is a SELECT on system catalogs or
-- information_schema. No writes, no row data, no secrets.
--
-- The whole file runs inside one explicit READ ONLY transaction. The guard block
-- fails immediately unless transaction_read_only is on. PostgreSQL rejects any
-- accidental write with SQLSTATE 25006 (read_only_sql_transaction). The file ends
-- with ROLLBACK, so it leaves no transaction state behind.
--
-- Output policy: share the query output (or a schema-only dump) only outside the
-- repository and never include connection strings, keys or customer data.

BEGIN TRANSACTION READ ONLY;

DO $guard$
BEGIN
  IF current_setting('transaction_read_only') <> 'on' THEN
    RAISE EXCEPTION 'Read-only transaction required, transaction_read_only=%',
      current_setting('transaction_read_only');
  END IF;
END
$guard$;

-- 0) Mode proof: must output on.
select current_setting('transaction_read_only') as transaction_read_only;

-- 1) Migration history (tolerates CLI versions where the name column is absent;
--    the statements array is removed to keep the output small).
select (to_jsonb(m) - 'statements') as migration
from supabase_migrations.schema_migrations m
order by version;

-- 2) Application schemas and their ACLs
select n.nspname as schema_name,
       pg_get_userbyid(n.nspowner) as owner,
       n.nspacl as acl
from pg_namespace n
where n.nspname not like 'pg_%'
  and n.nspname <> 'information_schema'
order by 1;

-- 3) Schema usage and create privileges for the Supabase API roles
select n.nspname as schema_name,
       r.rolname as role_name,
       has_schema_privilege(r.rolname, n.nspname, 'USAGE') as has_usage,
       has_schema_privilege(r.rolname, n.nspname, 'CREATE') as has_create
from pg_namespace n
cross join pg_roles r
where n.nspname in ('public', 'dawqly_private', 'auth', 'extensions')
  and r.rolname in ('anon', 'authenticated', 'service_role')
order by 1, 2;

-- 4) Tables, views and columns in application schemas (catalog query, not filtered
--    by the caller's privileges)
select n.nspname as schema_name,
       c.relname as table_name,
       c.relkind,
       a.attname as column_name,
       pg_catalog.format_type(a.atttypid, a.atttypmod) as data_type,
       not a.attnotnull as is_nullable,
       pg_get_expr(d.adbin, d.adrelid) as column_default
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
where n.nspname in ('public', 'dawqly_private')
  and c.relkind in ('r', 'p', 'v', 'm', 'f')
order by 1, 2, a.attnum;

-- 5) Constraints
select n.nspname as schema_name,
       c.relname as table_name,
       con.conname,
       con.contype,
       pg_get_constraintdef(con.oid) as definition
from pg_constraint con
join pg_class c on c.oid = con.conrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'dawqly_private')
order by 1, 2, 3;

-- 6) RLS flags and policies
select n.nspname as schema_name,
       c.relname as table_name,
       c.relrowsecurity,
       c.relforcerowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'dawqly_private')
  and c.relkind in ('r', 'p')
order by 1, 2;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname in ('public', 'dawqly_private')
order by 1, 2, 3;

-- 7) Functions: SECURITY DEFINER flag, fixed settings (search_path), owner, ACL
select n.nspname as schema_name,
       p.proname,
       pg_get_function_identity_arguments(p.oid) as args,
       pg_get_function_result(p.oid) as result_type,
       p.prosecdef as security_definer,
       p.proconfig as settings,
       pg_get_userbyid(p.proowner) as owner,
       p.proacl as acl
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname not like 'pg_%'
  and n.nspname not in ('information_schema')
order by 1, 2, 3;

-- 8) Effective function EXECUTE ACL (includes implicit PUBLIC grants when proacl is null)
select n.nspname as schema_name,
       p.proname,
       pg_get_function_identity_arguments(p.oid) as args,
       case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
       a.privilege_type
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join lateral aclexplode(
  coalesce(p.proacl, acldefault('f', p.proowner))
) as a
where n.nspname not like 'pg_%'
  and n.nspname not in ('information_schema')
order by 1, 2, 3, 4, 5;

-- 9) Callable function check for the Supabase API roles (true also when PUBLIC has EXECUTE)
select n.nspname as schema_name,
       p.proname,
       pg_get_function_identity_arguments(p.oid) as args,
       r.rolname as role_name,
       has_function_privilege(r.rolname, p.oid, 'EXECUTE') as can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join pg_roles r
where n.nspname not like 'pg_%'
  and n.nspname in ('public', 'dawqly_private')
  and r.rolname in ('anon', 'authenticated', 'service_role')
order by 1, 2, 3, 4;

-- 10) Explicit table, view and sequence grants (includes PUBLIC and default ACLs)
select n.nspname as schema_name,
       c.relname as object_name,
       c.relkind,
       case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
       a.privilege_type
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
cross join lateral aclexplode(
  coalesce(c.relacl, acldefault('r', c.relowner))
) as a
where n.nspname in ('public', 'dawqly_private')
  and c.relkind in ('r', 'p', 'v', 'm', 'f')
order by 1, 2, 3, 4, 5;

-- 11) Triggers
select n.nspname as schema_name,
       c.relname as table_name,
       t.tgname,
       pg_get_triggerdef(t.oid) as definition,
       t.tgenabled
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where not t.tgisinternal
  and n.nspname in ('public', 'dawqly_private')
order by 1, 2, 3;

-- 12) Indexes (includes index definitions, uniqueness and partial predicates)
select schemaname, tablename, indexname, indexdef
from pg_indexes
where schemaname in ('public', 'dawqly_private')
order by 1, 2, 3;

-- 13) Extensions, custom enum types and default privileges
select extname, extversion, extnamespace::regnamespace as schema_name
from pg_extension
order by 1;

select n.nspname as schema_name, t.typname, e.enumlabel
from pg_type t
join pg_enum e on e.enumtypid = t.oid
join pg_namespace n on n.oid = t.typnamespace
where n.nspname in ('public', 'dawqly_private')
order by 1, 2, e.enumsortorder;

select n.nspname as schema_name,
       pg_get_userbyid(d.defaclrole) as owner,
       d.defaclobjtype,
       d.defaclacl
from pg_default_acl d
left join pg_namespace n on n.oid = d.defaclnamespace
order by 1, 2, 3;

ROLLBACK;
