# DAWQLY execution roadmap — verified 25 December 2026 after PR #149

## Current release decision

**Not ready for public Production launch or real customer orders.** The Demo application routes and controls pass generated-Worker Chromium tests, but no hosted Auth identity, merchant catalogue, live image upload, hosted checkout acceptance or public Preview deployment exists. Production remains on its original two-migration baseline and has an unsafe historical client ACL baseline.

Latest application/security code change: PR #147, commit 1398ff471c517283fbedb5ebbe9af4a0afd6cc28. PRs #148 and #149 update documentation only and do not change runtime code.

Main CI after PR #149 [51803164258](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51803164258) passed: 53 test files / 394 tests, no vulnerabilities in 517 packages, Worker smoke, Chromium, TypeScript, ESLint and Prettier. Cloudflare dry-run [51801438602](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51801438602) passed for the application-code change. The deployment job remains skipped because the Preview safety gate is disabled.

## Repository changes after PR #139

- **PR #140** fixed the blank CSS href observed in SSR tests, added a regression test and upgraded repository GitHub Actions to Node 24-compatible releases. Its PR suite also passed disposable PostgreSQL, local Supabase HTTP/Auth/RLS and Cloudflare dry-run checks.
- **PR #141** added Chromium coverage against the locally served generated Worker: eight routes, 404 recovery, meal customization, modifier persistence, cart mutations, category filtering, mobile navigation, bilingual direction and protected-page gates.
- **PR #142** added browser checks for the disabled Auth/account gate, Arabic dish search, governorate persistence and filtering, clear filters and the footer partner-section link.
- **PR #143** added a visible-control audit on all eight core routes: links need destinations and accessible names, buttons need accessible names, and same-origin links must resolve with HTTP 200.
- **PR #144** added a root hydration marker and made Chromium wait for client hydration before interactions after navigation; it refreshed the documentation and verified handover.
- **PR #145** added the read-only `production-acl-preflight-readonly.sql` report for table RLS, effective structural privileges, SECURITY DEFINER execution and default ACLs; CI runs it against the fully migrated disposable PostgreSQL database before rollback. It also updated the Staging/Production handover and release blockers.
- **PR #146** updated the README and roadmap to the post-#145 main commit.
- **PR #147** fixed CSP so public catalogue images from the configured Supabase Storage origin can load and Cloudflare Turnstile can load its required script/frame resources; no production `unsafe-eval` or broad `connect-src` allowance was introduced.
- **PR #148** refreshed the verified README/roadmap/report, corrected the duplicate roadmap heading, and documented the current application-code baseline separately from the documentation-only main commit.
- **PR #149** clarified that the application/security code baseline remains PR #147 while subsequent PRs update documentation only.
- These PRs improved Demo/client acceptance and release documentation; they do not constitute live-merchant acceptance or a public deployment.

## Latest verified repository changes

- PRs #104–#106 merged the database foundation, typed APIs and customer/restaurant/platform-admin UI. PR #108 receipt-upload hardening is included in the #104 foundation merge.
- PRs #109/#110 cover route and 404 boundaries; #112 verifies footer links; #116 adds all five Gaza governorates; #117 stabilizes the checkout/catalogue-price concurrency test; #118 replaces the unavailable partner CTA with a status message.
- PRs #120–#127 cover SSR route rendering, accessible names, search submission, menu customization and cart interactions.
- PRs #129–#134 cover Delivery/Dine-in status changes, admin publication, restaurant service settings, branch/category/menu create/edit/publish, and account authentication flows.
- PR #136 adds modifier group/option and ingredient assignment interactions, including minimum-option publication validation and orphan-group cleanup.
- PR #137/#138 retain the generated Nitro output from successful main builds and fix hidden `.output/` artifact upload.
- Main CI [51646321323](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51646321323) passed 52 test files / 388 tests, dependency audit, Worker output verification and a short-lived Preview artifact upload. The extracted bundle was locally smoke-tested for eight SSR routes, 17 referenced JS/CSS assets, six PWA assets, 404 and security headers. No public Worker deployment occurred.
- PR #139 adds the same generated-Worker smoke test to every CI build and removes the hard-coded Production Supabase hostname from the generic static-assets CSP.

## Hosting and application release status

- Cloudflare account inventory contains only the unrelated `bybit-bridge` Worker; no DAWQLY Worker, Pages project, custom domain or public Preview exists.
- Cloudflare returned HTTP 404 / error 8000008 for the Workers Builds GitHub connection because the project is disconnected from its Git account. The Cloudflare OAuth connection cannot create API tokens.
- A least-privilege Cloudflare token must be created outside chat and stored as GitHub Actions secret `CLOUDFLARE_API_TOKEN`; store `CLOUDFLARE_ACCOUNT_ID` as a repository variable; then explicitly run the guarded Preview workflow or enable the automatic Preview variable after manual acceptance.
- Demo mode remains the default. Live Auth, catalogue, checkout, orders, restaurant operations and payment features remain separately gated.
- The 3D/AR menu viewer, AI phone/WhatsApp call center, payment gateway/capture/refund, subscriptions, courier dispatch/tracking, table QR/session management and automated notifications are not operational services.

## Next release sequence

1. Preserve main and keep CI/Worker smoke checks green.
2. Resolve the Cloudflare GitHub provider connection and configure the least-privilege Preview credentials securely. Deploy only the demo-mode Preview Worker.
3. Run browser/mobile acceptance against Preview and hosted Staging with synthetic customer, owner/manager/editor/admin identities and a synthetic restaurant. Verify image upload/delete/render, Auth, delivery/dine-in checkout, price tampering, idempotency and order lifecycle.
4. Obtain human security sign-off for the 11 Staging SECURITY DEFINER Advisor warnings, and rehearse backup/restore and migration rollback.
5. Reconcile Production's entire migration history and historical ACL baseline as one ordered plan. Do not apply Production DDL or turn on live flags until all acceptance/release checks are signed off.
6. Add approved real restaurant content only after merchant verification of branches, hours, service areas, menus, prices and delivery zones.
7. Build 3D/AR, AI call center, payment gateway, dispatch, subscriptions and notifications as separately scoped phases.

## Hosted DAWQLY-Staging

Project ref: `mpgutfjcfuaudzddkuhw`, PostgreSQL 17.12, `ACTIVE_HEALTHY`.

- 32 hosted migration-ledger entries. The latest is version `20261224160930`, name `expand_gaza_service_areas`.
- All 22 public application tables have RLS enabled.
- `branches.service_area` accepts `north-gaza`, `gaza`, `deir-al-balah`, `khan-yunis` and `rafah`. The published-branch guard remains in place; old unclassified branches stay outside discovery until a restaurant verifies their governorate.
- The repository's clean local-reset ledger test expects the 31 current migration files. Staging retains one historical ingredient-removal ledger entry (`20261221155912`) that is not a separate migration file; no hosted ledger rows were manually rewritten.
- The hosted data inventory remains empty apart from reference currency rows: zero Auth users, restaurants, profiles, memberships, branches, categories, menu items, orders, payment destinations, payment submissions or evidence objects.
- The three manual-transfer migrations remain applied on Staging only. Transfer UI and checkout features remain gated OFF pending authenticated browser, storage and real-merchant acceptance.
- Supabase Advisor still reports 11 authenticated-callable SECURITY DEFINER warnings for documented RPC entrypoints. On 25 December, the SECURITY DEFINER function-by-function review SQL was run directly on hosted Staging inside a transaction ending in ROLLBACK and returned explicit PASS for 20 routines, fixed search paths, no anon/PUBLIC execute, documented authenticated grants, missing subject, anonymous identities, roles and cross-tenant/order-state boundaries. The 11 Advisor warnings remain visible; human exception sign-off remains open. The latest critical-severity Advisor query returned no critical findings.
- The new db/tests/production-acl-preflight-readonly.sql was run against Staging and Production inside READ ONLY transactions. Staging has no effective client-role TRUNCATE/REFERENCES/TRIGGER/MAINTAIN grants on current public tables; inherited supabase_admin default ACLs for future public objects remain a separate controlled-review item.

The five governorates are the branch-level discovery filter. Neighbourhoods and localities actually served by a restaurant are selected and maintained through that branch's delivery zones; the project does not claim a static global neighbourhood list is complete.

## Hosted DAWQLY-Production

Project ref: `ryilcsjaeykbtkcdmncr`, PostgreSQL 17.12, `ACTIVE_HEALTHY`.

- Production remains on its original two migration entries and 16 public tables; all 16 have RLS enabled.
- It does not have the orders/order_items schema, the five-governorate `service_area` column, payment tables or catalogue image storage.
- On 25 December, direct read-only counts confirmed 14 currency rows and zero Auth users, restaurants, memberships, branches, catalogue rows, orders or Storage objects.
- All 16 existing public tables have RLS enabled, but anon and authenticated each hold TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN on all 16 tables: 64 structural grants per role / 128 total. RLS does not prevent TRUNCATE. The read-only preflight also reports broad default ACL entries for both postgres and supabase_admin; these require review as part of full migration/default-ACL reconciliation.
- Production has two SECURITY DEFINER Advisor warnings (create_restaurant, set_restaurant_member). This remains a release blocker; do not apply only the ACL migration or enable live operations on this baseline.
- Its historical client-role table grants are broader than the intended least-privilege matrix, including TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN. RLS does not protect against TRUNCATE. This remains a release blocker; do not apply only the ACL migration or enable live operations on this baseline.
- Production has not received branch-area or payment migrations, seed data, permission changes, Auth configuration changes or feature-flag changes.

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

1. Cloudflare Workers is the only approved hosting target. The Nitro cloudflare-module bundle and Wrangler dry-run pass on main, but no DAWQLY Worker is deployed.
2. Cloudflare inventory has only the unrelated bybit-bridge Worker; no DAWQLY Worker, Pages project or custom domain exists.
3. Main CI retained artifact dawqly-cloudflare-preview-bundle (ID 17852033709, SHA-256 571590737b00a1b6cb5f04e75235ceb32e1e08cbf73aa9bccda786bfda8cb4fc). It expires after one day and is not deployed. The Preview deployment job was skipped by design.
4. The demo Preview workflow requires GitHub Actions secret CLOUDFLARE_API_TOKEN, variable CLOUDFLARE_ACCOUNT_ID, and explicit manual opt-in or DAWQLY_CLOUDFLARE_PREVIEW_DEPLOY_ENABLED=true. The current connection could read Workers inventory but the token-verify endpoint returned HTTP 401; secret presence could not be inspected with the current GitHub read connector. Do not paste tokens into chat.
5. Production remains at two migration entries and 16 tables; it has no order/payment schema or business data. Its broad 128 structural client grants and default ACL entries require a complete reviewed plan.
6. Staging has 32 migration-ledger entries and 22/22 public tables with RLS; Auth users, restaurants, catalogue rows, orders and Storage objects remain zero.
7. Hosted real-user Auth, browser checkout and full restaurant pilot acceptance remain open.
8. Staging SECURITY DEFINER review passed inside ROLLBACK but the 11 Advisor warnings require human exception sign-off; Production has two related warnings.
9. Manual bank/e-wallet transfer foundation is implemented but disabled. Payment gateway/capture/refund, subscriptions, automated notifications, AI call-center/WhatsApp, 3D/AR, QR/table sessions and courier tracking are not operational.

## Release sequence

1. Complete hosted Staging Auth/JWT/browser tests and a controlled synthetic catalogue acceptance.
2. Re-run the merged privileged-RPC review against hosted Staging and document the resulting Advisor state.
3. Store the narrowly scoped Cloudflare API token and account ID in GitHub Actions secure settings, then manually deploy the demo Preview Worker and verify its public routes, HTTPS, PWA, logs and rollback.
4. Rehearse Production backup/restore, migration and least-privilege ACL rollout; obtain explicit owner approval.
5. Build the remaining Phase 6–7 and 3D/AR/dispatch services as separate milestones.
6. Run a limited pilot; keep live Production flags disabled until the pilot launch checklist is signed off.

**Safety rule:** never copy service-role keys or privileged secrets into browser-visible `VITE_*` variables. Do not apply migrations, seed data or enable checkout in Production as part of this roadmap.

Current detailed snapshot: [verified project state after PR #147](docs/verified-project-state-2026-12-25-after-pr147.md). The read-only ACL preflight added by PR #145 is `db/tests/production-acl-preflight-readonly.sql`; the after-PR-144 and 24 December snapshots remain available as historical evidence.
