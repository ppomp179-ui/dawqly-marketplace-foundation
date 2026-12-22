# DAWQLY — SECURITY DEFINER RPC review

**Review date:** 2026-12-21  
**Base commit reviewed:** `b054cc7df7ae74660d2acc0186b3bc1a5acc9731` (`main`, after PR #87)  
**Migration baseline:** the 22 migration files in `db/migrations/`  
**Database used:** disposable PostgreSQL 17.12 (same apply order and tests as `.github/workflows/secure-checkout-staging.yml`)  
**Production access:** none. No Production or hosted Staging setting was changed.

## 1. Purpose

The Staging Security Advisor reports seven `SECURITY DEFINER` RPCs that the
`authenticated` database role can execute. This review records, function by
function, why each grant is required, which checks run inside the function, and
which negative tests prove unauthorized callers are denied. It also checks the
private helper and trigger routines, which must not be directly executable by
client roles.

No SQL migration is added by this review. The finding is that the current
definitions match the intended authorization model, and that the Advisor
warnings are accepted exceptions that must stay visible.

## 2. Method

1. Read every migration that creates or replaces a `SECURITY DEFINER` function
   in `public` and `dawqly_private`.
2. Queried `pg_proc`, `pg_namespace` and `pg_acl` metadata for all `SECURITY DEFINER`
   routines: owner, `proconfig` (`search_path`), `PUBLIC` ACL entries, and
   `has_function_privilege` for `anon` and `authenticated`.
3. Applied the complete migration chain to a fresh disposable PostgreSQL 17.12
   database and ran every existing SQL test.
4. Added `db/tests/security-definer-rpc-review.sql` and wired it into
   `.github/workflows/secure-checkout-staging.yml`.

## 3. Catalog invariants (16 SECURITY DEFINER routines)

The test asserts all of these on every run:

- 16 `SECURITY DEFINER` routines exist in `public` and `dawqly_private`.
- Every one sets `search_path = ""`.
- No routine is owned by `anon` or `authenticated`.
- No routine grants `EXECUTE` to `PUBLIC` or `anon`.
- Only 9 routines grant `EXECUTE` to `authenticated`: the 7 RPCs below plus the
  two private RLS helpers `dawqly_private.has_restaurant_role` and
  `dawqly_private.is_platform_admin`.
- The other 7 private routines (audit triggers, profile trigger, publication
  guard trigger and validator, money/timezone validators, restaurant guard) have
  no client `EXECUTE` grant.

The two private helpers return role membership for `auth.uid()` only. They are
safe to expose to `authenticated` because RLS policies run as the calling role
and call them. They are revoked from `PUBLIC` and `anon`.

## 4. Function-by-function review

| RPC (authenticated entrypoint)                                             | Why `SECURITY DEFINER` is required                                                                                     | Identity and authorization checks                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Negative coverage                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public.create_restaurant(p_slug, p_name_ar, p_name_en, p_currency_code)`  | `authenticated` has no direct `INSERT` on `restaurants` or `restaurant_memberships`; the RPC creates both atomically.  | Requires `auth.uid()`; rejects anonymous Auth identities (`auth.jwt()->>'is_anonymous'`); takes a transaction advisory lock per user; caps owner-created restaurants at 3 per rolling 24 hours; derives owner id from `auth.uid()`, never from an argument; creates an unpublished restaurant.                                                                                                                                                                                    | `secure-checkout-ci-definer-rpc.sql`, `anonymous-auth-privilege-boundary.sql`, `restaurant-creation-rate-limit-rollback.sql`, and the new review test: `anon` role, missing subject, anonymous Auth identity, and direct table writes are denied. |
| `public.set_restaurant_member(p_restaurant_id, p_user_id, p_role)`         | Same table-write restriction on `restaurant_memberships`.                                                              | Requires `auth.uid()`; rejects anonymous caller; rejects assigning membership to an anonymous Auth user; locks the restaurant row `FOR UPDATE`; requires caller role `owner` via `has_restaurant_role`; rejects assigning or changing an `owner` membership; scopes writes to `p_restaurant_id`.                                                                                                                                                                                  | Definer RPC test and review test: outsider, editor self-promotion, owner granting owner, owner demotion/removal, cross-tenant management, anonymous caller, missing subject, and anonymous target are denied.                                     |
| `public.submit_order(...)`                                                 | Writes `orders` and `order_items` with immutable snapshots while customers have no direct write grant.                 | Requires `auth.uid()`; anonymous Auth identities are allowed on purpose (gated guest checkout); serializes retries by `(customer, request_key)` advisory lock; locks restaurant/branch/zone/catalog rows; validates tenant match, published/available catalogue, option and ingredient rules; calculates all prices, delivery fee and totals server-side; stores request fingerprint for idempotent retries with the same payload and rejects key reuse with a different payload. | Secure checkout negative/integration/concurrency tests and review test: `anon` role, missing subject, cross-tenant delivery zone, and user-supplied prices are rejected or ignored.                                                               |
| `public.submit_dine_in_order(...)`                                         | Same order-writing boundary for dine-in orders.                                                                        | Requires `auth.uid()` (guest allowed); serializes retries; requires the branch to have `accepts_dine_in = true`; stores no delivery zone/address and zero delivery fee; validates items and calculates totals server-side.                                                                                                                                                                                                                                                        | Dine-in test and review test: `anon` role, missing subject, branch with dine-in disabled, cross-tenant identifiers, and malformed carts are rejected; idempotent retry returns the same order.                                                    |
| `public.transition_order_status(p_order_id, p_next_status)`                | Updates `orders.status` while customers have no direct write grant and only owners/managers may advance the lifecycle. | Requires `auth.uid()`; rejects anonymous Auth identities; locks the order row; requires caller role `owner` or `manager` in the order's restaurant; permits only the delivery or dine-in state machine transitions for the order's `fulfillment_type`.                                                                                                                                                                                                                            | Negative, anonymous boundary, dine-in, and review tests: customer on own order, editor, owner of another tenant, anonymous caller, missing subject, and invalid state jumps are denied.                                                           |
| `public.admin_list_restaurants(p_status, p_search, p_limit, p_offset)`     | Reads all restaurants and readiness counts across tenants for platform administrators.                                 | Requires `dawqly_private.is_platform_admin()` (row in `user_roles` with role `admin` for `auth.uid()`); validates status filter, pagination bounds and search length; returns only explicit columns.                                                                                                                                                                                                                                                                              | Platform-admin moderation test and review test: non-admin, anonymous Auth identity, and `anon` role are denied; invalid filters are rejected.                                                                                                     |
| `public.admin_set_restaurant_publication(p_restaurant_id, p_is_published)` | Updates publication across tenants for platform administrators, with the audit trigger recording the actor.            | Requires `is_platform_admin()`; rejects NULL arguments; publishing requires at least one published branch, one published category, and one published+available item in a published category; missing restaurant raises `P0002`.                                                                                                                                                                                                                                                   | Platform-admin moderation test and review test: non-admin, anonymous Auth identity, and `anon` role are denied; incomplete restaurants cannot be published.                                                                                       |

## 5. Accepted exceptions and residual risk

- **Authenticated `EXECUTE` on these 7 RPCs is deliberate.** Revoking it would
  break the documented API entrypoints. The warnings from the Supabase Security
  Advisor should stay visible and must not be suppressed.
- **`submit_order` and `submit_dine_in_order` accept anonymous Auth identities.**
  This is the guest-checkout design. PR #90 adds a database-level shared quota of
  five successful orders per rolling 10 minutes and 20 per rolling 24 hours for
  each Auth account, including anonymous Auth users. This does not stop a caller
  from creating multiple anonymous Auth identities; IP/device-level abuse
  controls, Turnstile enforcement and monitoring remain necessary before public
  activation.
- **`create_restaurant` quota** counts owner memberships created in the last
  24 hours under an advisory lock, so concurrent calls cannot exceed 3. The
  quota limits creation, not later catalogue operations.
- **Platform administrators are bootstrap-managed.** No client role can write
  `user_roles`; admin rows must be inserted by an owner with direct database
  access. This is the intended bootstrap model.
- **Hosted verification is still required.** The catalog and behavior checks in
  this review ran on disposable PostgreSQL 17.12. The same test file must be run
  against hosted `DAWQLY-Staging` by an owner with database access. The Advisor
  warning state must be re-read there after that run.

## 6. Verification evidence (local, disposable PostgreSQL 17.12)

- Fresh database, the 22 repository migrations applied in workflow order: all
  apply cleanly.
- Existing 11 SQL suites in the staging workflow: all pass.
- New `db/tests/security-definer-rpc-review.sql`: PASS
  (`SECURITY DEFINER function-by-function review checks passed`).
- Mutation check: temporarily granting `EXECUTE` on
  `admin_list_restaurants` to `anon` made the new test fail with
  `SECURITY DEFINER public.admin_list_restaurants must not be executable by
anon`; after revoking the grant the test passed again.
- `bun run typecheck`, `bun run lint`, `bun run test` (34 files, 256 tests) and
  `bun run build` were run on the unchanged base commit and passed.

## 7. Conclusion

No authorization defect was found in the seven reviewed RPCs. The repository
now has an automated invariant test for every `SECURITY DEFINER` routine and a
negative authorization test for each reviewed entrypoint. Status: **accepted
exception, pending hosted Staging re-run by the owner**.
