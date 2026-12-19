# Production schema comparison plan (schema-only) — 2026-12-18

Status: **read-only extraction executed; reconciliation partially complete (2026-12-19)**. Production (`ryilcsjaeykbtkcdmncr`) was queried using explicit `BEGIN TRANSACTION READ ONLY` / `ROLLBACK` catalog queries. No schema, data, grants, policies, migration history or settings were changed. The table/column and core-object comparison is summarized below; migration-history reconciliation and full expression/body diffs remain open.

## Known differences from repository history

Production migration history (queried read-only on 2026-12-19):

- `20261217130527` — `dawqly_phase2_initial_schema`
- `20261217130942` — `dawqly_currency_fk_index`

Repository migrations awaiting comparison:

- `db/migrations/202612160001_phase2_foundation.sql` — review copy of the Phase 2 catalog foundation.
- `db/migrations/202612170002_secure_order_storage.sql` — orders, order_items, submit_order, transition RPC, RLS and revokes.
- `db/migrations/202612170003_harden_checkout_and_currency.sql` — NULL validation, currency-change guard, order hardening.
- `db/migrations/202612180004_harden_function_acl.sql` — explicit function EXECUTE/SELECT revokes and search_path hardening.
- `db/migrations/202612190005_least_privilege_public_acl.sql` — F22 least-privilege current/default ACL hardening (PR #24).
- `db/migrations/202612190006_reconcile_restaurant_currency_fk_index.sql` — idempotent representation of the existing Production currency lookup index (PR #27).
- Rollbacks: `db/rollback/202612160001_phase2_foundation.sql`, `202612170002_secure_order_storage.sql`, `202612170003_harden_checkout_and_currency.sql`, `202612180004_harden_function_acl.sql` (intentional no-op), `202612190005_least_privilege_public_acl.sql` (intentional no-op) and `202612190006_reconcile_restaurant_currency_fk_index.sql` (intentional no-op to preserve a pre-existing managed index).

The repository apply chain was reversed in a disposable PostgreSQL 19 database on 2026-12-19. After the full reverse chain (`0004` then `0003` then `0002` then `0001`), the database had no tables, types, functions, policies, grants or `dawqly_private` schema left in the application scope; only the `public` schema and the disposable `auth` shim remained. Rollbacks must always run in strict reverse order. A partial rollback that skips `0003` leaves an older `submit_order` and trigger body that no longer matches the dropped order tables.

Because repository migration IDs differ from production IDs, do not run `supabase db push` or any migration tool against production until the owner reconciles history. Treat `202612160001` and `202612170003` as **review-only** until a diff proves production matches or until the difference is deliberately applied through a new reviewed migration.

## Read-only Production comparison — executed 2026-12-19

The following observations came from catalog-only queries inside explicit read-only transactions. No production migration or write was executed.

### Foundation schema shape

- Production `public` contains **16 tables**, all with RLS enabled. The repository foundation migration (`202612160001_phase2_foundation.sql`) declares the same 16 table names.
- Production has **125 columns** across those tables. A parser that handles SQL comments and comma-separated definitions compared table/column names and data types in the repository foundation migration: **125/125 columns matched**, with no missing columns, extra columns, or type mismatches.
- Production has **72 constraints**. Constraint counts by table and type (primary key, foreign key, unique and check) match the repository foundation migration.
- Production has **60 RLS policies**; policy names match the 60 declarations in the foundation migration.
- Production has **27 non-internal triggers**; trigger names match the 27 declarations in the foundation migration.
- Production has **10 application functions** in `public` and `dawqly_private`; function names and identity signatures match the 10 functions in the foundation migration. Catalog inspection showed empty `search_path` settings on these functions.
- Function body comparison: 8/10 foundation function bodies are byte-for-byte identical after extraction. The remaining `validate_money` and `set_restaurant_member` definitions differ only by comments and whitespace; after stripping SQL comments and whitespace their executable bodies are identical. All 10 function signatures match, and inspected application functions have empty `search_path` settings.
- Policy comparison: all 60 names, commands, roles, USING expressions and WITH CHECK expressions are captured in a normalized PostgreSQL catalog snapshot.
- Trigger comparison: all 27 trigger names and full `pg_get_triggerdef` definitions are captured in the snapshot.
- Constraint comparison: all 72 constraint names, types, validation flags and `pg_get_constraintdef` definitions are captured in the snapshot.
- Function comparison: all 10 signatures, owner, language, `SECURITY DEFINER`, `proconfig` and normalized bodies (comments/whitespace removed) are captured in the snapshot.
- **Automated semantic/catalog parity proof:** PR #27 adds `db/tests/production-foundation-catalog-snapshot.sql` and runs it against a disposable PostgreSQL 17 database immediately after applying only foundation migration 0001 plus index reconciliation 0006. The test compares the complete normalized catalog snapshot and passed on PR #27 head `45ed7ad`: [run 50519707142](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50519707142), with the log line `F16 Production foundation catalog snapshot matched exactly`.
- This establishes exact catalog parity for the foundation state at the tested PostgreSQL version. It is not a proof of migration-history parity, live service behavior, or hosted Auth configuration.

### Confirmed differences

1. **Currency lookup index:** Production has 52 public indexes, while the repository foundation migration accounts for 51 (21 explicit indexes plus indexes from primary-key/unique constraints). The additional Production index is `restaurants_currency_code_lookup` on `public.restaurants(currency_code)`. It matches the Production history entry `dawqly_currency_fk_index`, but no equivalent migration file existed in the repository at extraction time. PR #27 now proposes an idempotent repository migration and a smoke assertion for this index; its CI is pending at this document revision.
2. **Orders and checkout:** Production does not have `public.orders` or `public.order_items`, and does not have `public.submit_order(...)` or `public.transition_order_status(...)`. The repository secure order storage migration (`202612170002_secure_order_storage.sql`) introduces those objects. Thus the secure checkout layer is not installed in Production.
3. **Migration identifiers:** Production records `20261217130527` and `20261217130942`, while repository files use different IDs/names (`202612160001_phase2_foundation`, `202612170002_secure_order_storage`, and later review migrations). This mismatch is a hard stop for `supabase db push` until the historical baseline is reconciled.
4. **Current ACL posture:** Production has 16 public tables with RLS enabled, but effective table ACLs still show table-level DML grants for `anon` and `authenticated`. F22's least-privilege migration is in PR #24 and is not applied to Production. The Supabase Security Advisor also reports two authenticated-executable `SECURITY DEFINER` functions (`create_restaurant` and `set_restaurant_member`). Their current catalog settings show empty `search_path`; local Auth/PostgREST tests now exercise their authorization boundaries, but hosted Production findings remain open until an approved migration is applied.

### Current reconciliation status

- Foundation table/column names and types: **matched**.
- Foundation function bodies: **8/10 exact; the other 2 are comment/whitespace-only differences with identical executable text after normalization**.
- Policy expressions and trigger definitions: **not yet semantically certified**; PostgreSQL deparse normalization needs an AST/semantic comparison.
- Foundation constraint counts/types, policy names, trigger names and function names/signatures: **matched at catalog-shape level**; full expression/body comparison is still open.
- Currency lookup index: **one repository gap identified**; PR #27 adds the index migration and smoke test, pending CI.
- Orders, order_items and secure checkout RPCs: **absent from Production by design/current state**; no production migration approved.
- Production migration history: **unreconciled**. Do not run `supabase db push` or apply any migration to Production from this report.
## Read-only extraction and evidence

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

The read-only query file's guard was tested on disposable PostgreSQL 19 with the repository schema. Separately, the Production catalog queries on 2026-12-19 ran inside explicit read-only transactions and ended with `ROLLBACK`; they returned schema metadata only. No deliberate write attempt was made against Production.

Store the dump outside the repository; do not commit connection strings, keys, row data or customer data.

## Comparison checklist

1. Tables and columns: the actual Production foundation tables are `restaurants`, `profiles`, `user_roles`, `restaurant_memberships`, `branches`, `categories`, `menu_items`, `ingredients`, `modifier_groups`, `modifier_options`, `menu_item_ingredients`, `menu_item_modifier_groups`, `business_hours`, `delivery_zones`, `audit_events`, and `currencies`; `orders` / `order_items` are absent from Production.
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

- **Do not apply any repository migration to Production yet.** Although the foundation shape now matches for tables/columns and core object counts, exact policy/constraint/trigger/function definitions and migration-history mapping are not fully reconciled.
- `202612170002_secure_order_storage.sql` and `202612170003_harden_checkout_and_currency.sql` remain review-only. They add checkout objects absent from Production and require hosted or equivalent staging proof plus a separately approved rollout.
- `202612180004_harden_function_acl.sql` and `202612190005_least_privilege_public_acl.sql` remain review-only security changes. F22 has passed disposable PostgreSQL and local Supabase tests, but no Production application is authorized.
- `202612190006_reconcile_restaurant_currency_fk_index.sql` represents the existing Production currency lookup index in repository migrations. Its `CREATE INDEX IF NOT EXISTS` and smoke assertion passed in PostgreSQL staging and the local Supabase stack on PR #27.

## Staging and rollback plan (do not execute on production)

1. Use a free/local Supabase CLI stack; apply repository migrations in order 0001→0006; run `db/tests/supabase-local-http-integration.mjs`, SQL staging/negative/RLS/RPC/ACL/currency-index tests and Security Advisor.
2. Compare production dump against the staged database; produce a diff report and resolve every mismatch.
3. Test rollback chain in a disposable clone: 0006→0005→0004→0003→0002→0001 using `db/rollback/`; verify no order data loss path is hidden and that Phase 2 tables/functions return to the pre-order state.
4. Back up production (`pg_dump` schema+data snapshot) and record restore procedure before any approved window.
5. Apply only through an approved change with owner sign-off; verify advisor warnings and smoke checks after apply.

## Explicitly not done

No Production data or schema change, no Production migration, no grant/policy/setting change, no secret change, and no deployment. F16 foundation catalog parity is now **automatically verified** by PR #27's exact snapshot test, but **Production migration application remains BLOCKED** because the Production ledger versions (`20261217130527`, `20261217130942`) do not match repository migration IDs. Checkout migrations are not installed in Production; hosted staging, backups, and separate owner authorization remain required.
