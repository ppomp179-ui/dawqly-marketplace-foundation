-- Intentionally a no-op.
-- This index is already present in the existing managed Production baseline and may
-- predate this repository migration. Dropping it during rollback could remove a
-- pre-existing Production index. On a fresh disposable database, the subsequent
-- foundation rollback drops public.restaurants, which automatically drops this index.
BEGIN;
SELECT 1;
COMMIT;
