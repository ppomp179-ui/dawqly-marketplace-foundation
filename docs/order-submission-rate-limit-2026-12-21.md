# Order submission rate limit — 2026-12-21

**Status:** implemented and tested locally on disposable PostgreSQL 17.12. Not applied to hosted Staging or Production.

## Problem

The SECURITY DEFINER RPC review recorded a residual abuse gap: `submit_order` and `submit_dine_in_order` had no per-account rate limit in SQL. Any authenticated account (including an anonymous Auth guest) could create unlimited orders as fast as the API accepted requests. This allows order spam against restaurants and fills order storage.

## Change

Migration `db/migrations/20261221230000_order_submission_rate_limit.sql` adds a `BEFORE INSERT` trigger `orders_submission_rate_limit` on `public.orders` and a private trigger function `dawqly_private.enforce_order_submission_rate_limit()`:

| Limit        | Value     | Window             |
| ------------ | --------- | ------------------ |
| Short window | 5 orders  | Rolling 10 minutes |
| Daily window | 20 orders | Rolling 24 hours   |

Design notes:

- The trigger applies to every insert path, so `submit_order` and `submit_dine_in_order` share one counter. Delivery and dine-in orders created by the same `auth.uid()` count together.
- The account is taken from `auth.uid()` and must equal `NEW.customer_id`. Trusted backend writes without an Auth subject are not part of the client quota.
- `pg_advisory_xact_lock(hashtextextended(v_customer::text || ':order-submit', 0))` serializes client submissions per account so two parallel requests cannot both pass the count check at the cap boundary.
- Idempotent retries return the existing order inside the RPCs before any insert, so a retry is never blocked by the quota and creates no new row.
- Failed validation creates no order row and consumes no quota.
- Rejections raise `P0001` with a clear message: `Order rate limit reached (maximum 5 orders per 10 minutes)` or `Order rate limit reached (maximum 20 orders per 24 hours)`.
- The trigger function is `SECURITY INVOKER` in `dawqly_private`, sets `search_path = ''`, and has `EXECUTE` revoked from `PUBLIC`, `anon` and `authenticated`. It adds no new `SECURITY DEFINER` routine, so the 16-function SECURITY DEFINER inventory in PR #89 stays unchanged.
- No table, column, index, policy, grant on existing objects or existing order data changes.
- Forward-only migration with no rollback file, consistent with migrations `20261221180000` and later. Rolling back to an older definition would remove the abuse control.

## Files changed

- `db/migrations/20261221230000_order_submission_rate_limit.sql` (new).
- `db/tests/order-submission-rate-limit.sql` (new).
- `.github/workflows/secure-checkout-staging.yml` — applies the migration and runs the new test.
- `.github/workflows/supabase-local-http.yml` — stages the migration and runs the new test on local Supabase.
- `db/tests/migration-ledger-alignment.sql` — expects the 22nd migration entry.
- `README.md` — notes the pending 22nd migration.
- `docs/order-submission-rate-limit-2026-12-21.md` (this file).

## Verification (local, disposable PostgreSQL 17.12)

- Full 21-migration chain plus the new 22nd migration applied in workflow order on a fresh database: all pass.
- All existing SQL suites pass after the new migration (the PR #89 review test exists only in the separate PR #89 branch; it was also run against this database and passed, confirming the SECURITY DEFINER count stays 16).
- New `db/tests/order-submission-rate-limit.sql`: PASS. It covers:
  - 5 successful delivery/dine-in orders in the shared window, then both RPCs rejected with `P0001`;
  - idempotent retry of an existing key returns the original order while at the cap;
  - 6 failed validation attempts consume no quota, and a different account is not affected;
  - 19 seeded orders one hour old allow the 20th order and reject the 21st with the 24-hour message;
  - moving orders outside 24 hours resets the quota.
- Mutation check: dropping the trigger makes the new test fail on the sixth order; re-applying the migration restores PASS.
- Parallel check with two PostgreSQL sessions, 4 pre-existing orders and two different request keys: exactly one order succeeded and the other returned `P0001`; total orders stayed at 5. Fixture rows were removed afterwards.
- Test transactions roll back; the fixture check confirmed zero leftover rows.

## Residual risks and gates

- The quota is per Auth account. A caller who can create many anonymous Auth sessions can get a new quota per session. IP-level limiting and Turnstile enforcement remain edge/platform controls and are not part of this SQL change.
- Hosted Staging has not applied this migration. The hosted Staging ledger must be reconciled and the new SQL test re-run there before a Production rollout.
- Production must not receive this migration until the existing Production migration/backup/change-window gates are approved.
- No deployment, no Production access, no secrets, no live checkout or payment were used.
