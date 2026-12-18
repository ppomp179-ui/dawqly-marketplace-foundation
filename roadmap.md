# DAWQLY execution roadmap — status 2026-12-17

## Phase 0–1 — architecture and visual marketplace foundation

- [x] Document the free-first architecture and backend approval gates
- [x] Build bilingual Arabic/English localized shell, sample catalog, homepage, restaurant listing, menu details and explainer routes
- [x] Add routing/data tests and validate app behavior
- [x] Review desktop/mobile RTL/LTR layouts and core UI actions
- [x] Keep public deployment separate from production backend activation

## Phase 2 — Supabase catalog foundation

- [x] Create tenant-safe catalog, memberships, profiles and audit schema/rollback
- [x] Apply approved catalog foundation migrations to DAWQLY production Supabase
- [x] Add currency lookup/index migration
- [x] Inspect production schema, FK/unique constraints and role-check helper metadata
- [ ] Run catalog RLS/tenant-isolation tests with synthetic identities in disposable staging
- [ ] Complete security advisor review and document the production rollback procedure

## Phase 2A — frontend cart draft

- [x] Add typed cart domain and unit tests
- [x] Connect menu customizer to cart draft storage
- [x] Add bilingual cart route, item quantity/removal/clear controls and subtotal summary
- [x] Persist only a browser-local demo cart; revalidate line references against sample catalog
- [x] Clearly label the cart as a demo: no real checkout, restaurant notification or payment
- [x] Validate main branch with GitHub Actions Typecheck, Lint, Test and Build

## Phase 3 — secure order backend (merged to main; production unchanged)

- [x] Draft tenant-linked orders and order-item snapshots with RLS
- [x] Add server-side submit_order RPC: authenticated caller, tenant/branch/zone/catalog validation, option group limits, catalog row locks and server-calculated totals
- [x] Add checkout request-key idempotency for retry/concurrent submission protection
- [x] Add role-gated order status transition RPC and explicit status lifecycle
- [x] Correct SQL function dollar-quote delimiter and add staging test plan
- [ ] Execute migration in a disposable Supabase staging branch and verify SQL behavior
- [ ] Run positive/negative checkout tests, RLS isolation matrix and concurrent idempotency tests in a Supabase staging branch
- [ ] Inspect function ACL/search_path and run Supabase security advisor
- [x] PR #9 merged into main (merge commit 8bc42b0); production unchanged
- [ ] Apply migration to production only after review, successful staging tests and rollback plan

### Audit follow-up (branch feature/freebuff-full-audit, not merged yet)

- Added disposable PostgreSQL negative, tenant-isolation, catalog-policy, money-precision and status-lifecycle tests in `db/tests/secure-checkout-ci-negative.sql`
- Added hardening migration `db/migrations/202612170003_harden_checkout_and_currency.sql` (NULL customer validation, currency change blocked while orders exist)
- Added reverse migrations in `db/rollback/` for the secure order storage and hardening migrations

### Audit follow-up 2 (branch feature/freebuff-audit-followup, based on 68d36d2)

- [x] Added real local Auth, PostgREST and RPC HTTP integration test `db/tests/supabase-local-http-integration.mjs` (real GoTrue JWTs, real PostgREST RPC/REST, disposable PostgreSQL; 64 assertions locally)
- [x] Added free GitHub Actions workflow `.github/workflows/supabase-local-http.yml` using the pinned Supabase CLI 3.7.0 local Docker stack and all three migrations
- [x] GitHub Actions on `4420d93`: CI, SQL staging and Supabase local HTTP integration all passed
- [x] Reviewed PR #2 and PR #11 read-only; recorded conflicts, cleanup, merge order and owner decisions in `docs/audit-followup-2026-12-18.md`
- [x] Ran a headless Chromium review of the ordering flow (desktop and mobile, Arabic RTL and English LTR) and fixed Arabic cart modifier localization
- [x] Added review-only function ACL and search_path hardening migration `db/migrations/202612180004_harden_function_acl.sql`, its rollback and `db/tests/secure-checkout-ci-function-acl.sql` (not applied to production)
- [x] Reviewed the two Production Security Advisor warnings (`create_restaurant`, `set_restaurant_member`): grants are functionally required, search_path fixed and PUBLIC/anon revoked; residual abuse risk documented
- [ ] Production schema comparison (F16) — blocked: no read-only production access or schema dump is available
- [ ] Security headers/CSP (F20) and multi-currency cart display rule (F21) remain open
- [ ] Owner decisions: public env variable name, PR #2/#11 cleanup permission, F16 schema dump, F20 headers policy, F21 currency rule and merge approval

## Phase 4 — real checkout and restaurant operations

- [ ] Add authenticated customer profile/address flow and checkout form
- [ ] Connect frontend to submit_order RPC with per-intent UUID request key
- [ ] Add customer order history/status view and restaurant-side order queue
- [ ] Connect order state transitions to a secure restaurant dashboard
- [ ] Add notifications only after order data and role controls are verified
- [ ] Test delivery fee/minimum order, currency precision, retries and tenant separation end-to-end

## Phase 5 — release hardening

- [ ] Set production secrets only in server-side Supabase/Vercel environment; never bundle service-role credentials
- [ ] Add rate limits, abuse controls, privacy/data retention policy and monitoring
- [ ] Complete accessibility, mobile browser and weak-network testing
- [ ] Confirm deployment/preview URLs, operational owner and support procedure
- [ ] Final production launch gate: CI green, staging SQL tests green, security review, rollback and backup checks

## Verified environment

- Repository: ppomp179-ui/dawqly-marketplace-foundation
- Production Supabase: ryilcsjaeykbtkcdmncr (active/healthy)
- Applied production migrations: 20261217130527 dawqly_phase2_initial_schema, 20261217130942 dawqly_currency_fk_index
- No order/checkout migration has been applied to production.
- Secure checkout SQL is merged into main (PR #9, merge commit `8bc42b09a7a08319be4b77c969d72319c0d240d7`) but is not applied to a Supabase staging branch or to production.
- Local disposable PostgreSQL test harness passes the foundation, secure order, hardening, smoke, integration and negative SQL checks. GitHub Actions runs the same files in a disposable PostgreSQL 17 container.
- A Supabase development branch was not created because the tool requires explicit confirmation of its hourly compute cost.
