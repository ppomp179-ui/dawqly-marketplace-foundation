# DAWQLY Marketplace

> **Verified 2026-12-23 against GitHub and the connected Cloudflare account.** Current `main`: `91abc3c3557e623bd8d6cbc5c1e18ff18b3ebc6a`. PRs #104–#106 form a new manual bank/wallet transfer stack and remain draft/unmerged in dependency order: #104 database foundation, #105 typed API, #106 customer/restaurant/platform-admin UI. PR #104 passed CI, disposable PostgreSQL migration/rollback and local Supabase Auth/PostgREST; PR #105 passed full CI and Cloudflare dry-run; PR #106 passed full CI (build, typecheck, lint, format, Vitest) and Cloudflare dry-run on its recorded code head `4e9e93aa9c3ad8cb0df0d670a1a515bf43987b30`. Checkout fixes #102/#103 also remain draft. No PR in this stack is part of `main`; no DAWQLY migration was applied to Staging or Production for manual transfers; no merchant bank/wallet account or real transfer was configured; no DAWQLY Worker exists in the inspected Cloudflare account. The project remains **not production-ready**.

DAWQLY (ذوقلي) is an Arabic-first, bilingual, multi-restaurant marketplace foundation for Gaza, Palestine. The application uses React 19, TypeScript, TanStack Start/Router, TanStack Query, Vite and Tailwind CSS v4.

## Current application state

Demo mode remains the default. The application has several implemented features behind independent opt-in gates:

- **Demo marketplace:** fictional restaurant/menu fixtures and a browser-local cart draft for preview. It does not create real orders.
- **Live public catalogue:** when VITE_DAWQLY_CATALOG_MODE=live is configured, the homepage, directory and restaurant detail routes read published catalogue records through a read-only Supabase/PostgREST adapter. Loading, error, empty and not-found states are explicit; a failed live query does not silently fall back to demo fixtures.
- **Customer accounts:** bilingual sign-up/sign-in, email-confirmation handling, tab-scoped session restore/refresh and logout are behind VITE_DAWQLY_AUTH_MODE=live.
- **Guest Auth foundation:** a CAPTCHA-protected Supabase Anonymous Auth session can be created from the checkout UI when VITE_DAWQLY_GUEST_CHECKOUT=true and a public Turnstile site key is configured. The session uses the same authenticated customer order path and is restricted by database guards from creating restaurants, managing memberships or changing restaurant order status. Guest sessions are tab-scoped and are not recoverable after logout or browser storage is cleared. The UI remains hidden by default.
- **Customer profile and saved addresses:** profile editing and private address CRUD are implemented using authenticated requests and ownership policies.
- **Customer order history:** a read-only account panel and /orders page are implemented behind VITE_DAWQLY_ORDER_HISTORY_MODE=live. They display server-stored order/item snapshots and status; they do not submit orders.
- **Live cart and checkout UI:** /cart renders the live cart/checkout view when live catalogue mode is selected. Delivery orders submit menu/modifier IDs, branch, delivery zone and address details to the secure submit_order RPC. Dine-in orders use a separate submit_dine_in_order RPC and send no delivery zone/address; the server derives prices and keeps delivery fees at zero. The branch must explicitly enable dine-in (new branches default to disabled). The submission gate remains OFF until VITE_DAWQLY_LIVE_CHECKOUT=true, Auth is enabled, the session is valid, and the required backend migrations have passed hosted Staging and Production release gates.
- **Restaurant workspace:** the code includes restaurant/branch, category/menu, ingredients, modifier groups/options, business-hours and delivery-zone management, branch-level dine-in opt-in, plus a role-gated order queue. Delivery orders use the restaurant-managed out-for-delivery stage; dine-in orders move from ready directly to completed/served. Successful status changes are recorded in a protected audit log with the actor and before/after states; the log is readable by restaurant owners/managers only. A platform-admin moderation page and approval RPCs are also implemented; approval requires a complete published catalogue. These features depend on the post-baseline backend migrations and are not operational against the current Production database.
- **Catalogue image uploads:** tenant-scoped restaurant-cover/menu-item upload and public rendering are implemented in `main`. Hosted Staging and Production do not yet have `cover_image_path`, `image_path` or the `dawqly-public-catalog` bucket, so live upload remains disabled until the Staging migration and acceptance gate.

Never put a service-role key or any privileged secret in a VITE_* variable. Browser configuration must use a Supabase publishable key (or the supported legacy anon key).

## What is not operational yet

- **Manual bank/wallet transfer:** database, API and UI code is in draft PRs #104–#106 only. The feature is not in `main`, not applied to Staging/Production, and its live flag must remain off. Local database/HTTP workflows, #105 API CI, and #106 UI CI plus Cloudflare dry-run have passed on the recorded source heads. Any subsequent code change requires rerunning affected checks.

- The connected Production database has no Auth users, restaurants, memberships, branches, categories, menu items or order records. The live catalogue therefore has no restaurant data to display.
- The order schema and submit_order/transition_order_status RPCs, including the out_for_delivery state, are in repository migrations, not in Production. Customer order history, live checkout submission and the restaurant order queue must remain disabled for Production.
- The Production database currently grants broad table privileges to both anon and authenticated, including TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN on the 16 inspected public tables. RLS does not govern TRUNCATE. The least-privilege ACL migration exists in the repository but is not applied. This is a release blocker; do not enable live operations before the exact migration chain is staged and verified.
- Guest checkout is implemented behind default-off environment flags, but is not operational in a public deployment until Anonymous Sign-Ins and Turnstile CAPTCHA are configured in the hosted Supabase Auth settings and a real public site key is supplied.
- Table/seat assignment and table QR/session management are not implemented. Payment gateway/capture/refund, courier assignment/location tracking, automated restaurant/customer notifications, AI phone/WhatsApp agent and 3D/AR menu viewer are not implemented as operational services.
- The PWA provides a cached static shell and offline fallback only. It does not persist private records or support offline ordering/synchronization.
- Public deployment and production publication have not been verified.
- Catalogue image schema and public bucket are now present on Staging, but no authenticated restaurant owner/manager/editor has completed the hosted browser upload test and the bucket is empty. Production does not have the image schema or bucket.

## Verified backend state (2026-12-22 after PR #92)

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

## Current verification — 2026-12-22 after hosted Staging migrations

The current main HEAD is f568fbf49cb8338a186e49b6572e1f366f176c68. PRs #89, #90 and #92 are merged.

Pre-merge PR #92 verification on source SHA 980d38caf5204cc8b7674435be520accaf66ae20 passed all four checks: CI (36 test files / 267 tests), disposable PostgreSQL migration/RLS/rollback, local Supabase Auth/PostgREST/Storage, and Cloudflare compatibility dry run. Main CI, local Supabase and Cloudflare dry-run checks also passed after the code merge. Cloudflare Preview deployment was skipped by the safety guard; it was not deployed.

Hosted DAWQLY-Staging (mpgutfjcfuaudzddkuhw):

- ACTIVE_HEALTHY, PostgreSQL 17.12; 24 migration-ledger entries.
- Applied order_submission_rate_limit and catalog_image_storage as the two newest forward migrations.
- 19/19 public application tables have RLS enabled.
- The order submission rate-limit SQL suite passed; the catalogue-image Storage/RLS role-boundary suite completed without SQL errors; the merged SECURITY DEFINER function-by-function review returned an explicit PASS.
- Post-test inventory: zero Auth users, restaurants, branches, categories, menu items, profiles, memberships, orders and order items. The new public Storage bucket is correctly configured and contains zero objects.
- Storage object RLS is enabled, and there are no Storage object SELECT policies. Only the intended tenant-scoped INSERT and DELETE policies exist for the catalogue bucket.
- Supabase Advisor still reports seven authenticated-callable SECURITY DEFINER warnings; the repository review and staging SQL suite passed, but actual hosted Auth/browser acceptance remains required.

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
- docs/verified-project-state-2026-12-21-after-pr79.md — current repository, Staging acceptance, Production and hosting verification after PR #79.
- docs/verified-project-state-2026-12-21-after-pr77.md — earlier historical snapshot; superseded by the after-PR-79 report.
