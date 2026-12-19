# DAWQLY execution roadmap — status 2026-12-18

## Phase 0–1 — architecture and visual marketplace foundation

- [x] Document the free-first architecture and backend approval gates
- [x] Build bilingual Arabic/English localized shell, sample catalog, homepage, restaurant listing, menu details and explainer routes
- [x] Add routing/data tests and validate app behavior
- [x] Review desktop/mobile RTL/LTR layouts and core UI actions
- [x] Keep public deployment separate from production backend activation

## Phase 2 — Supabase catalog foundation

- [x] Create tenant-safe catalog, memberships, profiles and audit schema/rollback
- [x] Record the earlier approved catalog foundation migrations applied outside this local audit
- [x] Add currency lookup/index migration
- [x] Record the earlier production schema, FK/unique constraint and role-check helper inspection
- [ ] Run catalog RLS/tenant-isolation tests with synthetic identities in disposable Supabase staging
- [ ] Complete hosted Supabase security advisor review and document the production rollback procedure

## Phase 2A — frontend cart draft

- [x] Add typed cart domain and unit tests
- [x] Connect menu customizer to cart draft storage
- [x] Add bilingual cart route, item quantity/removal/clear controls and subtotal summary
- [x] Persist only a browser-local demo cart; revalidate line references against sample catalog
- [x] Clearly label the cart as a demo: no real checkout, restaurant notification or payment
- [x] Validate `main` with GitHub Actions Typecheck, Lint, Test and Build

## Phase 3 — secure order backend (`main`; production unchanged by this audit)

- [x] Draft tenant-linked orders and order-item snapshots with RLS
- [x] Add server-side `submit_order` RPC: authenticated caller, tenant/branch/zone/catalog validation, option group limits, catalog row locks and server-calculated totals
- [x] Add checkout request-key idempotency for retry/concurrent submission protection
- [x] Add role-gated order status transition RPC and explicit status lifecycle
- [x] Correct SQL function dollar-quote delimiter and add staging test plan
- [x] Merge PR #9 after its recorded PostgreSQL 17 CI run; merge commit `8bc42b09a7a08319be4b77c969d72319c0d240d7`
- [x] Re-run `main` schema/ACL smoke, synthetic RLS/RPC integration and two-client concurrent idempotency checks on disposable PostgreSQL 18.7 with no TCP listener
- [x] Add `scripts/verify-checkout-local.sh` for repeatable isolated local verification and automatic cleanup
- [x] Add hardening migration `db/migrations/20261217131100_harden_checkout_and_currency.sql` (explicit NULL customer checks; currency change blocked while orders exist)
- [x] Add reverse migrations in `db/rollback/` for the secure order storage and hardening migrations
- [x] Add disposable PostgreSQL negative, tenant-isolation, catalog-policy, money-precision and status-lifecycle tests in `db/tests/secure-checkout-ci-negative.sql`
- [ ] Execute the complete hardened migration chain in disposable Supabase staging and verify real JWT/PostgREST behavior on the exact candidate for merge
- [ ] Merge the expanded negative test matrix, rollback chain and catalog-race coverage from the reviewed audit branch after human approval
- [ ] Run the hosted Supabase security advisor on the exact staged migration chain
- [ ] Apply any order migration to production only after schema reconciliation, successful staging tests, human approval and a verified rollback/backup plan

### Audit follow-up 2 (branch feature/freebuff-audit-followup, based on 68d36d2)

- [x] Added real local Auth, PostgREST and RPC HTTP integration test `db/tests/supabase-local-http-integration.mjs` (real GoTrue JWTs, real PostgREST RPC/REST, disposable PostgreSQL; 64 assertions locally)
- [x] Added free GitHub Actions workflow `.github/workflows/supabase-local-http.yml` using the pinned Supabase CLI 3.7.0 local Docker stack and all three migrations
- [x] GitHub Actions on `4420d93`: CI, SQL staging and Supabase local HTTP integration all passed
- [x] Reviewed PR #2 and PR #11 read-only; recorded conflicts, cleanup, merge order and owner decisions in `docs/audit-followup-2026-12-18.md`
- [x] Ran a headless Chromium review of the ordering flow (desktop and mobile, Arabic RTL and English LTR) and fixed Arabic cart modifier localization
- [x] Added review-only function ACL and search_path hardening migration `db/migrations/20261217131200_harden_function_acl.sql`, its rollback and `db/tests/secure-checkout-ci-function-acl.sql` (not applied to production)
- [x] Reviewed the two Production Security Advisor warnings (`create_restaurant`, `set_restaurant_member`): grants are functionally required, search_path fixed and PUBLIC/anon revoked; residual abuse risk documented
- [ ] Production schema comparison (F16) — blocked: no read-only production access or schema dump is available
- [ ] Security headers/CSP (F20) and multi-currency cart display rule (F21) remain open
- [ ] Owner decisions: public env variable name, PR #2/#11 cleanup permission, F16 schema dump, F20 headers policy, F21 currency rule and merge approval

## Phase 4 — real checkout and restaurant operations

- [ ] Add authenticated customer profile/address flow and checkout form
- [ ] Connect frontend to `submit_order` RPC with a per-intent UUID request key
- [ ] Add customer order history/status view and restaurant-side order queue
- [ ] Connect order state transitions to a secure restaurant dashboard
- [ ] Add notifications only after order data and role controls are verified
- [ ] Test delivery fee/minimum order, currency precision, retries and tenant separation end-to-end

## Phase 5 — release hardening

- [ ] Review and test PR #14 CSP/security headers in an embedded Lovable preview and on the actual hosting target before merge; `main` currently sends no CSP
- [ ] Set production secrets only in approved server-side hosting environments; never bundle service-role credentials
- [ ] Add abuse controls, privacy/data retention policy and monitoring
- [ ] Complete accessibility, tablet/mobile browser and weak-network testing
- [ ] Confirm deployment/preview URLs, operational owner and support procedure
- [ ] Final production launch gate: CI green, staging SQL/HTTP tests green, security review, rollback and backup checks

## Open GitHub review state (read-only API inspection; none merged here)

- PR #12 `68d36d2be23dc3d274deded948690ad42b482288`: audit fixes and expanded SQL tests; open, mergeable, CI and PostgreSQL staging green, no submitted reviews.
- PR #13 `8d4088c1e5e857d210fd59132295cb065f2bbb14`: real local Supabase Auth/PostgREST HTTP test workflow and follow-up fixes; open, mergeable, all three workflows green, no submitted reviews.
- PR #14 `582c36c5fbc898b16e9558b9be97c324af617fb0`: CSP/security headers based on PR #12; open, mergeable, CI green, no submitted reviews. Five focused tests were also run locally in an isolated temporary directory.
- PR #15 `8e56419d9737503be19d91b35d8b7ec511faebe0`: tablet navigation fix; open, mergeable, CI green, no submitted reviews.
- PR #11 remains the unmerged frontend checkout adapter/gate work. The UI on `main` is not connected to it.

## Verified environment and evidence boundaries

- Local baseline: `main` at `c96b0c01282222a0a8dc762568d9f81d7f0c1085`; GitHub `main` matched that SHA when inspected.
- `main` CI: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50142940264 — success.
- Latest local commands, browser results and PR-specific evidence: `docs/local-verification-2026-12-18.md`.
- Earlier production history and health statements come from `docs/secure-order-ci-verification.md`; production was not contacted or re-queried during this audit.
- No order/checkout migration was applied by this audit. No deployment, publish, PR merge, secret change or live checkout activation occurred.


## Production migration ledger alignment (2026-12-19)

- [x] Align the foundation migration filename with the existing Production ledger entry `20261217130527_dawqly_phase2_initial_schema`.
- [x] Align the currency foreign-key index migration with the existing Production ledger entry `20261217130942_dawqly_currency_fk_index`.
- [x] Place future migrations after the Production baseline: secure orders `20261217131000`, checkout hardening `20261217131100`, function ACL `20261217131200`, and least-privilege ACL `20261217131300`.
- [x] Align rollback filenames and both disposable CI workflows with the same order.
- [x] Add `db/tests/migration-ledger-alignment.sql` to verify the exact six Supabase migration entries after a clean local reset and reject legacy version duplicates.
- [ ] Do not run `supabase db push` against Production until the exact live ledger is re-read, the owner approves the migration window, a Production backup/export is verified, and hosted staging is green. This change changes repository filenames only; it does not modify Production.
