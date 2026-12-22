# DAWQLY Marketplace

> **Verified 2026-12-21 after PR #87.** Current main: `805b070e586b94c206162d5aa4c51dc93cb8a8d5` (a documentation-only verification commit after the PR #83 deployment-path merge). PRs #79–#87 are merged: hosted checkout snapshot repair, verified phase roadmap, Auth session-race protection, DAWQLY PWA/brand alignment, a guarded Cloudflare Workers Preview deployment path, and fixed live-directory stale pagination/query state with regression tests. Main CI run [50867869944](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50867869944) and Cloudflare Workers dry run [50867870037](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50867870037) passed. The deployment workflow is intentionally skipped until secure Cloudflare credentials and an explicit opt-in are configured. No DAWQLY Worker is publicly deployed yet. It is **not production-ready**: Production remains on its original two-migration baseline, real hosted Auth/browser acceptance and live catalogue data remain outstanding. See [the latest verified state report](docs/verified-project-state-2026-12-21-after-pr87.md).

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

Never put a service-role key or any privileged secret in a VITE_* variable. Browser configuration must use a Supabase publishable key (or the supported legacy anon key).

## What is not operational yet

- The connected Production database has no Auth users, restaurants, memberships, branches, categories, menu items or order records. The live catalogue therefore has no restaurant data to display.
- The order schema and submit_order/transition_order_status RPCs, including the out_for_delivery state, are in repository migrations, not in Production. Customer order history, live checkout submission and the restaurant order queue must remain disabled for Production.
- The Production database currently grants broad table privileges to both anon and authenticated, including TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN on the 16 inspected public tables. RLS does not govern TRUNCATE. The least-privilege ACL migration exists in the repository but is not applied. This is a release blocker; do not enable live operations before the exact migration chain is staged and verified.
- Guest checkout is implemented behind default-off environment flags, but is not operational in a public deployment until Anonymous Sign-Ins and Turnstile CAPTCHA are configured in the hosted Supabase Auth settings and a real public site key is supplied.
- Table/seat assignment and table QR/session management are not implemented. Payment gateway/capture/refund, courier assignment/location tracking, automated restaurant/customer notifications, AI phone/WhatsApp agent and 3D/AR menu viewer are not implemented as operational services.
- The PWA provides a cached static shell and offline fallback only. It does not persist private records or support offline ordering/synchronization.
- Public deployment and production publication have not been verified.

## Verified backend state (2026-12-21)

The connected Supabase project is healthy and uses PostgreSQL 17.12. Read-only inspection found 16 public tables with RLS enabled and 14 currency records. The migration ledger contains only:

- 20261217130527_dawqly_phase2_initial_schema
- 20261217130942_dawqly_currency_fk_index

The current main branch contains 21 ordered migration files in total (two original baseline migrations plus 19 later migrations). They cover secure order storage, checkout hardening, function/table ACLs, restaurant-creation rate limiting, Auth profiles and addresses, delivery lifecycle and order audit, policy/index hardening, anonymous-session boundaries, dine-in orders, ingredient customization, platform-admin moderation and readiness metrics, publication-readiness enforcement, advisory locking and the ingredient snapshot compatibility repair. The pending PR for order submission rate limiting adds a 22nd migration (5 orders per 10 minutes and 20 orders per 24 hours per Auth account, shared by delivery and dine-in). Hosted Staging has 22 migration-ledger entries because its historic ingredient feature was applied as two older steps; those entries were preserved and three forward migrations were applied through Supabase. Production still records only its original two migrations.

The latest read-only Production inspection found warnings for authenticated execution of the SECURITY DEFINER functions `create_restaurant` and `set_restaurant_member`. Their Production definitions use an empty `search_path` and ownership checks; later repository/Staging code adds anonymous-user restrictions and further role-boundary tests. The Production database has not received those later migrations.

See [docs/verified-project-state-2026-12-21-after-pr79.md](docs/verified-project-state-2026-12-21-after-pr79.md) for the latest Staging regression result and release gates, plus docs/production-readiness-audit-2026-12-20.md and docs/production-release-gates-2026-12-19.md for the historical Production evidence.

## PWA and offline behavior

The installable PWA shell is implemented. The browser theme color, manifest, SVG favicon, application icon and bilingual offline page use the approved DAWQLY palette. The service worker shell cache is versioned as `dawqly-shell-v2`, which replaces the prior cached branding assets. App navigation remains network-first and shows the offline page when the network is unavailable. Only same-origin static assets under `/assets/` and the explicit shell list are eligible for caching; API and PostgREST paths are excluded. Restaurant, menu, customer, cart and order data are not persisted by the service worker, so this is an offline fallback—not offline ordering or data synchronization.

A regression test checks that every manifest icon and service-worker pre-cache entry exists in the repository, and that the offline page retains its bilingual retry message.

## Current verification — 2026-12-21 after PR #83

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
- docs/phase-2-public-catalog-ui.md — live catalogue configuration.
- docs/secure-order-ci-verification.md — disposable checkout SQL verification evidence.
- docs/production-readiness-audit-2026-12-20.md — historical read-only Production findings and release blockers.
- docs/verified-project-state-2026-12-21-after-pr79.md — current repository, Staging acceptance, Production and hosting verification after PR #79.
- docs/verified-project-state-2026-12-21-after-pr77.md — earlier historical snapshot; superseded by the after-PR-79 report.
