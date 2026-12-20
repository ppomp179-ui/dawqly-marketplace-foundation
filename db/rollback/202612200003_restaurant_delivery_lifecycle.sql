-- Intentionally a no-op: PostgreSQL enum labels cannot be removed safely.
-- Rolling back the secure-order foundation drops the order_status type after the
-- order tables and functions are removed. Do not rewrite existing order states.
BEGIN;
SELECT 1;
COMMIT;
