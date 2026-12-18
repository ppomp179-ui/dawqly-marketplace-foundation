# DAWQLY local verification and PR review — 2026-12-18

## Scope and safety

Baseline: `main` at `c96b0c01282222a0a8dc762568d9f81d7f0c1085`, matching the GitHub API result for `main` when inspected.

This round performed local code/test/documentation work only. It did **not** connect to or query Supabase Production, apply any hosted migration, deploy, publish, merge a pull request, enable checkout/payments, or create/change secrets or application data. All SQL rows were synthetic and inserted only into a temporary local cluster.

A pre-existing generated-file diff in `src/routeTree.gen.ts` was left untouched and is not part of this work.

## GitHub state inspected read-only

| PR | Head SHA | State when inspected | CI evidence | Submitted reviews |
| --- | --- | --- | --- | --- |
| [#12 — full audit](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/12) | `68d36d2be23dc3d274deded948690ad42b482288` | Open, mergeable/clean; not in `main` | [CI](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50300482691), [SQL staging](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50300482710), both success | None |
| [#13 — audit follow-up](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/13) | `8d4088c1e5e857d210fd59132295cb065f2bbb14` | Open, mergeable/clean; based on PR #12 | [CI](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50357580768), [SQL staging](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50357580662), [Supabase local HTTP](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50357580676), all success | None |
| [#14 — CSP/security headers](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/14) | `582c36c5fbc898b16e9558b9be97c324af617fb0` | Open, mergeable/clean; based on PR #12 | [CI](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50354610996) — success | None |
| [#15 — tablet navigation](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/15) | `8e56419d9737503be19d91b35d8b7ec511faebe0` | Open, mergeable/clean | [CI](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50377548328) — success | None |

PR #11 remains open and contains the frontend checkout adapter/gate work. It is not wired into the UI on `main`. PR #9 is merged; merge commit `8bc42b09a7a08319be4b77c969d72319c0d240d7` is an ancestor of the baseline.

Green CI and a clean mergeable flag are not substitutes for human review or hosted staging approval.

## Checks executed in this round

| Check | Actual result |
| --- | --- |
| `bash scripts/verify-checkout-local.sh` | **PASS**, exit 0. PostgreSQL 18.7, private Unix socket, `listen_addresses=''`; cluster stopped and removed afterward. |
| `bash -n scripts/verify-checkout-local.sh` | **PASS**, exit 0. |
| `bun run lint` | **PASS**, exit 0. |
| `bun run test --maxWorkers=2` | **PASS**, exit 0: 3 test files, 20 tests. |
| `oj typecheck -b --noEmit` | **PASS**, exit 0. |
| Platform managed build log | **build OK** entries at 20:12:43Z and 20:12:46Z after the script/README edits. |
| Python Playwright `/tmp/browser/main-demo-regression/check.py` | **PASS**, exit 0 on the final run: 6 desktop/mobile checks, no console or uncaught page errors. |
| Focused PR #14 Vitest run in `/tmp/dawqly-pr14-unit` | **PASS**, exit 0: 1 file, 5 security-header tests. This tested the PR in isolation and did not merge it. |
| `curl -sS -D - -o /dev/null http://localhost:8080/` | Confirmed `main` returns 200 with no `Content-Security-Policy` or baseline hardening headers. |

Two initial browser-script attempts stopped on incorrect test locators (the restaurant link's accessible name and a substring inside a longer paragraph). The locators were corrected from the ARIA snapshots; the final complete run passed. These were test-script corrections, not application fixes.

## Disposable SQL evidence

The new script applied only these `main` files, in order:

1. `db/tests/local-auth-bootstrap.sql`
2. `db/migrations/202612160001_phase2_foundation.sql`
3. `db/migrations/202612170002_secure_order_storage.sql`
4. `db/tests/secure-checkout-ci-smoke.sql`
5. `db/tests/secure-checkout-ci-integration.sql`
6. `db/tests/secure-checkout-ci-concurrency-seed.sql`

Observed results:

- Schema/RLS/RPC ACL smoke checks passed, including RLS enabled on orders/items, direct-write privilege denial, `SECURITY DEFINER`, empty `search_path`, and intended execute grants.
- Synthetic customer A/B and restaurant A/B RLS assertions passed.
- Authenticated `submit_order` created server-calculated totals and an item snapshot.
- Same-key retry returned the same order UUID; changed payload, cross-tenant item and zero quantity were rejected.
- Customer status transition and direct client INSERT/UPDATE/DELETE were denied.
- Tenant A owner could accept its own order; backward transition and tenant B owner transition were rejected.
- Two parallel `psql` submissions with the same customer/request key returned UUID `0bc09871-f4b4-4ef9-bbc8-83b7429d2127` and created exactly one order row.
- No temporary PostgreSQL process remained after the run.

This proves only the listed `main` SQL in disposable PostgreSQL 18.7 with a mock auth-role shim. It does not prove the unmerged hardening migrations, real Supabase JWT behavior, PostgREST exposure, hosted Security Advisor results, production schema compatibility or production safety.

## Browser evidence

The final Playwright run exercised the actual dev server at `http://localhost:8080`:

1. Arabic home rendered with `dir="rtl"` at 1280×1800.
2. English changed visible copy and `dir="ltr"`; switching back restored Arabic RTL.
3. A fictional restaurant menu opened, a modifier was selected, and the draft saved locally with the demo status message.
4. `/cart` displayed the local draft and explicit no-payment/no-real-order copy; clear-cart produced the empty state.
5. At 390×844, the mobile menu opened and navigated to `/restaurants`; the document had no horizontal overflow.
6. No browser console errors or uncaught page errors were recorded in the final run.

Screenshots were reviewed from `/tmp/browser/main-demo-regression/screenshots/`; they are temporary evidence, not committed application assets.

Confirmed `main` frontend gaps already addressed in open branches, but not merged here:

- Arabic cart displays the stored English modifier key (`No onion` in the exercised flow); PR #13 contains a localization fix.
- Customizer copy still says selections will not create a cart even though a local demo cart is created; PR #12 contains a copy fix.
- Cart quantity formatting/validation and multi-currency behavior have fixes in the open audit branches, not on `main`.

## CSP / security-header review

`main` currently has no explicit CSP or baseline browser security headers; the local response-header check above confirmed this.

For PR #14 only:

- Its five unit tests were executed locally in an isolated temporary directory and passed.
- GitHub CI passed on head `582c36c`.
- The proposed production CSP keeps `script-src 'unsafe-inline'` for TanStack Start hydration; it blocks eval in production, but it is not a nonce-based strict script policy.
- `frame-ancestors 'none'` and `X-Frame-Options: DENY` prohibit embedding. Compatibility with Lovable's embedded preview must be tested before approval rather than assumed.
- Unit tests do not prove the final Cloudflare worker response or static `_headers` behavior. A built preview/deployment response check remains necessary when publishing is separately approved.

No CSP code from PR #14 was copied into `main` in this round.

## Remaining frontend/staging gates

1. Obtain human reviews for PRs #12, #13, #14 and #15; do not infer approval from green CI.
2. Review and merge the approved audit chain in its intended dependency order, then rerun the exact resulting candidate.
3. Run real Supabase Auth JWT/PostgREST tests on the exact merged candidate. PR #13's green workflow is evidence for its head only, not for `main`.
4. Reconcile the repository migration history with a read-only production schema dump before any production plan. No production access was attempted here.
5. Run the hosted Supabase Security Advisor on the exact staged chain and review the existing definer-function warnings explicitly.
6. Verify CSP framing, worker/static responses and all application assets on the actual preview hosting target.
7. Keep frontend checkout disabled until the checkout adapter, customer flow, server validation, retries and end-to-end tenant isolation are reviewed together.

No task in this list is marked complete by this report.
