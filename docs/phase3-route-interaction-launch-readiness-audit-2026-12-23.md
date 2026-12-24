# DAWQLY Phase 3 — route, interaction and launch-readiness audit

**Audit date:** 2026-12-24

**Audit base:** `main` after PR #121 — `ff81199c4071a929a2e05df97fda730dd02ceac4`

**Purpose:** distinguish working prototype interactions, guarded live integrations, and remaining launch blockers. This is an engineering audit and test plan, not proof of hosted end-to-end acceptance.

## Executive result

DAWQLY has eight declared routes, bilingual Arabic-first RTL/English LTR UI, local demo browsing/cart, public Supabase catalogue reads, customer account/order-history UI, restaurant workspace/order queue, platform-admin moderation, PWA shell/offline fallback and a manual bank/e-wallet transfer foundation. PRs #104–#106 merged the database/API/operations UI; PR #108's bounded receipt upload is included in the foundation merge. PRs #109/#110 cover all eight routes and the unknown-route 404 boundary; PR #112 covers footer links/anchors. PR #116 added all five official Gaza Strip governorates to branch-level discovery and hosted Staging. PR #117 fixed the synthetic checkout-versus-price-edit test so its row-lock wait stays below the authenticated PostgREST statement timeout. PR #118 replaces the unavailable partner-onboarding disabled button with an accessible status message and tests the real exploration link. PR #120 adds SSR render checks for all eight routes; PR #121 checks rendered anchors for usable href values and resolves same-origin links against the actual route tree.

The public demo dataset is explicitly fictional. Live catalogue, Auth, guest checkout, order history, restaurant operations, live checkout and transfer payment remain behind independent opt-in gates. Guarded screens explain why a feature is unavailable; no demo action creates a real order or payment. This is a tested engineering foundation, not yet a live marketplace.

## Route inventory

The following route inventory was checked against the generated TanStack route tree and the route components.

### Public pages

- `/`: marketplace landing page. Uses sample content unless the live catalog flag is enabled.
- `/restaurants`: restaurant directory and search. Uses the fictional sample directory unless the live catalog flag is enabled.
- `/restaurants/$slug`: restaurant details and menu. Uses sample content or a published Supabase menu; the live catalog flag is required for real data.
- `/how-it-works`: informational page for customers and restaurant partners.

### Customer and operations pages

- `/cart`: local demo cart by default; live checkout requires the real catalog, secure order schema, authentication and feature flags.
- `/orders`: customer order history; explicitly guarded until its feature flag and hosted schema are verified.
- `/restaurant-dashboard`: restaurant onboarding and workspace; requires authentication, membership and tenant RLS.
- `/platform-admin`: platform operations; requires a trusted platform-admin role and independent database authorization.

Unknown routes have a bilingual 404 recovery path. Route-level failures show retry and home-navigation controls.

## Interaction safety observations

- Demo cart uses local storage and clearly states that no restaurant receives an order and no payment is collected.
- Live checkout and transfer payment are feature-flagged and fail closed when configuration is missing or invalid.
- Restaurant onboarding starts restaurants as unpublished drafts; UI cannot self-grant owner/admin roles.
- Restaurant order status changes are restricted to owner/manager roles in UI and are expected to be independently enforced by SQL/RLS/RPC.
- Platform-admin payment destination verification requires an explicit confirmation step; regression tests ensure the verification API is not called before that confirmation.
- Receipt evidence uses private Storage and signed access in the payment branch; evidence is not considered proof of payment.
- PWA worker caches shell/static assets only; API and Supabase REST requests are not cached. Offline navigation falls back to the offline page.

These are code-level observations; they do not replace live browser, hosted Auth, Storage, or merchant acceptance tests.

## Required acceptance test matrix before pilot

Run only against hosted Staging using synthetic identities, synthetic menu/order data, and a test merchant account/destination. Do not use Production or real customer records for these tests.

### Public visitor

- [ ] Load all public routes in Arabic and English; verify RTL/LTR, no console errors, and no horizontal overflow on small Android/iOS viewports.
- [ ] Search with Arabic normalization, English query, empty query, punctuation, no-result query, and long query.
- [ ] Browse published restaurants across pagination boundaries; verify no duplicates or omitted rows and load-more recovery after network failure.
- [ ] Open each restaurant detail; verify branch, menu, currency precision, item availability, modifiers, removable ingredients, allergens, service hours and delivery zones.
- [ ] Verify unpublished/inactive restaurants, branches, categories and menu items are absent from public results.
- [ ] Test missing image, broken image URL, slow request, empty catalog, configuration failure, server error and retry controls.
- [ ] Test unknown restaurant slug and unknown route; confirm recoverable 404 and working return links.

### Customer identity and order flow

- [ ] Register/sign in/sign out/session expiry; verify no order/customer data appears before authentication.
- [ ] Create Delivery and Dine-in orders with valid and invalid branch/zone/service states.
- [ ] Confirm server recalculates current item/add-on prices, availability, currency precision, delivery fee, minimum order and total; tampered browser totals are ignored or rejected.
- [ ] Submit with the same idempotency key, reload during submission, retry network timeout and double-click; exactly one order is created.
- [ ] Confirm order history is customer-scoped and historical item/price/ingredient/modifier snapshots remain unchanged after menu edits.
- [ ] Verify customer cannot set restaurant workflow status or read another customer's order.
- [ ] Test cart with items from different restaurants/currencies; block unsupported mixed checkout clearly rather than combining currency totals.

### Restaurant workspace and operations

- [ ] New restaurant onboarding creates only an unpublished tenant and owner membership through trusted server/database logic.
- [ ] Owner, manager and editor permissions differ as designed; editor cannot approve payments, change privileged membership, or perform owner-only operations.
- [ ] Restaurant A cannot read or mutate Restaurant B rows, menu images, orders, receipts or audit records by changing IDs/URLs.
- [ ] Create/edit branch, category, menu item, modifiers, ingredients, cover image, service settings and publish/unpublish; verify validation and success/error feedback.
- [ ] Order queue paginates and refreshes; legal transitions succeed, illegal transitions and stale-state updates fail; audit record shows actor and transition.
- [ ] Test concurrent status update, double-click, expired token, no network, permission denial and empty queue.

### Manual transfer payment

- [ ] Platform verifies merchant account ownership independently; unverified destination stays inactive even if client sends direct REST updates.
- [ ] Customer sees only active, verified, matching-currency destination and the exact server-calculated amount.
- [ ] Submission stays "submitted/pending" until restaurant matches actual ledger reference, amount and currency; screenshot alone never marks paid.
- [ ] Duplicate references, wrong amount/currency, rejected claims, retry limits, destination change and acceptance-before-verification are denied.
- [ ] Customer, same-tenant owner/manager, editor, unrelated tenant, anonymous visitor and platform admin each receive exactly the intended receipt permissions.
- [ ] Signed receipt URL expires; no public evidence URL or cross-tenant object access.
- [ ] Test late payment, under/overpayment, cancellation, refund/dispute and support escalation policies with the pilot merchant before enabling live checkout.

## Hosted Staging database acceptance completed — 23 December 2026

**Verified hosted Staging snapshot after the receipt-upload cap:** 30 migration-ledger entries; all 22 public application tables have RLS enabled; zero Auth users, restaurants, orders, payment methods, payment submissions, or private evidence objects remain after tests.

The following repository SQL suites were executed against DAWQLY-Staging after the payment migrations were applied. Each data-mutating suite contains an explicit transaction and `ROLLBACK`; no synthetic business records were retained.

### Identity, tenant isolation and catalogue

- `auth-profile-trigger.sql`: a newly inserted Auth identity receives its own profile.
- `anonymous-auth-privilege-boundary.sql`: guest checkout privileges are separated from restaurant administration.
- `restaurant-modifier-rls.sql`: modifier groups, options and assignments remain tenant-isolated.
- `restaurant-publication-readiness.sql`: publication readiness, advisory-lock and deferred-trigger guards pass.
- `catalog-image-storage.sql`: owner/manager/editor upload and delete boundaries, outsider/cross-tenant denials, public bucket listing restrictions and image-path tenant constraints pass.

### Customer, checkout and order lifecycle

- `secure-checkout-ci-integration.sql`: authenticated RLS, customer ownership and secure order submission pass.
- `secure-checkout-ci-negative.sql`: invalid writes, cross-tenant access and lifecycle manipulation are denied.
- `customer-addresses-rls.sql`: private address ownership, default selection and ACL checks pass.
- `menu-item-ingredient-checkout.sql`: removable-ingredient validation, immutable item snapshots, idempotency, Delivery and Dine-in checkout pass.
- `order-submission-rate-limit.sql`: per-account rate limits, retry exemptions and rolling-window expiry pass.
- `secure-checkout-ci-smoke.sql`: checkout RPC metadata and PUBLIC execute privilege checks pass.

### Platform administration and payments

- `platform-admin-moderation.sql`: admin listing, publication moderation, audit and non-admin denials pass.
- `platform-admin-role-management.sql`: role grant/revoke, audit trail and ACL tests pass.
- `platform-admin-operational-overview.sql`: administrative aggregates and access restrictions pass.
- `platform-role-audit-rls-performance.sql`: policy init-plan optimization regression passes.
- `security-definer-rpc-review.sql`: all 20 application SECURITY DEFINER routines pass function-by-function checks for owner, empty `search_path`, no anonymous/PUBLIC EXECUTE and the documented authenticated entrypoints; negative cases for missing subject, anonymous identity, customer, editor and cross-tenant owner pass.
- `manual-transfer-payment.sql`: exact ledger-reference/amount/currency review, payment-before-acceptance, duplicate references and private evidence boundaries pass.
- `manual-transfer-payment-indexes.sql`: all ten payment foreign-key covering indexes and consolidated RLS policies pass.
- `20261223193000_payment_evidence_upload_cap.sql` plus the expanded `manual-transfer-payment.sql`: private receipt uploads require the order customer, share the per-order payment advisory lock, stop after a submitted/verified transfer, and accept at most five stored files per order. A sixth file is rejected.

### Supabase Advisor and remaining security review

The latest Staging Advisor critical-severity query returned no critical issues. Payment-related unindexed foreign-key and multiple-permissive-policy warnings were removed by the optimization migration. Advisor still reports 11 authenticated-callable SECURITY DEFINER warnings for documented API entrypoints, even though the dedicated function-by-function Staging review passed; this is retained as an explicit final human-review item rather than suppressed. Thirty unused-index notices remain informational and expected while Staging contains no operational data.

### Environment cleanup check

After these suites, a direct row-count audit returned zero Auth users, restaurants, profiles, memberships, branches, categories, menu items, ingredients, modifier groups/options, business hours, delivery zones, customer addresses, orders, order items, payment destinations, payment submissions, audit events, platform-role audit rows and Storage objects. The 14 seeded currency reference rows remain unchanged.

**Scope limitation:** these are hosted SQL/RLS/RPC acceptance results. They do not prove that the deployed browser UI has passed click-by-click, mobile viewport, signed-URL-expiry, browser session, camera/file selection or full merchant onboarding checks. Those remain open until a Preview deployment and synthetic browser identities are configured.

## Additional hosted Staging and five-governorate verification — 24 December 2026

Read-only hosted verification after the five-governorate expansion returned:

- 32 migration-ledger entries; latest entry `20261224160930 expand_gaza_service_areas`.
- 22/22 public application tables have RLS enabled.
- The live `branches.service_area` constraint accepts `north-gaza`, `gaza`, `deir-al-balah`, `khan-yunis` and `rafah`.
- The published-branch service-area guard remains installed; legacy `NULL` branches remain unpublished/outside discovery until a restaurant verifies the correct governorate.
- Zero Auth users, restaurants, branches, orders or customer/payment business records remain in Staging after tests.
- Production remains unchanged on its original two migration entries; it does not have the service-area column, order/payment schema or real business data.

The PR #116 database tests and direct Supabase Local/PostgREST HTTP tests verified all five governorates, unsupported-area rejection and empty/isolated discovery. All generated HTTP fixture rows were inserted only into disposable local Supabase and removed with the disposable stack.

## Main application and integration verification — 24 December 2026

Main head after PR #118: `307af8c43f9e6ee12441f877280bfe04762e40f3`.

- Main CI on the previous main head after PR #117 [51622906649](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51622906649): success.
- Main Supabase Local Auth/PostgREST HTTP integration after PR #117 [51622906606](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51622906606): success, including 150 assertions for Auth/JWT, tenant isolation, server-authoritative checkout, concurrent idempotency, five-governorate discovery and the concurrent catalogue-price edit.
- PR #117 validation [51622507021](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51622507021), secure PostgreSQL migration/rollback [51622507014](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51622507014), and Supabase Local HTTP integration [51622507003](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51622507003): all success.
- PR #118 UI CI [51622867083](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51622867083) and Cloudflare Workers compatibility dry run [51622867063](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51622867063): both success.
- Main Cloudflare Workers compatibility dry run after PR #118 [51623354084](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51623354084): success. Main Preview deployment [51623354053](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51623354053): skipped by the intentional safety gate; no Worker was published.
- PR #116 CI also passed all four gates before merge: application CI, disposable PostgreSQL, Supabase Local Auth/PostgREST and Cloudflare dry run.
- Post-merge main CI [51623354140](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51623354140): success.

**Limit:** automated/local integration tests do not replace an authenticated browser/mobile run against a deployed Preview. No click-by-click live browser acceptance has yet verified the complete customer-to-restaurant-to-admin/transfer journey.

## Current verified blockers

1. PRs #104–#106 are merged into `main`: database foundation, typed transfer API and customer/restaurant/platform-admin UI. PR #108 was merged into the #104 foundation branch before #104 was merged to `main`. PR #107 carries this documentation/audit update; it adds no runtime code.
2. All three payment migrations were applied to hosted DAWQLY-Staging on 23 December 2026: the transfer foundation (ledger version `20261223155957`), FK/RLS optimization (`20261223160905`), and receipt-upload cap (`20261223184228`). Read-only verification confirmed both payment tables with RLS, `orders.payment_method_id`, ten FK covering indexes, consolidated authenticated policies, a separate anonymous public-read policy, the private 5 MiB evidence bucket, and the Storage upload-limit trigger. The trigger requires customer/order/restaurant identity to match, uses the payment advisory lock, rejects new files after a submitted or verified transfer, and allows a maximum of five evidence files per order. The payment fraud/RLS, index/policy, and file-cap assertions passed directly against Staging inside transactions ending in `ROLLBACK`; neither client API role can execute the internal trigger function, and no test rows or evidence objects remained. Authenticated browser flows, signed-URL expiry and cross-tenant browser/Storage acceptance remain to be tested.
3. DAWQLY-Staging contains 32 migration-ledger entries, 22/22 public tables with RLS, and the five-governorate branch constraint, but still has zero Auth users, restaurants, branches, catalogue rows, payment destinations or orders. Production remains on two migrations and lacks order tables/RPCs, service_area and payment schema.
4. The connected Cloudflare account still lists only the unrelated `bybit-bridge` Worker. No DAWQLY Worker, Preview Worker or custom domain is deployed. The Preview workflow requires the user-owned `CLOUDFLARE_API_TOKEN` secret and `CLOUDFLARE_ACCOUNT_ID` variable plus explicit opt-in; the current OAuth connection cannot create API tokens.
5. No authenticated browser E2E run against hosted Staging has been performed for the full customer→restaurant→admin→transfer lifecycle.
6. 3D/AR menu visualization and AI call-center/voice agent are future product phases; they are not delivered by the payment stack.
7. The manual transfer/e-wallet foundation and private evidence Storage are implemented on Staging, but all payment UI remains feature-gated OFF. Real merchant destination verification, authenticated browser evidence upload/review and pilot reconciliation remain open. Payment gateway/capture/refund, delivery dispatch integration, notifications, malware scanning and Production backup/restore rehearsal remain separate tasks.
8. The 3D/AR viewer and AI phone/WhatsApp agent are future phases, not delivered runtime features. Free-tier quotas/inactivity pauses also mean "free" is a pilot constraint, not unlimited uptime or traffic.

## Release sequence

1. PRs #104–#118 are merged into `main`. Keep live checkout and transfer-payment flags OFF until the hosted browser acceptance matrix passes.
2. Staging's 32-entry ledger contains the three payment migrations and the five-governorate expansion. Do not apply the Staging migration chain to Production as a partial/manual patch.
3. Configure the Cloudflare Preview deployment using the repository runbook, then verify every route, interactive control, Auth state, Storage upload/download, signed-URL expiry and mobile layout with synthetic identities and a test merchant.
4. Fix every failing browser interaction and rerun CI plus affected Staging workflows. Record the exact tested commit and retain a rollback target.
5. Reconcile Production migration history; prepare backup/restore and rollback; complete security/privacy review and review the 11 Advisor warnings.
6. Load realistic but non-sensitive seed data, confirm restaurant ownership/onboarding, then run controlled concurrency/load tests in a separate test environment.
7. Enable a limited merchant pilot only after a written launch checklist and explicit Production rollout approval.
8. Add 3D menu and AI call-center phases after the core marketplace is stable; these capabilities are not currently implemented.

## No-change boundary

This audit document does not apply migrations, create merchant data, enable live checkout, merge code, or deploy the site. The three payment migrations and the five-governorate expansion were applied to Staging only. Production remains unchanged.

## Final code and hosted-security verification — 24 December 2026

- Main after PR #121: ff81199c4071a929a2e05df97fda730dd02ceac4.
- PR #120 post-merge main CI passed 45 test files / 343 tests; its Cloudflare Workers compatibility dry-run also passed.
- PR #121 added rendered-link integrity assertions. All rendered anchors must have non-empty href values, and all same-origin paths must match a declared route rather than fall through to the root 404. PR #121 CI and Cloudflare dry-run passed before merge.
- Direct hosted execution of db/tests/security-definer-rpc-review.sql against DAWQLY-Staging returned an explicit PASS. The script checks 20 SECURITY DEFINER routines and negative authorization boundaries inside one transaction ending in ROLLBACK; it leaves no test records or objects behind.
- Staging Advisor still shows 11 authenticated-callable SECURITY DEFINER warnings for documented RPCs. These remain visible for final human exception sign-off. Critical-severity Advisor query returned no critical findings.
- Latest Staging inventory: 32 migration entries, 22/22 public tables with RLS, five governorates supported, and zero Auth users/restaurants/memberships/branches/menu items/orders/payment methods/payment submissions/storage objects.
- Production is unchanged on two migrations; orders and restaurant payment-method tables are absent and business-data counts remain zero.
- Cloudflare lists only the unrelated bybit-bridge Worker. No DAWQLY Worker is deployed. Read-only Vercel project/deployment lookup also returned zero results.
- The SSR checks do not replace client-side browser/mobile acceptance. No live hosted customer-to-restaurant order lifecycle, file upload, real merchant transfer review or mobile acceptance has passed yet. Keep all live flags OFF and do not call the product production-ready.

Current detailed snapshot: [verified project state after PR #121](verified-project-state-2026-12-24-after-pr121.md).


## Current route and interaction verification — 24 December 2026 after PR #134

Main: `92e782a18dc6bbd416b59baacd71de04966a7ed4`.

- The post-merge main CI [51642501112](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501112) passed 51 test files / 377 tests. Dependency audit reported no known vulnerabilities across 517 packages.
- Main Cloudflare compatibility dry-run [51642501053](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501053) passed. Preview deployment [51642501108](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501108) was skipped; there is no live Preview Worker.
- PRs #120–#124 verify route rendering, internal-link targets, accessible button/link/form names and initial disabled states.
- PRs #125–#127 add direct UI tests for search, meal customization and all local-cart controls.
- PR #129 verifies Delivery and Dine-in order transitions, successful refresh and safe transition failure.
- PR #130 verifies admin publication success/failure; PR #131 verifies business-hours and delivery-zone edit/publish/cancel/delete; PR #132 verifies branch/category/menu creation and availability, including service-area validation; PR #133 verifies branch/category/menu edit and publish restrictions; PR #134 verifies sign-in, sign-up/email-confirmation, safe Auth errors and sign-out.
- These tests use synthetic fixtures and mocked browser APIs where indicated. They do not establish hosted Auth/JWT, real Storage upload/expiry, browser/mobile acceptance or a complete live customer-to-merchant lifecycle.
- Staging remains at 32 migrations with 22/22 public tables protected by RLS and an empty business inventory. Production remains on its original two migrations; no Production data/permissions/migrations were changed.
- Cloudflare still lists only the unrelated `bybit-bridge` Worker. A direct Workers Builds GitHub connection attempt returned 404 because the provider/repository connection is not configured; Vercel integration could not access the repository. No DAWQLY public deployment exists.
- Staging Advisor still reports 11 authenticated-callable SECURITY DEFINER warnings pending human exception/security sign-off; no critical-severity findings were returned by the latest scan.

The detailed latest inventory and release blockers are recorded in [verified-project-state-2026-12-24-after-pr134.md](verified-project-state-2026-12-24-after-pr134.md). Keep live checkout, guest checkout and payment flags OFF; do not call the project Production-ready.

