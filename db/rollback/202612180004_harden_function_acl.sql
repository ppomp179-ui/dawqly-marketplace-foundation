-- Reverse of db/migrations/202612180004_harden_function_acl.sql.
-- Intentionally a no-op: the migration only re-asserts the fixed search_path and
-- least-privilege ACLs already created by 202612160001_phase2_foundation.sql.
-- Reverting them would weaken security, so no function definition is changed.
BEGIN;
SELECT 1;
COMMIT;
