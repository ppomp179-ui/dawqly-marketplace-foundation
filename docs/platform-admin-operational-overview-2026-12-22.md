# Platform-admin operational overview — 2026-12-22

## Scope

Adds the aggregate operational report required by blueprint Phase 4/6 for the
platform-admin dashboard: account, restaurant and order counters with no
personal data (no emails, phones, addresses, customer names or per-order rows).

## Database

- Migration `20261222130000_platform_admin_operational_overview.sql` adds
  `public.admin_operational_overview()`.
- `SECURITY DEFINER`, `STABLE`, empty `search_path`, executable only by
  `authenticated` (no PUBLIC, no `anon`).
- Requires an authenticated, non-anonymous permanent platform administrator;
  all other callers receive SQLSTATE `42501`.
- Returns one row: `generated_at`, account counters (`registered_users`,
  `guest_accounts`, `platform_admins`), restaurant counters (`restaurants_total`,
  `restaurants_published`, `restaurants_unpublished`,
  `restaurants_ready_to_publish` for unpublished restaurants that meet the
  branch/category/item readiness rule), and order counters (`orders_total`,
  `orders_pending`, `orders_in_progress`, `orders_completed`, `orders_cancelled`,
  `orders_last_24h`, `orders_delivery`, `orders_dine_in`).
- No monetary totals are aggregated, so multiple currencies cannot be mixed.
- Rollback `db/rollback/20261222130000_platform_admin_operational_overview.sql`
  drops only the function.

## Frontend

- `fetchPlatformAdminOperationalOverview` in `src/lib/platform-admin.ts`
  validates every counter as a non-negative integer and the timestamp as valid.
- `src/components/admin/platform-admin-overview.tsx` renders the bilingual
  aggregate cards in the platform-admin dashboard with loading/error states and
  a manual refresh control.
- No personal data is displayed.

## Tests and CI wiring

- New `db/tests/platform-admin-operational-overview.sql`: exact aggregate
  counters over synthetic data, non-admin denial, anonymous identity denial,
  missing-subject denial and `anon` denial.
- `security-definer-rpc-review.sql`: reviewed authenticated list now includes
  the new RPC; expected definer count 19 → 20; new negative checks.
- `secure-checkout-ci-acl-hardening.sql` (F22): new RPC added to the ACL matrix.
- `migration-ledger-alignment.sql`: expected ledger entries 24 → 25.
- Both `secure-checkout-staging.yml` and `supabase-local-http.yml` apply the
  migration and run the new SQL test; the staging workflow also verifies the
  rollback file.

## Boundaries

- Not applied to hosted Staging or Production. No deployment, no secrets.
- Counters are database aggregates only; they do not replace the operational
  monitoring/alerting still listed as future work.
