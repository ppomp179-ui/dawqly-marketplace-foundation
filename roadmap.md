# DAWQLY execution roadmap — verified 2026-12-21

## Current release status

**Not production-ready.** The marketplace is functional in demo mode. Live catalogue reading, gated customer Auth/profile/address, customer order history, restaurant onboarding/workspace, live cart/checkout UI, guest Auth, delivery and dine-in order paths, and restaurant order lifecycle code are present in main; live backend operations remain gated. The connected Production database is behind the repository's migration state, contains no Auth users or restaurant/customer records and has not been activated for live ordering.

The CI workflow runs against each pull request and push to `main`, covering dependency audit, TypeScript, lint, formatting, unit tests and production build. Check the run attached to the exact commit under review; earlier green runs do not verify later commits.

## Phase 0–1 — foundation and visual marketplace

- [x] Arabic RTL default and English LTR.
- [x] Responsive homepage, restaurant directory, restaurant detail and explainer.
- [x] Explicit demo fixtures and local-only demo cart.
- [x] TypeScript, lint, formatting, unit test and production build gates.

## Phase 2A — public catalogue

- [x] Supabase read-only PostgREST adapter with exact columns, pagination, response validation and public-key guard.
- [x] Published restaurant lookup by validated slug.
- [x] Opt-in live catalogue mode for homepage, restaurant list and restaurant detail.
- [x] Localized loading, configuration, request-error, empty and not-found states.
- [x] Live mode does not fall back to fictional demo records.
- [x] Live catalogue browsing remains read-only; a separate gated live cart/checkout UI handles submission when the required flags and backend release gates are satisfied.
- [ ] Configure a verified hosting environment with the public Supabase URL and publishable key.
- [ ] Apply the Production least-privilege ACL migration after staging validation.
- [ ] Add approved real restaurant, branch and menu records, then perform real anonymous PostgREST read tests.

## Phase 2B — authentication and onboarding

- [x] Implement customer registration/login, email-confirmation handling, tab-scoped session restore/refresh and logout behind VITE_DAWQLY_AUTH_MODE=live.
- [x] Implement customer profile editing and private address CRUD with strict row-level ownership, validated fields and atomic default-address selection.
- [ ] Verify customer Auth/profile/address flows on hosted Staging with production-like Auth and PostgREST settings.
- [x] Implement opt-in restaurant onboarding through an authenticated owner-creation RPC; production enablement remains gated on the rate-limit migration and ACL release checks.
- [ ] Exercise owner/manager/editor roles using real Auth JWTs in a hosted staging project.
- [ ] Do not expose self-service onboarding until the Production restaurant-creation quota migration is applied and verified.

## Phase 3 — orders and checkout

- [x] Secure SQL order and order-item schema exists in db/migrations/.
- [x] Restaurant delivery handoff status (ready → out_for_delivery → completed) is implemented in a separate review-only migration and mirrored by restaurant/customer UI states; Production activation is still blocked.
- [x] Server-authoritative submit_order RPC and role-checked order status transition exist in the repository.
- [x] Disposable PostgreSQL CI covers RLS, ACLs, tenant isolation, snapshots, idempotency and concurrent retries.
- [x] Guest Auth session path protected by Turnstile; anonymous sessions are blocked from restaurant administration and order-status changes.
- [x] Add separate server-authoritative dine-in RPC; no delivery zone/address, zero delivery fee, server-derived prices, idempotency and branch-level opt-in.
- [x] Make dine-in ready orders transition directly to completed/served; delivery orders retain out_for_delivery handoff.
- [x] Dine-in defaults disabled for newly created branches; manager must opt in.
- [x] Real local Auth + PostgREST HTTP integration has passed on a disposable local Supabase stack, including the restaurant delivery handoff lifecycle and role-limited audit-history reads.
- [x] Typed and validated frontend RPC adapter exists in src/lib/checkout-rpc.ts.
- [x] Apply all fifteen repository migrations to a dedicated hosted Staging project and run SQL/RLS/ACL/tenant/delivery/dine-in regression suites.
- [ ] Verify all live HTTP customer Auth/PostgREST flows against hosted Staging with real project Auth settings and actual JWTs.
- [ ] Reconcile the Production migration ledger and apply to Production only after staging, backup/rollback and owner approval.
- [x] Integrate delivery and dine-in live cart/checkout behind explicit feature gates; demo checkout remains separate and real submission remains disabled in Production until the order migrations are staged and deployed.
- [x] Add a read-only customer order-history reader and `/orders` page behind VITE_DAWQLY_ORDER_HISTORY_MODE=live; it cannot submit or modify orders.
- [ ] Verify order history against hosted Staging with real Auth JWTs after the secure order migration chain is deployed.
- [x] Add restaurant order queue and owner/manager-controlled order lifecycle UI: delivery handoff for delivery orders and direct served/completed status for dine-in; runtime activation remains gated.
- [ ] Add table/seat references, table QR/session management and waiter/table assignment.
- [ ] Select and integrate an approved payment approach; do not imply payment exists.

## Phase 4 — restaurant operations and administration

- [x] Owner/manager/editor dashboard for menu, modifier, branch, hours and delivery-zone management.
- [x] Server-side role-checked order lifecycle transitions and restaurant delivery handoff.
- [x] Record successful order-status changes in audit_events with actor ID and previous/next state; owners/managers can read the log, while editors and customers cannot.
- [ ] Platform administration, restaurant approval, user/role management and reporting.
- [ ] Notifications and operational monitoring after core order flows are stable.

## Phase 5 — communications and advanced capabilities

- [ ] Phone and WhatsApp integrations only after provider eligibility, credentials, consent and webhook security are verified.
- [ ] AI-assisted intake with server-validated order facts and human handoff.
- [ ] 3D menu viewing requires a separate specification; it is not currently in the implemented product scope.
- [x] Installable PWA manifest, application icon, service-worker registration and bilingual offline navigation fallback.
- [x] Static-asset integrity tests for every manifest icon and service-worker pre-cache entry.
- [ ] Offline data synchronization, resilient form submission and weak-network workflows after web pilot acceptance.
- [ ] Native mobile app packaging, if the pilot demonstrates a need.

## Production verification snapshot — 2026-12-21

Read-only inspection of the connected DAWQLY-Production Supabase project found:

- Healthy project, Free plan.
- 16 public tables; RLS enabled on all 16.
- 14 currency records.
- Zero Auth users, restaurants, memberships, branches, categories and menu items.
- No orders or order_items tables.
- No submit_order or transition_order_status RPCs.
- Only two migration ledger entries: 20261217130527_dawqly_phase2_initial_schema and 20261217130942_dawqly_currency_fk_index.
- The repository contains thirteen later migrations, including secure order storage, checkout hardening, function ACLs, least-privilege ACLs, restaurant-creation quota, Auth profile creation, customer addresses, delivery lifecycle, order auditing, order policy/index hardening, anonymous Auth guards and dine-in order support. None is applied to Production.
- Direct has_table_privilege inspection found anon and authenticated retain broad table privileges on Production tables, including TRUNCATE. RLS does not control TRUNCATE. The tested F22 ACL migration corrects this in a disposable database but is not yet deployed.
- Production create_restaurant has not received the repository's 3-per-24-hour rate-limit migration.
- Two Production Security Advisor warnings remain for the authenticated SECURITY DEFINER functions create_restaurant and set_restaurant_member. Their live definitions have empty search_path, deny anon execution and contain authentication/owner checks; the Advisor findings remain open, not marked resolved.

See docs/production-release-gates-2026-12-19.md for the evidence and safe sequence.

## Mandatory release gates

- [x] Separate hosted DAWQLY-Staging provisioned and fifteen-migration SQL/RLS/ACL tests passed.
- [ ] Hosted Staging end-to-end tests using configured Auth providers, real JWT sessions and production-like PostgREST requests.
- [ ] Exact migration sequence/ledger comparison, migration dry run and rollback verification.
- [ ] Least-privilege ACL matrix confirmed for anon, authenticated and service_role; no client structural privileges.
- [ ] Restaurant-creation quota verified with sequential and concurrent requests.
- [ ] Hosted RLS and cross-tenant tests passed.
- [ ] Real public catalogue records reviewed and read through anonymous PostgREST.
- [x] Auth/session, customer profile and address UX implemented behind an opt-in runtime flag.
- [ ] Hosted Staging verification and Production migration-ledger reconciliation completed.
- [x] Delivery and dine-in SQL/RLS/lifecycle rules verified on Staging and disposable PostgreSQL.
- [ ] Hosted end-to-end order acceptance with real restaurant records and customers.
- [ ] Payment and delivery provider policies and integrations verified.
- [ ] Public hosting/domain, production environment configuration, backup, observability and rollback confirmed.
- [ ] Human owner approves production migration window and public launch.

**PWA scope clarification:** offline mode currently provides only a static shell fallback. It does not make restaurant/menu records, customer sessions, carts or orders available offline.

**No Production migration, data seed, publish or deployment is performed by this roadmap.**
