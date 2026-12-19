# DAWQLY local verification and PR review — 2026-12-18

## Scope and safety

Baseline: `main` at `c96b0c01282222a0a8dc762568d9f81d7f0c1085`, matching the GitHub API result for `main` when inspected.

This round performed local code/test/documentation work only. It did **not** connect to or query Supabase Production, apply any hosted migration, deploy, publish, merge a pull request, enable checkout/payments, or create/change secrets or application data.

## GitHub state inspected read-only

- PR #12 [full audit](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/12): head `68d36d2be23dc3d274deded948690ad42b482288`; Open, mergeable/clean; not in `main`. CI: [CI](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50300482691), [SQL staging](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50300482710), both success.
- PR #13 [audit follow-up](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/13): head `8d4088c1e5e857d210fd59132295cb065f2bbb14`; Open, mergeable/clean; based on PR #12. CI: [CI](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50357580768), [SQL staging](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50357580662), [Supabase local HTTP](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50357580676), all success.
- PR #14 [CSP/security headers](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/14): head `582c36c5fbc898b16e9558b9be97c324af617fb0`; Open, mergeable/clean; based on PR #12. CI: [CI](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50354610996) — success.
- PR #15 [tablet navigation](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/15): head `8e56419d9737503be19d91b35d8b7ec511faebe0`; Open, mergeable/clean. CI: [CI](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50377548328) — success.

PR #11 remains open and contains the frontend checkout adapter/gate work. It is not wired into the UI on `main`. PR #9 is merged; merge commit `8bc42b09a7a08319be4b77c969d72319c0d240d7` is an ancestor of the baseline.

## Checks executed in this round

- `bash scripts/verify-checkout-local.sh`: **PASS**, exit 0. PostgreSQL 18.7, private Unix socket, no TCP listener; cluster stopped and removed afterward.
- `bash -n scripts/verify-checkout-local.sh`: **PASS**, exit 0.
- `bun run lint`: **PASS**, exit 0.
- `bun run test --maxWorkers=2`: **PASS**, exit 0: 3 test files, 20 tests.
- `oj typecheck -b --noEmit`: **PASS**, exit 0.
- Platform managed build log: **build OK** entries at 20:12:43Z and 20:12:46Z after the script/README edits.
- Python Playwright `/tmp/browser/main-demo-regression/check.py`: **PASS**, exit 0 on the final run: 6 desktop/mobile checks, no console or uncaught page errors.
- Focused PR #14 Vitest run in `/tmp/dawqly-pr14-unit`: **PASS**, exit 0: 1 file, 5 security-header tests.

## Disposable SQL evidence

Applied only these `main` files, in order:

1. `db/tests/local-auth-bootstrap.sql`
2. `db/migrations/20261217130527_dawqly_phase2_initial_schema.sql`
3. `db/migrations/20261217131000_secure_order_storage.sql`
4. `db/tests/secure-checkout-ci-smoke.sql`
5. `db/tests/secure-checkout-ci-integration.sql`
6. `db/tests/secure-checkout-ci-concurrency-seed.sql`

Observed results:

- Schema/RLS/RPC ACL smoke checks passed, including RLS enabled on orders/items, direct-write privilege denial, `SECURITY DEFINER`, empty `search_path`, and intended execute grants.
- Synthetic customer A/B and restaurant A/B RLS assertions passed.
- Authenticated `submit_order` created server-calculated totals and an item snapshot.
- Same-key retry returned the same order UUID; changed payload, cross-tenant item and zero quantity were rejected.
- Customer status transition and direct client writes were denied.
- Tenant A owner could accept its own order; backward transition and tenant B owner transition were rejected.
- Two parallel `psql` submissions with the same customer/request key returned UUID `0bc09871-f4b4-4ef9-bbc8-83b7429d2127` and created exactly one order row.
- No temporary PostgreSQL process remained after the run.

This proves only the listed `main` SQL in disposable PostgreSQL 18.7 with a mock auth-role shim. It does not prove the unmerged hardening migrations, real Supabase JWT behavior, PostgREST exposure, hosted Security Advisor results, production schema compatibility or production safety.

## Browser evidence

Playwright ran against the dev server at `http://localhost:8080`:

1. Arabic home rendered in RTL at 1280×1800.
2. English changed visible copy and LTR direction; switching back restored Arabic RTL.
3. A fictional restaurant menu opened, a modifier was selected, and the draft saved locally with the demo status message.
4. `/cart` displayed the local draft and explicit no-payment/no-real-order copy; clear-cart produced the empty state.
5. At 390×844, the mobile menu opened and navigated to `/restaurants`; the document had no horizontal overflow.
6. No browser console errors or uncaught page errors were recorded in the final run.

Confirmed `main` frontend gaps already addressed in open branches, but not merged here:

- Arabic cart displays the stored English modifier key (`No onion` in the exercised flow); PR #13 contains a localization fix.
- Customizer copy still says selections will not create a cart even though a local demo cart is created; PR #12 contains a copy fix.
- Cart quantity formatting/validation and multi-currency behavior have fixes in the open audit branches, not on `main`.
