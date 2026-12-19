-- Intentionally a no-op: reversing F22 would restore broad default ACLs
-- to anon/authenticated and recreate the privilege drift this migration removes.
-- Keep the least-privilege grants/defaults after rolling back application schema.
BEGIN;
SELECT 1;
COMMIT;
