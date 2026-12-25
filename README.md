# DAWQLY Marketplace

> **Verified 25 December 2026 against GitHub CI, Supabase Staging/Production, and Cloudflare inventory.**
> Latest main: 88464d8c9ed02838aa86f1ef35cfa5ee78725ce2 (PR #148 is documentation-only). Latest application/security code change: 1398ff471c517283fbedb5ebbe9af4a0afd6cc28 (PR #147).
> PR #140 fixed the empty SSR stylesheet URL and upgraded GitHub Actions dependencies. PRs #141–#143 added Chromium coverage for routes, key interactions, account/Auth-disabled messaging, Arabic search, service-area filters, and route-wide link/button integrity.
> PR #144 added a root hydration-ready marker so Chromium waits for the client application before interacting after navigation. PR #145 added the read-only Production ACL preflight to disposable PostgreSQL migration CI. PR #146 and PR #148 refreshed the reference documentation.
> PR #147 fixed two CSP blockers: the configured Supabase origin is allowed for public catalogue images, and Cloudflare Turnstile's required script/frame origin is allowed without widening production connect-src or enabling unsafe-eval.
> Main CI after PR #148 [51802549036](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51802549036) passed: no vulnerabilities in 517 packages, TypeScript, ESLint, Prettier, **53 Vitest files / 394 tests**, Worker smoke and Chromium. Cloudflare dry-run [51801438602](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51801438602) passed for the application-code change.
> Latest demo Worker artifact: dawqly-cloudflare-preview-bundle (ID 17853939739, SHA-256 0dee2fb2ad67c2818d62d8b076582b3587b7fa91e0c2714809431d4bf0db305d). It is a CI artifact, **not a deployed site**. The Preview deployment job remains skipped by the explicit safety gate.
> **DAWQLY is not Production-ready.** Staging has its migrated schema and RLS but zero hosted users, restaurants, catalogue records, orders or Storage objects. Production is still on two migrations and retains broad structural client privileges on all 16 public tables. No hosted schema, data, feature flag or Production resource was changed.
> Current handover: [verified project state after PR #147](docs/verified-project-state-2026-12-25-after-pr147.md).

DAWQLY (ذوقلي) is an Arabic-first, bilingual, multi-restaurant marketplace foundation for Gaza, Palestine. The application uses React 19, TypeScript, TanStack Start/Router, TanStack Query, Vite and Tailwind CSS v4.

## Current application state

Demo mode remains the default. The application has several implemented features behind independent opt-in gates:

- **Demo marketplace:** fictional restaurant/menu fixtures and a browser-local cart draft for preview. It does not create real orders.
- **Live public catalogue:** when VITE_DAWQLY_CATALOG_MODE=live is configured, the homepage, directory and restaurant detail routes read published catalogue records through a read-only Supabase/PostgREST adapter. Loading, error, empty and not-found states are explicit; a failed live query does not silently fall back to demo fixtures. The location selector filters demo and live discovery by the five official Gaza Strip governorates: North Gaza, Gaza, Deir al-Balah, Khan Yunis and Rafah. Restaurant details, eligible branches, branch-specific hours/delivery zones and cart revalidation use the same selected governorate. Restaurant owners/managers assign a governorate to each branch in the workspace; an unclassified legacy branch is excluded from area results and cannot be newly published until classified. This is a governorate-level discovery filter; the actual neighbourhoods/localities served by each branch remain restaurant-managed delivery zones, rather than a hard-coded global list. The five-value constraint is applied on Staging only; Production still has no `service_area` column.
- **Customer accounts:** bilingual sign-up/sign-in, email-confirmation handling, tab-scoped session restore/refresh and logout are behind VITE_DAWQLY_AUTH_MODE=live.
- **Guest Auth foundation:** a CAPTCHA-protected Supabase Anonymous Auth session can be created from the checkout UI when VITE_DAWQLY_GUEST_CHECKOUT=true and a public Turnstile site key is configured. The session uses the same authenticated customer order path and is restricted by database guards from creating restaurants, managing memberships or changing restaurant order status. Guest sessions are tab-scoped and are not recoverable after logout or browser storage is cleared. The UI remains hidden by default.
- **Customer profile and saved addresses:** profile editing and private address CRUD are implemented using authenticated requests and ownership policies.
- **Customer order history:** a read-only account panel and /orders page are implemented behind VITE_DAWQLY_ORDER_HISTORY_MODE=live. They display server-stored order/item snapshots and status; they do not submit orders.
- **Live cart and checkout UI:** /cart renders the live cart/checkout view when live catalogue mode is selected. Delivery orders submit menu/modifier IDs, branch, delivery zone and address details to the secure submit_order RPC. Dine-in orders use a separate submit_dine_in_order RPC and send no delivery zone/address; the server derives prices and keeps delivery fees at zero. The branch must explicitly enable dine-in (new branches default to disabled). The submission gate remains OFF until VITE_DAWQLY_LIVE_CHECKOUT=true, Auth is enabled, the session is valid, and the required backend migrations have passed hosted Staging and Production release gates.
- **Restaurant workspace:** the code includes restaurant/branch, category/menu, ingredients, modifier groups/options, business-hours and delivery-zone management, branch-level dine-in opt-in, plus a role-gated order queue. Delivery orders use the restaurant-managed out-for-delivery stage; dine-in orders move from ready directly to completed/served. Successful status changes are recorded in a protected audit log with the actor and before/after states; the log is readable by restaurant owners/managers only. A platform-admin moderation page and approval RPCs are also implemented; approval requires a complete published catalogue. These features depend on the post-baseline backend migrations and are not operational against the current Production database.
- **Catalogue image uploads:** tenant-scoped restaurant-cover/menu-item upload and public rendering are implemented in `main`. The schema and `dawqly-public-catalog` bucket are present on Staging, but the bucket is empty and hosted browser upload/tenant-isolation acceptance is outstanding. Production still lacks those image columns and bucket.
- **Manual bank/e-wallet transfer:** the database foundation, typed API, customer transfer panel, restaurant destination/review screens and platform-admin verification UI are now merged into `main`. All flows remain feature-gated off; manual bank/wallet evidence is not itself proof of payment, and the restaurant must match the actual ledger reference, exact amount and currency before accepting an order.

Never put a service-role key or any privileged secret in a VITE_* variable. Browser configuration must use a Supabase publishable key (or the supported legacy anon key).

## Latest verified hosted environment snapshot — 2026-12-25

### DAWQLY-Staging

- Project `mpgutfjcfuaudzddkuhw` is healthy on PostgreSQL 17.12.
- Hosted migration ledger: 32 entries; the latest entry is `20261224160930 expand_gaza_service_areas`. The repository's clean-reset ledger test covers 31 current migration files; Staging preserves one historical ingredient-removal ledger entry that is not a separate repository migration file.
- All 22 public application tables have RLS enabled.
- Three payment migrations are applied: `manual_transfer_payment_foundation` (ledger version `20261223155957`), `payment_rls_and_fk_optimization` (`20261223160905`), and `payment_evidence_upload_cap` (`20261223184228`).
- The payment foundation includes `restaurant_payment_methods`, `payment_submissions`, `orders.payment_method_id`, and a private 5 MiB evidence bucket. A server-side Storage trigger shares the payment-submission advisory lock, requires the signed-in order customer, rejects further uploads after transfer submission, and caps evidence at five files per order.
- Ten payment foreign-key covering indexes are installed. Authenticated payment destination/submission read policies and destination update policy are consolidated without widening access; anonymous verified-destination visibility remains a separate policy.
- The hosted manual-transfer fraud/RLS suite, payment index/policy suite, and the evidence-upload cap assertions passed inside transactions ending in `ROLLBACK`.
- Branch-area migration `20261224145856` adds the nullable `branches.service_area` field, the first supported-region check, a not-valid guard requiring a region on published branches, and a partial discovery index. Follow-up migration `20261224160930` expands the check to all five governorates without removing the legacy NULL state or the publication guard. The guarded rollback refuses to remove Khan Yunis/Rafah while branches use either value. SQL and direct PostgREST integration tests cover all five areas, reject unsupported values and preserve tenant isolation; all synthetic fixtures are rolled back.
- Staging's historical migration ledger contains a preserved intermediate ingredient-removal entry (`20261221155912`) that is not a separate migration file in the current repository. The ledger was not manually rewritten; the clean local reset passes the repository's migration-ledger test.
- Current data inventory: 14 currency rows; zero Auth users, restaurants, profiles, memberships, branches, categories, menu items, orders, payment destinations, payment submissions or receipt objects. There is no real merchant or customer data in Staging.
- Supabase Advisor reports 11 authenticated-callable SECURITY DEFINER warnings for documented admin/onboarding/checkout/order entrypoints. On 25 December, db/tests/security-definer-rpc-review.sql was executed directly on Staging and returned SECURITY DEFINER function-by-function review checks passed. It checked 20 routines plus negative subject, anonymous identity, role and cross-tenant/order-state cases and ended with ROLLBACK. The 11 Advisor warnings remain visible for documented human exception sign-off; a passing negative test does not remove the warnings or replace sign-off. No critical-severity finding was returned in the latest critical query.
- A new read-only release preflight, db/tests/production-acl-preflight-readonly.sql, was executed in BEGIN TRANSACTION READ ONLY / ROLLBACK on Staging and Production. Staging has no effective TRUNCATE, REFERENCES, TRIGGER or MAINTAIN grants to anon or authenticated on current public tables. It does show inherited/default privileges attached to the Supabase-managed supabase_admin owner for future public objects; those defaults are not the same as current effective table grants and need a controlled review before future objects are created.

### DAWQLY-Production

- Project ryilcsjaeykbtkcdmncr is ACTIVE_HEALTHY on PostgreSQL 17.12.
- Production retains its original two migration entries and 16 public tables; all 16 have RLS enabled. It has no orders/order_items schema, branches.service_area, payment tables, payment evidence bucket or catalogue image bucket.
- Direct read-only row counts on 25 December found 14 currency rows and zero Auth users, restaurants, memberships, branches, categories, menu items, orders or Storage objects.
- The direct ACL audit found that both anon and authenticated have effective TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN privileges on all 16 public tables: 64 such grants per role, 128 total. RLS does not protect against TRUNCATE; Production remains blocked.
- The Production Security Advisor reports two authenticated-callable SECURITY DEFINER warnings (create_restaurant and set_restaurant_member). The read-only preflight also exposed broad default ACL entries for both postgres and Supabase-managed supabase_admin; defaults must be reconciled as part of the ordered ACL plan, not with an isolated change.
- No Production DDL, data, ACL, Auth setting, feature flag, seed or Storage object was changed.

### Hosting and launch status

- The Cloudflare account currently lists only the unrelated bybit-bridge Worker. No DAWQLY Worker, Pages project or custom domain exists; bybit-bridge was not changed.
- Main CI 51795675128 retained the generated bundle as dawqly-cloudflare-preview-bundle, artifact ID 17852033709, 820,010 bytes, SHA-256 571590737b00a1b6cb5f04e75235ceb32e1e08cbf73aa9bccda786bfda8cb4fc, with one-day retention. This is not a deployment.
- Cloudflare compatibility dry-run 51795675169 passed. The actual Preview deployment job 51795675158 was skipped by the workflow's explicit safety gate.
- The workflow requires secret CLOUDFLARE_API_TOKEN, variable CLOUDFLARE_ACCOUNT_ID, and either manual workflow_dispatch approval or DAWQLY_CLOUDFLARE_PREVIEW_DEPLOY_ENABLED=true. GitHub Actions secret names/values could not be inspected through the current read connector, so their presence is unknown, not assumed absent.
- Cloudflare's Worker-script inventory read succeeded. The connected session's /user/tokens/verify call returned HTTP 401, and no token was created. A least-privilege token must be configured by the repository/account owner in GitHub Actions secure settings; never paste it into chat.
- A previous Cloudflare Builds provider-connection attempt returned 404 / error 8000008. The Preview workflow does not depend on that connection if the required GitHub Actions secret and variable are configured.
- The route smoke suite covers all eight declared application pages, including `/orders` and `/platform-admin`, plus the root 404 fallback for unknown URLs (PRs #109 and #110). PRs #120–#124 additionally verify SSR route rendering, internal-link resolution, accessible names for all rendered buttons/links/form controls and the absence of initially disabled buttons across the eight route renders. Supabase Local/PostgREST tests cover the five-governorate discovery filter and reject unsupported areas.
- No authenticated browser/mobile acceptance against a deployed Preview and hosted Staging has been completed. PRs #125–#134 add component interaction tests for search, customization, cart controls, order transitions, admin publication, restaurant settings/workspace content and account actions, but mocked API tests do not replace live browser acceptance. A real restaurant onboarding, customer order, image upload and transfer journey remains a release gate.
- The 3D/AR menu and AI call-center/voice agent remain future product phases, not delivered runtime features.

See [the manual-transfer implementation and Staging verification report](docs/manual-transfer-payments-2026-12-23.md) and [the route, interaction and launch-readiness audit](docs/phase3-route-interaction-launch-readiness-audit-2026-12-23.md).

## What is not operational yet

- **Manual bank/wallet transfer:** the database, typed API and customer/restaurant/admin UI are merged into `main` via PRs #104–#106; PR #108's receipt-upload hardening is included in PR #104. All three payment migrations are applied to DAWQLY-Staging only. PostgreSQL, Supabase Local Auth/PostgREST, hosted SQL/RLS, UI CI and Cloudflare Workers dry-run checks passed on the verified code heads. The live flag remains off until authenticated browser, Storage and real merchant acceptance pass. Production has not been migrated.

- The connected Production database has no Auth users, restaurants, memberships, branches, categories, menu items or order records. The live catalogue therefore has no restaurant data to display.
- The order schema and submit_order/transition_order_status RPCs, including the out_for_delivery state, are in repository migrations, not in Production. Customer order history, live checkout submission and the restaurant order queue must remain disabled for Production.
- Production currently grants anon and authenticated TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN on all 16 inspected public tables (128 effective structural grants total). RLS does not govern TRUNCATE. The least-privilege ACL migration exists in the repository but is not applied. The read-only diagnostic also shows broad future defaults for postgres and supabase_admin; reconcile these carefully as part of a complete migration/default-ACL plan. This is a release blocker; do not enable live operations before the exact migration chain is staged and verified.
- Guest checkout is implemented behind default-off environment flags, but is not operational in a public deployment until Anonymous Sign-Ins and Turnstile CAPTCHA are configured in the hosted Supabase Auth settings and a real public site key is supplied.
- Table/seat assignment and table QR/session management are not implemented. Payment gateway/capture/refund, courier assignment/location tracking, automated restaurant/customer notifications, AI phone/WhatsApp agent and 3D/AR menu viewer are not implemented as operational services.
- The PWA provides a cached static shell and offline fallback only. It does not persist private records or support offline ordering/synchronization.
- Public deployment and production publication have not been verified.
- Catalogue image schema and public bucket are now present on Staging, but no authenticated restaurant owner/manager/editor has completed the hosted browser upload test and the bucket is empty. Production does not have the image schema or bucket.

## Historical backend state — 2026-12-22 after PR #92

The connected DAWQLY-Staging and DAWQLY-Production Supabase projects are both ACTIVE_HEALTHY on PostgreSQL 17.12.

The current main branch contains 23 ordered migration files. Hosted Staging now has 24 migration-ledger entries: its historic 22-entry ledger was preserved, then the following two forward migrations were applied through Supabase's migration mechanism on 22 December 2026:

- 20261222170614 order_submission_rate_limit
- 20261222170630 catalog_image_storage

The Staging database has 19 public application tables and RLS enabled on 19/19. It still contains zero Auth users, restaurants, memberships, branches, categories, menu items, orders or order items. The public catalogue Storage bucket dawqly-public-catalog is configured for JPEG/PNG/WebP/AVIF, 5 MiB maximum, and currently contains zero objects. The image columns restaurants.cover_image_path and menu_items.image_path now exist in Staging.

Production remains untouched on its original two migration entries, with no restaurant/profile/membership data and no orders schema. It has not received either of the latest migrations, image columns or Storage bucket.

The latest read-only Supabase Advisor scan reports seven authenticated-callable SECURITY DEFINER functions in Staging and two in Production. The Staging inventory includes `admin_list_restaurants`, `admin_set_restaurant_publication`, `create_restaurant`, `set_restaurant_member`, `submit_dine_in_order`, `submit_order` and `transition_order_status`; their intended authenticated API access is covered by the merged RPC review and negative SQL tests. These warnings are not suppressed and still require hosted acceptance. Production remains on its original two-migration baseline, where the two warnings are `create_restaurant` and `set_restaurant_member`.

See [docs/verified-project-state-2026-12-21-after-pr79.md](docs/verified-project-state-2026-12-21-after-pr79.md) for the latest Staging regression result and release gates, plus docs/production-readiness-audit-2026-12-20.md and docs/production-release-gates-2026-12-19.md for the historical Production evidence.

## PWA and offline behavior

The installable PWA shell is implemented. The browser theme color, manifest, SVG favicon, application icon and bilingual offline page use the approved DAWQLY palette. The service worker shell cache is versioned as `dawqly-shell-v2`, which replaces the prior cached branding assets. App navigation remains network-first and shows the offline page when the network is unavailable. Only same-origin static assets under `/assets/` and the explicit shell list are eligible for caching; API and PostgREST paths are excluded. Restaurant, menu, customer, cart and order data are not persisted by the service worker, so this is an offline fallback—not offline ordering or data synchronization.

A regression test checks that every manifest icon and service-worker pre-cache entry exists in the repository, and that the offline page retains its bilingual retry message.

## Historical verification — 2026-12-22 after hosted Staging migrations

The current main HEAD is f568fbf49cb8338a186e49b6572e1f366f176c68. PRs #89, #90 and #92 are merged.

Pre-merge PR #92 verification on source SHA 980d38caf5204cc8b7674435be520accaf66ae20 passed all four checks: CI (36 test files / 267 tests), disposable PostgreSQL migration/RLS/rollback, local Supabase Auth/PostgREST/Storage, and Cloudflare compatibility dry run. Main CI, local Supabase and Cloudflare dry-run checks also passed after the code merge. Cloudflare Preview deployment was skipped by the safety guard; it was not deployed.

Hosted DAWQLY-Staging (mpgutfjcfuaudzddkuhw):

- ACTIVE_HEALTHY, PostgreSQL 17.12; 24 migration-ledger entries.
- Applied order_submission_rate_limit and catalog_image_storage as the two newest forward migrations.
- 19/19 public application tables have RLS enabled.
- The order submission rate-limit SQL suite passed; the catalogue-image Storage/RLS role-boundary suite completed without SQL errors; the merged SECURITY DEFINER function-by-function review returned an explicit PASS.
- Post-test inventory: zero Auth users, restaurants, branches, categories, menu items, profiles, memberships, orders and order items. The new public Storage bucket is correctly configured and contains zero objects.
- Storage object RLS is enabled, and there are no Storage object SELECT policies. Only the intended tenant-scoped INSERT and DELETE policies exist for the catalogue bucket.
- Supabase Advisor still reports 11 authenticated-callable SECURITY DEFINER warnings; the repository function-by-function review and negative Staging SQL/HTTP tests passed, but final human exception sign-off and hosted Auth/browser acceptance remain required.

Hosted DAWQLY-Production (ryilcsjaeykbtkcdmncr) remains ACTIVE_HEALTHY and unchanged with its original two migration entries. It has no orders schema, no restaurant/catalogue/profile/membership data, and no image columns or catalogue Storage bucket. No Production migration, DDL, seed, grant, Auth setting or feature flag was changed.

Cloudflare Worker inventory still contains only the unrelated bybit-bridge; no DAWQLY Worker is deployed. The Preview workflow remains gated behind secure GitHub Actions token/account configuration and explicit opt-in.

**Release decision:** Staging's database schema and the image/abuse-control migrations are now installed and have passed transactional SQL/RLS tests, but Staging is still empty. Do not enable live checkout or announce a public launch until a real restaurant and separate hosted Auth identities have been accepted through browser/mobile flows, and Cloudflare Preview has been deliberately deployed and verified. Production release remains a separate later gate.

## Historical verification — 2026-12-21 after PR #83

The current main HEAD is `805b070e586b94c206162d5aa4c51dc93cb8a8d5`, a documentation-only verification update after PR #83. The latest application/hosting merge is PR #83 at `d3ae54b740a53b2663114f9471e7d9ec6d597c54`. PRs #79–#83 are merged.

- Main CI after the report update [50865037734](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50865037734): success.
- Main Cloudflare Workers dry run on the PR #83 merge [50864780052](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50864780052): success.
- Main Cloudflare Preview deployment workflow [50864780040](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50864780040): skipped by the default safety guard. This is expected until secure credentials and an explicit opt-in are configured.
- PR #83 CI [50864591361](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50864591361) and Cloudflare dry run [50864591422](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50864591422): both passed before merge.

Nitro generates the `cloudflare-module` Worker output; Wrangler reads `.output/server/wrangler.json` and packaged 43 static assets (about 1.93 MiB before gzip) in the verified dry run. This is not a live deployment.

The intended hosting target is Cloudflare Workers only. There is no DAWQLY Pages project, no DAWQLY Worker deployed yet and no custom domain/zone connected to this Cloudflare account. The unrelated `bybit-bridge` Worker was not modified. The account's `workers.dev` subdomain is `bdh39058`; the reserved Preview Worker name is `dawqly-marketplace-preview`. Its expected URL `https://dawqly-marketplace-preview.bdh39058.workers.dev` is not active yet.

The gated workflow is merged at `.github/workflows/cloudflare-preview-deploy.yml`. It deploys only from `main` after a manual `deploy_preview=true` input or the repository opt-in variable `DAWQLY_CLOUDFLARE_PREVIEW_DEPLOY_ENABLED=true`. It requires the GitHub Actions secret `CLOUDFLARE_API_TOKEN` and variable `CLOUDFLARE_ACCOUNT_ID`. The connected Cloudflare OAuth session cannot read/create user API tokens (403 for API Tokens Read/Write), so those credentials must be created/stored through the Cloudflare and GitHub secure settings UI, never pasted into chat or committed. See [the Cloudflare Preview runbook](docs/cloudflare-preview-deployment.md).

Hosted DAWQLY-Staging (`mpgutfjcfuaudzddkuhw`) remains healthy with 22 migration-ledger entries, 19/19 public application tables protected by RLS, no anonymous table writes, no client structural privileges and no synthetic users/restaurants/orders left after SQL tests. Production remains unchanged on its original two-migration baseline; no Production DDL, seed, grant change, Auth setting or live feature flag has been changed.

Hosted real-user Auth/JWT/browser acceptance, approved catalogue data, review of seven Staging SECURITY DEFINER warnings, the first Cloudflare Preview publish and Production release review remain outstanding. The 3D/AR menu, AI phone/WhatsApp call center, payment gateway, subscriptions, courier dispatch/tracking, table QR/session management and operational notifications are not implemented.

See [the complete verified state report](docs/verified-project-state-2026-12-21-after-pr83.md) and [roadmap.md](roadmap.md) for the Phase 0–8 plan and release gates.

## Local development

Use Bun 1.4.5 or a compatible Bun release:

    bun install --frozen-lockfile
    bun run dev

Useful checks:

    bun run typecheck
    bun run lint
    bun run format:check
    bun run test
    bun run build

Do not edit src/routeTree.gen.ts; TanStack Router generates it.

## Disposable SQL verification

scripts/verify-checkout-local.sh creates a temporary local PostgreSQL cluster with a private Unix socket, applies the reviewed schema and checkout migrations, runs the SQL/RLS/idempotency tests, then removes the cluster. It does not read DATABASE_URL or accept a Production connection.

    bash scripts/verify-checkout-local.sh

The repository also contains a disposable Supabase CLI workflow that starts local Auth and PostgREST and runs HTTP integration tests. Neither local workflow substitutes for hosted staging with real project configuration. Never run repository migrations against Production without schema reconciliation, staged verification, a verified backup/rollback plan and an approved release window.

## Project references

- ARCHITECTURE.md — system architecture and integration boundaries.
- roadmap.md — project status and remaining release gates.
- docs/staging-acceptance-2026-12-22.md — hosted Staging migrations, Storage RLS and rollback-safe SQL acceptance results.
- docs/phase-2-public-catalog-ui.md — live catalogue configuration.
- docs/secure-order-ci-verification.md — disposable checkout SQL verification evidence.
- docs/production-readiness-audit-2026-12-20.md — historical read-only Production findings and release blockers.
- docs/verified-project-state-2026-12-24-after-pr121.md — historical state snapshot after PR #121.
- docs/verified-project-state-2026-12-24-after-pr134.md — current repository, 51-file/377-test CI, interaction hardening, hosted Staging security review, Production and hosting verification.
- docs/verified-project-state-2026-12-21-after-pr79.md — current repository, Staging acceptance, Production and hosting verification after PR #79.
- docs/verified-project-state-2026-12-21-after-pr77.md — earlier historical snapshot; superseded by the after-PR-79 report.

- docs/verified-project-state-2026-12-25-after-pr144.md — historical state snapshot before PRs #145–#147.
- docs/verified-project-state-2026-12-25-after-pr147.md — current verified source of truth: latest main SHA, CSP fixes, CI, hosted Staging/Production security review and remaining launch blockers.
- db/tests/production-acl-preflight-readonly.sql — read-only report for RLS coverage, structural grants, SECURITY DEFINER function ACLs and default privileges; runs in READ ONLY / ROLLBACK and is wired into the disposable full-schema PostgreSQL CI path.
