# DAWQLY Phase 3 — route, interaction and launch-readiness audit

**Audit date:** 2026-12-23

**Audit base:** `main` after PR #106 — `e3d75ee428e8c9e099b2e45be633ad3bae63dc17`

**Purpose:** distinguish working prototype interactions, guarded live integrations, and remaining launch blockers. This is an engineering audit and test plan, not proof of hosted end-to-end acceptance.

## Executive result

DAWQLY currently has a multi-route React/TanStack frontend, Arabic-first RTL and English LTR support, local demo browsing/cart behavior, a public Supabase catalog adapter, restaurant workspace/onboarding UI, customer order-history UI, restaurant order-management UI, platform-admin UI, a PWA service worker/offline shell, and a manual-transfer payment stack merged into `main` through PRs #104–#106. PR #108's receipt upload cap is included in the foundation merge.

The public demo dataset is explicitly fictional. Live catalog, restaurant onboarding, order history, restaurant order operations, and transfer checkout are opt-in via environment flags. Guarded screens explain when the corresponding backend/schema is not enabled. This prevents a demo button from silently creating a real order, but it also means the website is not yet a live marketplace.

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

## Main application verification — 23 December 2026

Main head after PR #106: `e3d75ee428e8c9e099b2e45be633ad3bae63dc17`.

- GitHub CI passed the dependency audit, production build, TypeScript, ESLint, Prettier and Vitest.
- Vitest reported 41 test files and 318 passing tests, including route, checkout, payment API, customer order, restaurant workspace, admin and PWA coverage.
- Cloudflare Workers compatibility dry-run passed. Wrangler packaged 86 modules; total bundle output was 2,065.63 KiB and reported upload size was 2,083.68 KiB (438.69 KiB gzip). The run ended with `--dry-run`; it did not publish a Worker.
- Supabase Local Auth/PostgREST HTTP integration, payment SQL/RLS tests and migration rollback passed on the verified foundation commit. The hosted Staging payment suites also passed and left no synthetic rows or receipt objects.

**Limit:** these automated tests do not replace an authenticated browser/mobile run against a deployed Preview. No click-by-click live browser acceptance has yet verified the complete customer-to-restaurant-to-admin journey.

## Current verified blockers

1. PRs #104–#106 are merged into `main`: database foundation, typed transfer API and customer/restaurant/platform-admin UI. PR #108 was merged into the #104 foundation branch before #104 was merged to `main`. PR #107 is this documentation/audit PR and remains open; it does not add runtime code.
2. All three payment migrations were applied to hosted DAWQLY-Staging on 23 December 2026: the transfer foundation (ledger version `20261223155957`), FK/RLS optimization (`20261223160905`), and receipt-upload cap (`20261223184228`). Read-only verification confirmed both payment tables with RLS, `orders.payment_method_id`, ten FK covering indexes, consolidated authenticated policies, a separate anonymous public-read policy, the private 5 MiB evidence bucket, and the Storage upload-limit trigger. The trigger requires customer/order/restaurant identity to match, uses the payment advisory lock, rejects new files after a submitted or verified transfer, and allows a maximum of five evidence files per order. The payment fraud/RLS, index/policy, and file-cap assertions passed directly against Staging inside transactions ending in `ROLLBACK`; neither client API role can execute the internal trigger function, and no test rows or evidence objects remained. Authenticated browser flows, signed-URL expiry and cross-tenant browser/Storage acceptance remain to be tested.
3. Both hosted environments currently contain zero restaurant rows; there are no genuine merchant profiles, branches, menus, service zones, payment destinations, or pilot orders.
4. No DAWQLY Vercel project/deployment or Cloudflare Worker/domain was found in the connected accounts during the 23 December read-only check. Cloudflare's Workers Build Token inventory is empty, so Git-connected Preview builds are not configured.
5. No authenticated browser E2E run against hosted Staging has been performed for the full customer→restaurant→admin→transfer lifecycle.
6. 3D/AR menu visualization and AI call-center/voice agent are future product phases; they are not delivered by the payment stack.
7. Real bank/e-wallet API verification, delivery dispatch integration, push/email/SMS/WhatsApp notifications, dispute/refund operations, malware scanning and production backup/restore rehearsal remain separate tasks.
8. Free-tier hosting/database quotas and inactivity pauses mean "free" is a pilot constraint, not an unlimited uptime/traffic guarantee.

## Release sequence

1. PRs #104–#106 are merged into `main`. Review this audit and keep live checkout/payment flags OFF until the hosted browser acceptance matrix passes.
2. Recheck the Staging ledger and schema after all three verified payment migrations; do not apply these migrations to Production.
3. Configure the Cloudflare Preview deployment using the repository runbook, then verify every route, interactive control, Auth state, Storage upload/download, signed-URL expiry and mobile layout with synthetic identities and a test merchant.
4. Fix every failing browser interaction and rerun CI plus affected Staging workflows. Record the exact tested commit and retain a rollback target.
5. Reconcile Production migration history; prepare backup/restore and rollback; complete security/privacy review and review the 11 Advisor warnings.
6. Load realistic but non-sensitive seed data, confirm restaurant ownership/onboarding, then run controlled concurrency/load tests in a separate test environment.
7. Enable a limited merchant pilot only after a written launch checklist and explicit Production rollout approval.
8. Add 3D menu and AI call-center phases after the core marketplace is stable; these capabilities are not currently implemented.

## No-change boundary

This audit document does not apply migrations, create merchant data, enable live checkout, merge code, or deploy the site. All three payment migrations were applied to Staging only. Production remains unchanged.
