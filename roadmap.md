# DAWQLY execution roadmap — verified 2026-12-21 after PR #77

## Current release status

**Not production-ready.** The marketplace is functional in demo mode. The current main branch includes live-catalogue adapters, gated customer and guest Auth, profiles/addresses/order history, restaurant workspaces, delivery and dine-in checkout RPCs, ingredients/modifiers, restaurant order lifecycle, audit history, platform-admin restaurant moderation, database publication-readiness guards and admin-side branch/category/menu readiness metrics. Live backend operations remain gated. Production is still at its original two-migration baseline. Hosted Staging has the core order schema, but its historic migration ledger differs from the flattened current repository history and its ingredient-order RPC snapshot shape failed a direct regression check.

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
- [x] Provision a separate hosted DAWQLY-Staging project and apply the core order, Auth, address, dine-in, ingredient and platform-admin schema migrations; run the documented hosted SQL/RLS/ACL regression scripts.
- [ ] Reconcile the Staging migration ledger: it contains a legacy `20261221170000_order_item_ingredient_removals` entry with no matching current migration file, while current main's final `20261221200000_publication_guard_advisory_lock.sql` is not recorded as applied. Preserve migration history; do not edit ledger rows manually.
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
- [x] Platform-admin restaurant moderation/listing and approval RPCs with catalog-completeness checks and audit history.
- [ ] Platform-admin user/role management, broader reporting and operational analytics.
- [ ] Notifications and operational monitoring after core order flows are stable.

## Phase 5 — communications and advanced capabilities

- [ ] Phone and WhatsApp integrations only after provider eligibility, credentials, consent and webhook security are verified.
- [ ] AI-assisted intake with server-validated order facts and human handoff.
- [ ] 3D menu viewing requires a separate specification; it is not currently in the implemented product scope.
- [x] Installable PWA manifest, application icon, service-worker registration and bilingual offline navigation fallback.
- [x] Static-asset integrity tests for every manifest icon and service-worker pre-cache entry.
- [ ] Offline data synchronization, resilient form submission and weak-network workflows after web pilot acceptance.
- [ ] Native mobile app packaging, if the pilot demonstrates a need.


### Newly verified hosted checkout discrepancy — 2026-12-21

The disposable/local tests remain the canonical clean-reset gate, but a direct execution of `db/tests/menu-item-ingredient-checkout.sql` against hosted DAWQLY-Staging exposed a real compatibility defect: the Staging delivery and dine-in checkout RPCs store removed ingredients as `{ingredient_id,name_ar,name_en}`; current customer-history and restaurant-queue readers require `{id,name_ar,name_en,allergen_code}`. The test failed inside its synthetic transaction and rolled back. A follow-up read-only count confirmed zero users, restaurants, orders, order items and ingredients remain.

A forward-only repair migration `20261221220000_align_ingredient_snapshot_contract.sql` is proposed in this PR. It replaces only the two checkout RPC definitions and their authenticated-only grants, leaves the existing table/column and order rows untouched, and reruns the ingredient checkout regression after the platform-admin metrics migration. It is not yet applied to Staging. Do not merge or apply it until the new clean-reset CI jobs pass.

Staging currently has 19 applied ledger rows. Two historical ingredient entries (`menu_item_ingredient_customization` and `20261221170000_order_item_ingredient_removals`) represent older split steps that the current repository has since consolidated under one migration file. The current main's advisory-lock and admin-readiness-metrics migrations are not yet applied to Staging. Do not rewrite ledger history to mimic a clean reset; apply reviewed forward-only migrations and verify schema/function behavior instead.

## Hosted Staging verification snapshot — 2026-12-21 after PR #75

Read-only inspection of `DAWQLY-Staging` (`mpgutfjcfuaudzddkuhw`) found 19 public application tables with RLS enabled, the order/order-item/customer-address tables, and 14 currency rows. There are no Auth users, restaurants, branches, menu items, orders or customer addresses. No Edge Functions are registered.

Staging's 19 migration-ledger entries do not map exactly to the current 19-file repository sequence: the ledger includes the legacy `20261221170000_order_item_ingredient_removals` name without a matching file in current main, while `20261221200000_publication_guard_advisory_lock.sql` is not recorded as applied. Do not delete/rename history or push migration 20 until the mapping and repeatable sequence are reviewed.

Effective Staging table ACL inspection found no `TRUNCATE`, `REFERENCES` or `TRIGGER` grants for `anon` or `authenticated`. `anon` has no table write grants. The current Staging Security Advisor reports seven authenticated SECURITY DEFINER RPC warnings; the intended RPCs need a function-by-function human review and retained negative tests. Fourteen unused-index findings are informational and should be assessed only after representative workload exists.

The current main commit `5ca8e93fcc9ebe4160a8641dbd339195549823ad` passed main CI and the disposable local Supabase Auth/PostgREST HTTP integration workflow. These are not hosted browser/Auth acceptance results.

## Production verification snapshot — 2026-12-21

Read-only inspection of the connected DAWQLY-Production Supabase project found:

- Healthy project, Free plan.
- 16 public tables; RLS enabled on all 16.
- 14 currency records.
- Zero Auth users, restaurants, memberships, branches, categories and menu items.
- No orders or order_items tables.
- No submit_order or transition_order_status RPCs.
- Only two migration ledger entries: 20261217130527_dawqly_phase2_initial_schema and 20261217130942_dawqly_currency_fk_index.
- Current main contains 20 migration files in total (two original baseline migrations plus 18 later migrations), adding secure order storage, checkout hardening, function/table ACLs, restaurant-creation quota, Auth profiles, customer addresses, delivery lifecycle, order auditing, policy/index hardening, anonymous Auth guards, dine-in orders, ingredient customization, platform-admin moderation, publication-readiness enforcement, its advisory-lock correction and admin readiness metrics. None of those later migrations is applied to Production. This PR adds a 21st migration to align hosted checkout ingredient snapshots with the current customer/restaurant readers.
- Direct has_table_privilege inspection found anon and authenticated retain broad table privileges on Production tables, including TRUNCATE. RLS does not control TRUNCATE. The tested F22 ACL migration corrects this in a disposable database but is not yet deployed.
- Production create_restaurant has not received the repository's 3-per-24-hour rate-limit migration.
- Two Production Security Advisor warnings remain for the authenticated SECURITY DEFINER functions create_restaurant and set_restaurant_member. Their live definitions have empty search_path, deny anon execution and contain authentication/owner checks; the Advisor findings remain open, not marked resolved.

See docs/production-release-gates-2026-12-19.md for the historical Production evidence and [docs/verified-project-state-2026-12-21-after-pr77.md](docs/verified-project-state-2026-12-21-after-pr77.md) for the latest Staging regression, migration and release-gate evidence.

## Mandatory release gates

- [x] Separate hosted DAWQLY-Staging project provisioned; live inspection confirms 19 RLS-enabled public tables, order schema, scoped table ACLs and core hosted SQL regression checks.
- [ ] Hosted Staging end-to-end tests using configured Auth providers, disposable real JWT sessions and production-like PostgREST requests; cover customer, guest, owner, manager, editor and platform-admin permissions.
- [ ] Reconcile the Staging legacy migration-ledger entry against current repository files; preserve historical rows and verify exact schema state.
- [ ] Apply the final publication-guard advisory-lock migration to Staging only after the history discrepancy is resolved; run concurrent checkout/catalog-edit and rollback tests.
- [ ] Exact Production migration sequence/ledger comparison, migration dry run and rollback verification.
- [ ] Least-privilege ACL matrix confirmed for anon, authenticated and service_role; no client structural privileges.
- [ ] Restaurant-creation quota verified with sequential and concurrent requests.
- [ ] Hosted RLS and cross-tenant tests passed.
- [ ] Real public catalogue records reviewed and read through anonymous PostgREST.
- [x] Auth/session, customer profile and address UX implemented behind an opt-in runtime flag.
- [ ] Hosted Staging verification and Production migration-ledger reconciliation completed.
- [x] Delivery and dine-in SQL/RLS/lifecycle rules verified on Staging and disposable PostgreSQL.
- [ ] Hosted end-to-end order acceptance with real restaurant records and customers.
- [ ] Payment and delivery provider policies and integrations verified.
- [ ] Public hosting/domain and preview deployment selected and verified; Production environment configuration, backup, observability and rollback confirmed.
- [ ] Human owner approves production migration window and public launch.

**PWA scope clarification:** offline mode currently provides only a static shell fallback. It does not make restaurant/menu records, customer sessions, carts or orders available offline.

**No Production migration, data seed, publish or deployment is performed by this roadmap.**
