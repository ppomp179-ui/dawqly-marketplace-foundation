-- DAWQLY production schema comparison — read-only catalog queries.
-- Do NOT run against production without owner approval; this file was not executed by the audit.
-- Use a read-only role/session. No writes, no data rows, no secrets.

-- 1) Migration history
select version, name
from supabase_migrations.schema_migrations
order by version;

-- 2) Public tables and columns
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;

-- 3) Constraints
select conrelid::regclass as table_name, conname, contype,
       pg_get_constraintdef(oid) as definition
from pg_constraint
where connamespace = 'public'::regnamespace
order by 1, 2;

-- 4) RLS flags and policies
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity, c.relforcerowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','p')
order by 2;

select schemaname, tablename, policyname, permissive, roles, cmd,
       qual, with_check
from pg_policies
where schemaname = 'public'
order by 2, 3;

-- 5) Functions, security attributes and ACLs
select n.nspname as schema_name, p.proname,
       pg_get_function_identity_arguments(p.oid) as args,
       p.prosecdef as security_definer,
       p.proconfig as settings,
       pg_get_userbyid(p.proowner) as owner,
       p.proacl as acl
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
order by 2, 3;

-- 6) Explicit table/function privileges (including PUBLIC/anon/authenticated)
select grantee, table_schema, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('PUBLIC','anon','authenticated','service_role')
order by 2, 3, 1, 4;

-- 7) Triggers
select event_object_table as table_name, trigger_name, event_manipulation,
       action_timing, action_statement
from information_schema.triggers
where trigger_schema = 'public'
order by 1, 2;

-- 8) Indexes
select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public'
order by 1, 2;

-- 9) Extensions and custom types
select extname, extversion from pg_extension order by 1;

select t.typname, e.enumlabel
from pg_type t
join pg_enum e on e.enumtypid = t.oid
join pg_namespace n on n.oid = t.typnamespace
where n.nspname = 'public'
order by 1, e.enumsortorder;

-- 10) Table grants for anon/authenticated (write surface)
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon','authenticated')
order by 1, 2, 3;
