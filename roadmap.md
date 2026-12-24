# DAWQLY execution roadmap — verified 24 December 2026 after PR #134

## Current release decision

**Not ready for public Production launch or real customer orders.** Main CI is green and the project now has 51 test files / 377 automated tests. However, there is no deployed DAWQLY Preview/Worker, the Staging business inventory is empty, Production is still on its initial two-migration baseline, and hosted Auth/browser/merchant acceptance remains open.

The authoritative source is GitHub `main`: `92e782a18dc6bbd416b59baacd71de04966a7ed4`.

## Latest verified repository changes

- PRs #104–#106 merged the database foundation, typed APIs and customer/restaurant/platform-admin UI. PR #108's receipt upload cap hardening is included in the #104 foundation merge.
- PRs #109/#110 cover the eight declared routes and unknown-route 404 boundary; PR #112 verifies footer links/anchors; PR #116 adds all five official Gaza governorates to branch-level discovery; PR #117 fixes the catalogue-price/checkout lock-wait test; PR #118 replaces the unavailable partner-onboarding CTA with an accessible status message.
- PRs #120/#121 add SSR checks for all eight routes, usable href values and same-origin route resolution. PRs #123/#124 check accessible names for rendered buttons, links and visible form controls, and reject disabled buttons on initial route render.
- PR #125 tests search-button submission and query normalization. PR #126 tests meal customization and saving the selected modifier to the local cart draft. PR #127 tests quantity changes, removal and clear-cart persistence.
- PR #129 tests restaurant Delivery/Dine-in status transitions and failure handling. PR #130 tests platform-admin restaurant publication and refresh. PR #131 tests business-hours and delivery-zone edit/publish/delete flows.
- PR #132 tests branch/category/menu-item creation and availability actions; it also fixes a conflict between native HTML required validation and the custom branch service-area error message. PR #133 tests branch/category/menu-item edit and publish actions, including the restriction on publishing an item when the restaurant or category is unpublished. PR #134 tests account sign-in, sign-up/email confirmation, safe error handling and sign-out.
- Post-merge main CI [51642501112](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501112) passed 51 test files / 377 tests; dependency audit found no known vulnerabilities across 517 packages. Main Cloudflare compatibility dry-run [51642501053](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501053) passed. The Preview workflow [51642501108](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501108) was skipped; no deployment was created.

## Hosted DAWQLY-Staging

Project ref: `mpgutfjcfuaudzddkuhw`, PostgreSQL 17.12, `ACTIVE_HEALTHY`.

- 32 hosted migration-ledger entries. The latest is version `20261224160930`, name `expand_gaza_service_areas`.
- All 22 public application tables have RLS enabled.
- `branches.service_area` accepts `north-gaza`, `gaza`, `deir-al-balah`, `khan-yunis` and `rafah`. The published-branch guard remains in place; old unclassified branches stay outside discovery until a restaurant verifies their governorate.
- The repository's clean local-reset ledger test expects the 31 current migration files. Staging retains one historical ingredient-removal ledger entry (`20261221155912`) that is not a separate migration file; no hosted ledger rows were manually rewritten.
- The hosted data inventory remains empty apart from reference currency rows: zero Auth users, restaurants, profiles, memberships, branches, categories, menu items, orders, payment destinations, payment submissions or evidence objects.
- The three manual-transfer migrations remain applied on Staging only. Transfer UI and checkout features remain gated OFF pending authenticated browser, storage and real-merchant acceptance.
- Supabase Advisor still reports 11 authenticated-callable SECURITY DEFINER warnings for documented RPC entrypoints. The function-by-function review SQL was executed directly against hosted Staging on 24 December in a transaction ending in ROLLBACK and returned an explicit PASS; it validates 20 routines and negative subject, anonymous identity, role and tenant-boundary cases. The warnings remain visible for human exception sign-off. The latest critical-severity Advisor query returned no critical findings.

The five governorates are the branch-level discovery filter. Neighbourhoods and localities actually served by a restaurant are selected and maintained through that branch's delivery zones; the project does not claim a static global neighbourhood list is complete.

## Hosted DAWQLY-Production

Project ref: `ryilcsjaeykbtkcdmncr`, PostgreSQL 17.12, `ACTIVE_HEALTHY`.

- Production remains unchanged on its original two migration entries and 16 public tables with RLS enabled.
- It does not have the orders/order_items schema, the five-governorate `service_area` column, payment tables or catalogue image storage.
- It has zero Auth users, restaurants, memberships, branches, catalogue rows and orders.
- Its historical client-role table grants are broader than the intended least-privilege matrix, including TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN. RLS does not protect against TRUNCATE. This remains a release blocker; do not apply only the ACL migration or enable live operations on this baseline.
- Production has not received branch-area or payment migrations, seed data, permission changes, Auth configuration changes or feature-flag changes.

## Hosting and application release status

- The target host remains Cloudflare Workers. The connected Cloudflare account lists only the unrelated `bybit-bridge` Worker; there is no DAWQLY Worker, Preview Worker, Pages project or custom domain.
- Cloudflare compatibility dry-run is not a deployment. The Preview job after PR #134 was skipped. A direct Cloudflare Workers Builds repository-connection attempt returned HTTP 404 indicating the Git provider/repository connection is missing. The connected Vercel integration also could not access this repository; no Vercel project/deployment was created.
- The Preview path still requires the account owner to establish the GitHub provider connection, create a least-privilege Cloudflare Workers deployment token outside chat, store it as GitHub Actions secret `CLOUDFLARE_API_TOKEN`, store `CLOUDFLARE_ACCOUNT_ID` as a repository variable, and explicitly opt in to the demo-only Preview workflow.
- Demo mode remains the default. Demo restaurant/menu fixtures and local cart data are fictional and do not create orders.
- Live catalogue, Auth, guest checkout, order history, live order submission, restaurant operations and manual-transfer UI are separately gated. Do not enable them just because their UI or SQL exists.
- The 3D/AR menu viewer, AI phone/WhatsApp call center, payment gateway/capture/refund, subscription billing, courier assignment/tracking, table QR/session management and automated customer/restaurant notifications are not operational services.

## Next release sequence

1. Preserve main at `92e782a` and keep CI green. The latest 51-file / 377-test run passed after PR #134; route, button, form, search, customization, cart, order, admin, workspace and account interactions have component-level automated coverage. The next deployment gate is a demo-only Cloudflare Preview.
2. Configure the Cloudflare Preview credential through secure account settings, never through chat or committed files; explicitly deploy only the demo-mode Preview.
3. Run browser/mobile acceptance against Preview and hosted Staging using synthetic identities and a synthetic restaurant: public discovery for all five governorates, branch/menu editing, image upload boundaries, customer auth, delivery and dine-in checkout, price-tampering rejection, idempotency, order lifecycle, audit logs and manual-transfer review.
4. Review the 11 Staging SECURITY DEFINER Advisor warnings with the function-by-function authorization test results; rehearse backup/restore and the full forward/rollback sequence.
5. Reconcile Production's schema and historical ACL baseline as one ordered release plan. Do not enable Production flags or apply migrations until backup, rollback, security and browser acceptance are signed off.
6. Add approved real restaurant content only after branch ownership, operating hours, catalogue, service areas, prices and delivery zones are verified with each merchant.
7. Build 3D/AR, AI call-center, dispatch, subscriptions and notification services as separate product phases after the core marketplace pilot is stable.

**PWA clarification:** the current service worker caches the static app shell and offline fallback only. It does not persist private records, create offline orders or synchronize orders after reconnection.

**Security rule:** never expose a Supabase service-role/secret key in a `VITE_*` variable or client bundle. Never run repository migrations, seeds, permission changes or live feature flags against Production as part of routine development.

## Blueprint phases 0–8

### Phase 0 — identity, architecture and product decisions

<badge color="success">Reference complete</badge>

- [x] Product identity DAWQLY / ذوقلي, Arabic-first RTL and English LTR.
- [x] Multi-restaurant marketplace model and restaurant-managed delivery responsibility.
- [x] Gaza-first pilot direction and role model defined.
- [x] Stack and engineering workflow established.
- [ ] Reconfirm final legal/operational policies for customer data, restaurant onboarding, retention, cancellation and refunds before launch.

### Phase 1 — marketplace UI, design system and core pages

<badge color="success">Implemented in main</badge>

- [x] Responsive homepage and bilingual navigation.
- [x] Restaurant directory and detail/menu routes.
- [x] Cart, order history, restaurant workspace, platform-admin and how-it-works routes.
- [x] RTL/LTR layout and localized loading, empty, unavailable and error states.
- [x] Demo data and browser-local demo cart kept separate from live checkout.
- [x] CI gates for build, TypeScript, lint, formatting and unit tests.
- [ ] Visual acceptance on real Android devices and weak connections.
- [ ] Final brand/photography/content review using approved restaurant assets.

### Phase 2 — database foundation, data integrity and security

<badge color="success">Staging SQL gate passed</badge>

- [x] Base schema, currencies, restaurant tenancy, memberships and catalogue entities.
- [x] Profiles and private customer addresses.
- [x] Secure orders/order items, delivery lifecycle, dine-in fulfillment and order audit.
- [x] Modifier groups/options and removable ingredient assignments.
- [x] RLS, tenant-scoped foreign keys, function ACLs and least-privilege Staging table grants.
- [x] Idempotent delivery/dine-in checkout, server-authoritative prices, option/ingredient validation and immutable order snapshots.
- [x] Publication-readiness guard with transaction advisory locking.
- [x] Platform-admin moderation RPC and readiness metrics.
- [x] Staging SQL acceptance and disposable rollback tests passed.
- [x] Complete the repository function-by-function SECURITY DEFINER review and disposable negative-authorization tests (PR #89).
- [x] Review SECURITY DEFINER functions on hosted Staging; the dedicated SQL authorization review and negative cases passed. Supabase Advisor still reports 11 authenticated-callable warnings for intentional API entrypoints; retain them for documented human sign-off rather than suppressing them.
- [x] Expand branch-level discovery to all five official Gaza Strip governorates; the hosted Staging constraint and PostgREST discovery support North Gaza, Gaza, Deir al-Balah, Khan Yunis and Rafah.
- [ ] Run hosted Staging Auth/PostgREST acceptance with disposable real Auth identities and actual JWTs.
- [ ] Rehearse backup/restore and the full forward/rollback sequence for Production.
- [ ] Reconcile Production's two-entry baseline and broad historical ACLs; deploy no schema until explicit release approval.

### Phase 3 — live public catalogue

<badge color="warning">Code present; no live catalogue data</badge>

- [x] Public PostgREST catalogue reader with response validation and pagination.
- [x] Published restaurant listing and slug-based restaurant detail.
- [x] Public data is read-only and does not silently fall back to demo content on errors.
- [x] Tenant-scoped restaurant cover/menu item image upload and public rendering code is merged.
- [x] Catalogue image schema and the 5 MiB public catalogue bucket are applied to Staging; SQL/Storage RLS tests cover owner/manager/editor boundaries and cross-tenant denials.
- [x] Tenant-scoped cover/menu image paths, Storage RLS and restaurant-workspace image upload UI are implemented in main.
- [ ] Complete hosted browser upload/delete/render acceptance with separate owner/manager/editor identities; the Staging bucket currently contains zero image objects.
- [ ] Add a small approved Staging catalogue: restaurants, branches, categories, items, modifiers, ingredients, hours and delivery zones.
- [ ] Test anonymous public reads and published/unpublished visibility through browser/mobile views.
- [ ] Collect and approve production restaurant content, photos, terms and operating hours before importing it.

### Phase 4 — customer accounts, restaurant workspaces and platform admin

<badge color="warning">Implemented behind gates; hosted Auth acceptance open</badge>

- [x] Customer registration/login, confirmation handling, session refresh and logout code.
- [x] Customer profiles and private address management.
- [x] Guest Auth foundation protected by Turnstile and default-off feature flags.
- [x] Restaurant owner/manager/editor role model and workspace for branches, menu, modifiers, ingredients, hours and delivery zones.
- [x] Restaurant order queue with role-limited status transitions.
- [x] Platform-admin restaurant listing, moderation, publication completeness and audit.
- [ ] Verify customer/guest/owner/manager/editor/platform-admin permissions using hosted Auth identities and real JWTs.
- [ ] Complete onboarding/recovery flows and account support runbooks.
- [ ] Add full platform-admin user/role management, reporting and operational analytics.

### Phase 5 — cart, checkout and order operations

<badge color="warning">Backend SQL verified; real pilot open</badge>

- [x] Identifier-based cart with selected modifiers and removed ingredient IDs.
- [x] Delivery and dine-in secure RPCs; the server validates the branch, item, zone, options, ingredients, currency and prices.
- [x] Request-key idempotency and duplicate-request protection.
- [x] Delivery and dine-in snapshots include selected options and removed ingredient name/allergen metadata.
- [x] Restaurant-managed delivery handoff and dine-in served/completed lifecycle.
- [x] Customer order-history and restaurant-queue readers.
- [x] Per-account order submission limit (5 per 10 minutes and 20 per 24 hours), shared by Delivery and Dine-in; local tests cover retries, failed validation and rolling windows.
- [x] Local Auth/PostgREST and disposable SQL regression coverage, including Storage and RPC boundaries.
- [x] HTTP concurrency regression confirms checkout waits for a concurrent catalogue price edit, resumes after commit and stores the newly committed price snapshot; the synthetic wait is kept below the 8-second authenticated statement timeout.
- [ ] Complete hosted Auth/JWT and browser acceptance for the already-migrated order-rate-limit and Storage controls using separate owner/manager/editor/customer identities.
- [ ] Complete hosted browser tests with real customer and restaurant accounts.
- [ ] Add table/seat references, table QR/session management and waiter/table assignment.
- [ ] Select and integrate an approved payment provider: payment authorization, capture, cancellation, refund and reconciliation.
- [ ] Define operational cancellation, rejection, out-of-stock, refund and dispute procedures.

### Phase 6 — administration, subscriptions, payments and notifications

<badge color="warning">Partially implemented</badge>

- [x] Platform-admin restaurant moderation and approval.
- [x] Database-derived branch/category/menu readiness counts and publish eligibility.
- [x] Manual bank/e-wallet transfer foundation, typed API and customer/restaurant/platform-admin review UI; private evidence uploads are capped at five files per order on Staging. All transfer/payment UI remains feature-gated OFF until hosted browser and real-merchant acceptance.
- [ ] Subscription plans, billing status, restaurant entitlement and usage metering.
- [ ] Payment provider integration, settlement and financial reporting.
- [ ] Automated customer/restaurant notifications (email/SMS/push/in-app) with retry and delivery logs.
- [ ] Operational dashboards, audit export, support tools and incident monitoring.

### Phase 7 — AI assistant, call center and communications

<badge color="danger">Not implemented</badge>

- [ ] Select eligible phone/WhatsApp providers and establish consent, data-processing and retention requirements.
- [ ] Build secure agent orchestration and restaurant-scoped retrieval over approved menu/policy data.
- [ ] Validate all availability, price, branch, delivery zone and order facts server-side; never let the model invent prices or place unconfirmed orders.
- [ ] Implement customer confirmation, transcript/event audit and clear human handoff.
- [ ] Add provider webhooks, signature verification, replay protection, quotas and cost limits.
- [ ] Run safety, privacy, hallucination and human-escalation acceptance tests.

### Phase 8 — 3D/AR menus, pilot and scale

<badge color="danger">Not started</badge>

- [ ] Specify the 3D/AR product experience, asset format, device support and accessibility fallback.
- [ ] Create approved 3D models/photography for a limited set of pilot menu items.
- [ ] Build a mobile-first viewer with fast-loading fallback and no impact on normal menu/checkout.
- [x] Select Cloudflare Workers as the hosting target and add a gated demo-only Preview workflow.
- [ ] Configure the user-owned deploy token through GitHub Actions Secrets, deploy the demo Preview, and verify HTTPS, routes, PWA, logs and rollback. Do not put secrets in the client bundle.
- [ ] Complete mobile, weak-network, accessibility, privacy and security acceptance.
- [ ] Recruit a small approved Gaza pilot group; define restaurant onboarding, support, training and incident response.
- [ ] Track order acceptance latency, completion/cancellation rate, catalogue accuracy, support load and uptime.
- [ ] Scale only after the pilot demonstrates stable operations.

## Deployment and release blockers

1. Cloudflare Workers is the only approved hosting target. The Nitro `cloudflare-module` bundle and Wrangler dry-run pass on main, but the first DAWQLY Worker has not been deployed.
2. The Cloudflare account has no DAWQLY Pages project, no custom domain/zone and no existing DAWQLY Worker. The unrelated `bybit-bridge` Worker was not modified.
3. A demo-only Preview deployment workflow is prepared. It requires a user-owned Cloudflare API token in the GitHub Actions secret `CLOUDFLARE_API_TOKEN` and the account ID in `CLOUDFLARE_ACCOUNT_ID`. The current Cloudflare OAuth connection cannot manage API tokens; do not paste a token into chat.
4. Production remains at its original two migrations and has no order tables/RPCs or business data.
5. Staging has the migrated schema and catalogue image bucket, but it still has zero Auth users, restaurants and menu records; no real images or orders exist.
6. Hosted real-user Auth, browser checkout and full restaurant pilot acceptance remain open.
7. Supabase Advisor currently reports 11 authenticated-callable SECURITY DEFINER warnings on Staging. The function-by-function review and negative SQL/HTTP tests passed, but final human exception sign-off and hosted Auth/browser acceptance remain open.
8. Manual bank/e-wallet transfer foundation is implemented but disabled pending acceptance. Payment gateway/capture/refund, subscriptions, automated notifications, AI call-center/WhatsApp, 3D/AR, QR/table sessions and courier tracking are not operational.

## Release sequence

1. Complete hosted Staging Auth/JWT/browser tests and a controlled synthetic catalogue acceptance.
2. Re-run the merged privileged-RPC review against hosted Staging and document the resulting Advisor state.
3. Store the narrowly scoped Cloudflare API token and account ID in GitHub Actions secure settings, then manually deploy the demo Preview Worker and verify its public routes, HTTPS, PWA, logs and rollback.
4. Rehearse Production backup/restore, migration and least-privilege ACL rollout; obtain explicit owner approval.
5. Build the remaining Phase 6–7 and 3D/AR/dispatch services as separate milestones.
6. Run a limited pilot; keep live Production flags disabled until the pilot launch checklist is signed off.

**PWA clarification:** the current service worker caches the static app shell and offline fallback only. It does not support offline private data, offline order placement or synchronization.

**Safety rule:** never copy service-role keys or privileged secrets into browser-visible `VITE_*` variables. Do not apply migrations, seed data or enable checkout in Production as part of this roadmap.

Current detailed snapshot: [verified project state after PR #134](docs/verified-project-state-2026-12-24-after-pr134.md). The after-PR-121 snapshot remains available as historical evidence.
