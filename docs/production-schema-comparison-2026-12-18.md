# Production schema comparison plan (schema-only) — 2026-12-18

Status: **prepared, not executed**. This audit did not connect to Supabase Production (`ryilcsjaeykbtkcdmncr`), did not read its schema dump, and did not apply any migration. Everything below is a read-only plan for the owner.

## Known differences from repository history

Production migration history (recorded in `docs/secure-order-ci-verification.md`, not re-queried):

- `20261217130527_dawqly_phase2_initial_schema`
- `20261217130942_dawqly_currency_fk_index`

Repository migrations awaiting comparison:

- `db/migrations/202612160001_phase2_foundation.sql` — review copy of the Phase 2 catalog foundation.
- `db/migrations/202612170002_secure_order_storage.sql` — orders, order_items, submit_order, transition RPC, RLS and revokes.
- `db/migrations/202612170003_harden_checkout_and_currency.sql` — NULL validation, currency-change guard, order hardening.
- `db/migrations/202612180004_harden_function_acl.sql` — explicit function EXECUTE/SELECT revokes and search_path hardening.
- Rollbacks: `db/rollback/202612160001_phase2_foundation.sql`, `202612170002_secure_order_storage.sql`, `202612170003_harden_checkout_and_currency.sql`, `202612180004_harden_function_acl.sql` (intentional no-op).

The repository apply chain was reversed in a disposable PostgreSQL 19 database on 2026-12-19. After the full reverse chain (`0004` then `0003` then `0002` then `0001`), the database had no tables, types, functions, policies, grants or `dawqly_private` schema left in the application scope; only the `public` schema and the disposable `auth` shim remained. Rollbacks must always run in strict reverse order. A partial rollback that skips `0003` leaves an older `submit_order` and trigger body that no longer matches the dropped order tables.

Because repository migration IDs differ from production IDs, do not run `supabase db push` or any migration tool against production until the owner reconciles history. Treat `202612160001` and `202612170003` as **review-only** until a diff proves production matches or until the difference is deliberately applied through a new reviewed migration.

## Read-only extraction (owner only)

Run these in a read-only session (or export a schema-only dump) and share the output; never enable writes or use service-role keys in the client:

```bash
# Option A: schema-only dump, no data, no owners/privileges secrets
pg_dump "$PRODUCTION_DATABASE_URL" --schema-only --no-owner --no-privileges > prod-schema.sql

# Option B: catalog queries (see db/audit/production-schema-readonly-queries.sql)
# The file wraps every query in BEGIN TRANSACTION READ ONLY ... ROLLBACK and
# checks transaction_read_only = on before the first query. Do not add write,
# DDL, ANALYZE, VACUUM or state-changing function calls; PostgreSQL rejects
# writes inside the READ ONLY transaction with SQLSTATE 25006.
psql "$PRODUCTION_READONLY_URL" -X -v ON_ERROR_STOP=1 \
  -f db/audit/production-schema-readonly-queries.sql > prod-schema-audit.txt
```

The script's read-only wrapper was tested on a disposable PostgreSQL 19 database with the repository schema: the guard printed `transaction_read_only = on`, all 13 query groups returned expected result sets, a deliberate write attempt inside the same transaction failed with SQLSTATE 25006, and the database object counts were identical before and after the run. Production was not contacted.

Store the dump outside the repository; do not commit connection strings, keys, row data or customer data.

## Comparison checklist

1. Tables and columns: `public.restaurants`, `branches`, `delivery_zones`, `menu_categories`, `menu_items`, `menu_option_groups`, `menu_options`, `profiles`, `restaurant_members`, `audit_log`, `currencies`, `orders`, `order_items`.
2. Types and enums: `restaurant_role`, order status type, money/currency column types and defaults.
3. Constraints: primary keys, foreign keys and `ON DELETE` actions, unique constraints, `NOT NULL`, `CHECK` constraints (currency precision, quantity 1–50, non-negative totals).
4. Functions and RPC signatures: `create_restaurant(text,text,text,text)`, `set_restaurant_member(uuid,uuid,public.restaurant_role)`, `submit_order(uuid,uuid,uuid,text,text,text,text,jsonb,uuid)`, `transition_order_status(uuid,public.order_status)`, and the private helpers `dawqly_private.has_restaurant_role(uuid,public.restaurant_role[])` and `dawqly_private.is_platform_admin()`. The expected production schema may contain other or renamed functions; compare the full function list from query 7, not only this list.
5. Security attributes and function grants: `SECURITY DEFINER`, fixed `search_path` (`proconfig`), owner, effective function EXECUTE ACL for `PUBLIC`, `anon`, `authenticated` and `service_role` (queries 8 and 9), schema `USAGE`/`CREATE` grants (query 3), table/view grants (query 10) and table REVOKEs for `anon`/`authenticated` writes.
6. RLS: `relrowsecurity` and `relforcerowsecurity` on every tenant table, every policy name/command/roles/expression.
7. Triggers: `protect_restaurant`, updated_at helpers, order snapshot/immutability triggers.
8. Indexes: currency FK index, tenant/order lookup indexes, unique request-key idempotency index.
9. Extensions/schemas: `auth`, `pgcrypto`, `citext` or other extensions and schema grants.
10. Migration history table `supabase_migrations.schema_migrations`: exact version list vs repository files.

## Migration review classification

- **Safe to schedule after staging proof:** `202612170002_secure_order_storage.sql` (new tables/RPCs only), `202612180004_harden_function_acl.sql` (ACL/search_path only).
- **Needs schema reconciliation first:** `202612160001_phase2_foundation.sql` (production has Lovable-managed equivalent with different name).
- **Needs explicit check before apply:** `202612170003_harden_checkout_and_currency.sql` (replaces functions from 0002; compare any production function drift).

## Staging and rollback plan (do not execute on production)

1. Create a free/local Supabase staging project or local Supabase CLI stack; apply repository migrations in order 0001→0004; run `db/tests/supabase-local-http-integration.mjs`, SQL staging/negative/RLS/RPC tests and Security Advisor.
2. Compare production dump against the staged database; produce a diff report and resolve every mismatch.
3. Test rollback chain in a disposable clone: 0004→0003→0002→0001 using `db/rollback/`; verify no order data loss path is hidden and that Phase 2 tables/functions return to the pre-order state.
4. Back up production (`pg_dump` schema+data snapshot) and record restore procedure before any approved window.
5. Apply only through an approved change with owner sign-off; verify advisor warnings and smoke checks after apply.

## Explicitly not done

No production connection, no production migration, no data change, no secret change, no deployment. F16 stays **Blocked (not verified)** until the owner supplies the read-only dump/query output.
