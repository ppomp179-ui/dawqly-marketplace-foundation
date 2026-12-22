# DAWQLY execution roadmap — verified 2026-12-22 after PR #92 merge

## Current release decision

**Not ready for public production launch or real customer orders.**

Authoritative evidence and the detailed route/database/hosting inventory: [final engineering report](docs/DAWQLY-FINAL-ENGINEERING-REPORT.md).

The current `main` branch contains the marketplace, secure-order and catalogue-image foundation. PR #89 added function-by-function `SECURITY DEFINER` boundary tests; PR #90 added per-account order-submission limits; PR #92 added tenant-scoped public restaurant/menu image storage and upload UI. All three are merged. The current main HEAD at this verification is `f568fbf49cb8338a186e49b6572e1f366f176c68`, with 23 ordered migrations. The repository CI, disposable PostgreSQL suite, local Supabase Auth/PostgREST integration and Cloudflare compatibility dry run passed for the PR #92 code before merge. The post-merge main CI, local Supabase Auth/PostgREST integration and Cloudflare dry run all passed. The Preview deployment was skipped by the intentional safety guard.

This is a major engineering milestone, not an end-to-end production launch. Staging now has the order-rate-limit and catalogue-image migrations applied and verified. It still has no Auth users or restaurant/catalogue data. Production remains on its original two-migration baseline and has not been modified. The guarded Cloudflare Preview workflow remains skipped until secure credentials and explicit opt-in are configured; no DAWQLY Worker has been published. The blueprint's 3D/AR viewer, AI call center, payments, subscriptions, notifications, table sessions and courier tracking are not operational.

## Verified repository, CI and Staging state

- Main commit: `d4d9e7830282ca26711759291ce85ae755beb71a` (23 ordered migration files).
- PR #89 (SECURITY DEFINER review), PR #90 (per-account order limits) and PR #92 (catalogue image Storage) are merged.
- Main CI [51114129414](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51114129414): success.
- Main local Supabase Auth/PostgREST [51114129247](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51114129247): success.
- Main Cloudflare Workers compatibility dry run [51114129138](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51114129138): success.
- Main Cloudflare Preview deployment [51114129507](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51114129507): skipped by safety gate; no deployment took place.
- PR #92 exact merged source SHA `980d38caf5204cc8b7674435be520accaf66ae20`: all four checks passed, including 36 unit-test files / 267 tests, PostgreSQL migration/RLS/rollback, Supabase local Auth/PostgREST/Storage, and Worker dry run.

### Hosted DAWQLY-Staging

Project ref: `mpgutfjcfuaudzddkuhw`, PostgreSQL 17.12, `ACTIVE_HEALTHY`.

The three earlier forward migrations (publication_guard_advisory_lock, platform_admin_publication_readiness_metrics, align_ingredient_snapshot_contract) remain in the preserved hosted ledger. On 22 December 2026, two additional migrations were applied through Supabase's migration mechanism:

4. 20261221230000_order_submission_rate_limit.
5. 20261222100000_catalog_image_storage.

Staging now has 24 migration-ledger entries. The historical two-entry split for ingredient customization was preserved; no migration-ledger rows were rewritten manually. The two newest migrations are present and verified.

Read-only inventory after testing:

- 19 public application tables, RLS enabled on 19/19.
- 14 currency rows.
- Zero Auth users, restaurants, memberships, branches, categories, menu items, ingredients, modifier groups, addresses, orders or order items.
- The dawqly-public-catalog Storage bucket is public for restaurant/menu imagery only, capped at 5 MiB with JPEG/PNG/WebP/AVIF; zero objects are present.
- restaurants.cover_image_path and menu_items.image_path are present.
- Storage object RLS is enabled; no Storage object SELECT policies exist. The only DAWQLY catalogue object policies are tenant-scoped INSERT and DELETE.
- No Edge Functions registered.
- anon has no table-write privileges; client roles have zero TRUNCATE, REFERENCES or TRIGGER privileges on public application tables.

Hosted Staging SQL tests passed for: ingredient snapshots/idempotency/price invariance, delivery and dine-in checkout, branch eligibility and order lifecycle, modifier tenant isolation, platform-admin moderation, publication readiness/advisory locking, anonymous Auth limits, Auth profiles, customer addresses, SECURITY DEFINER ACL/search_path, tenant isolation, negative checkout validation, order indexes, read-policy consolidation and schema/RPC smoke checks. Synthetic fixtures were rolled back; Staging remains empty of test customers, restaurants and orders. The two latest Staging tests also passed: the order-submission rate-limit suite (including rolling windows, retry exemption, cross-account isolation and failed-validation exemption), and catalogue-image Storage RLS tests (owner/manager/editor scopes, cross-tenant denial, and no object listing). The merged SECURITY DEFINER function-by-function review also returned an explicit PASS on hosted Staging; all synthetic records were rolled back.

Staging still reports seven authenticated-callable SECURITY DEFINER RPC warnings. The merged function-by-function review passed on Staging and the definitions use fixed search_path, deny anon execution and contain role/tenant checks. Keep the warnings in the formal security register rather than suppressing them or revoking required API execution grants; real hosted Auth/browser acceptance is still open. Fourteen unused-index notices are informational until a representative workload exists.

### Production

The connected `DAWQLY-Production` project remains unchanged on its original two migration entries. The prior read-only inspection found 16 public tables with RLS enabled, 14 currency records, no Auth users/restaurants/catalogue/order data, broad historical table privileges and two authenticated SECURITY DEFINER warnings (`create_restaurant`, `set_restaurant_member`). No Production DDL, migration, seed, permission change, Auth setting or feature flag was performed.

Production has not received the order-rate-limit or catalogue-image migrations. Its current schema has no orders/order_items tables, no catalogue images and no restaurant data. No Production changes are authorized by this verification.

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
- [ ] Re-run the review against hosted Staging and refresh the Security Advisor register after the next approved staging migration rollout.
- [ ] Run hosted Staging Auth/PostgREST acceptance with disposable real Auth identities and actual JWTs.
- [ ] Rehearse backup/restore and the full forward/rollback sequence for Production.
- [ ] Reconcile Production's two-entry baseline and broad historical ACLs; deploy no schema until explicit release approval.

### Phase 3 — live public catalogue

<badge color="warning">Code present; no live catalogue data</badge>

- [x] Public PostgREST catalogue reader with response validation and pagination.
- [x] Published restaurant listing and slug-based restaurant detail.
- [x] Public data is read-only and does not silently fall back to demo content on errors.
- [x] Tenant-scoped restaurant cover/menu item image upload and public rendering code is merged; hosted Storage enablement remains a Staging gate.
- [ ] Apply the catalogue image migration and bucket only to Staging, then accept owner/manager/editor role boundaries before considering Production.
- [x] Tenant-scoped cover/menu image paths, Storage RLS and restaurant-workspace image upload UI are implemented in main.
- [ ] Apply the catalogue-image migration and bucket configuration to Staging through the approved release process; test hosted upload/delete/read policies.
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
- [ ] Complete hosted Auth/JWT and browser acceptance for the already-migrated order-rate-limit and Storage controls using separate owner/manager/editor/customer identities.
- [ ] Complete hosted browser tests with real customer and restaurant accounts.
- [ ] Add table/seat references, table QR/session management and waiter/table assignment.
- [ ] Select and integrate an approved payment provider: payment authorization, capture, cancellation, refund and reconciliation.
- [ ] Define operational cancellation, rejection, out-of-stock, refund and dispute procedures.

### Phase 6 — administration, subscriptions, payments and notifications

<badge color="warning">Partially implemented</badge>

- [x] Platform-admin restaurant moderation and approval.
- [x] Database-derived branch/category/menu readiness counts and publish eligibility.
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
- [ ] Select a preview host, configure public Supabase URL/publishable key, HTTPS and secure server-side secrets.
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
7. The seven Staging SECURITY DEFINER warnings have passed the merged function-by-function SQL review on hosted Staging; real Auth/browser acceptance and final documented exception sign-off remain outstanding.
8. Payments, subscriptions, notifications, AI call-center/WhatsApp, 3D/AR, QR/table sessions and courier tracking are unbuilt.

## Release sequence

1. Complete hosted Staging Auth/JWT/browser tests and a controlled synthetic catalogue acceptance.
2. Re-run the merged privileged-RPC review against hosted Staging and document the resulting Advisor state.
3. Store the narrowly scoped Cloudflare API token and account ID in GitHub Actions secure settings, then manually deploy the demo Preview Worker and verify its public routes, HTTPS, PWA, logs and rollback.
4. Rehearse Production backup/restore, migration and least-privilege ACL rollout; obtain explicit owner approval.
5. Build the remaining Phase 6–7 and 3D/AR/dispatch services as separate milestones.
6. Run a limited pilot; keep live Production flags disabled until the pilot launch checklist is signed off.

**PWA clarification:** the current service worker caches the static app shell and offline fallback only. It does not support offline private data, offline order placement or synchronization.

**Safety rule:** never copy service-role keys or privileged secrets into browser-visible `VITE_*` variables. Do not apply migrations, seed data or enable checkout in Production as part of this roadmap.
