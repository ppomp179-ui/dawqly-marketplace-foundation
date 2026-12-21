# DAWQLY Marketplace

> **Verified 2026-12-21 after PR #77.** Current main: `8360ee679925f76984e45b8e01c5ee6c166ec9b7`. The codebase includes the marketplace, customer and restaurant workflows, delivery/dine-in checkout RPCs, platform-admin restaurant moderation and database-enforced publication readiness with admin-side readiness metrics. It is **not production-ready**: hosted Staging has historical migration differences and a checkout snapshot mismatch now covered by a proposed forward-only repair, Production remains at its original baseline, and no public deployment is linked. See [the latest verified state report](docs/verified-project-state-2026-12-21-after-pr77.md).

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

The current main branch contains 20 ordered migration files in total (two original baseline migrations plus 18 later migrations). They include secure order storage, checkout hardening, function/table ACLs, restaurant-creation rate limiting, Auth profile creation, customer addresses, delivery lifecycle, order-status auditing, policy/index hardening, anonymous-session boundaries, dine-in orders, ingredient customization, platform-admin moderation, restaurant publication-readiness enforcement, deadlock-safe advisory locking and platform-admin publication-readiness metrics. The current PR adds migration 21, which reconciles the hosted ingredient-order snapshot shape with the client contract. Production still records only its original two migrations; none of the later migrations is applied there.

The latest read-only Production inspection found warnings for authenticated execution of the SECURITY DEFINER functions `create_restaurant` and `set_restaurant_member`. Their Production definitions use an empty `search_path` and ownership checks; later repository/Staging code adds anonymous-user restrictions and further role-boundary tests. The Production database has not received those later migrations.

See [docs/verified-project-state-2026-12-21-after-pr77.md](docs/verified-project-state-2026-12-21-after-pr77.md) for the latest Staging regression result and release gates, plus docs/production-readiness-audit-2026-12-20.md and docs/production-release-gates-2026-12-19.md for the historical Production evidence.

## PWA and offline behavior

The installable PWA shell is implemented. The web app manifest and application icon are served from public/, and the service worker pre-caches the offline page and required shell assets. App navigation remains network-first and shows the bilingual offline page when the network is unavailable. Only same-origin static assets under /assets/ and the explicit shell list are eligible for caching; API and PostgREST paths are excluded. Restaurant, menu, customer, cart and order data are not persisted by the service worker, so this is an offline fallback—not offline ordering or data synchronization.

A regression test checks that every manifest icon and service-worker pre-cache entry exists in the repository, and that the offline page retains its bilingual retry message.

## Current verification — 2026-12-21 after PR #75

The exact current `main` commit is `5ca8e93fcc9ebe4160a8641dbd339195549823ad`. GitHub Actions reports success for the current CI run and the current disposable local Supabase Auth/PostgREST HTTP integration run. These cover the current code in CI and disposable environments; they do not prove that hosted Production is ready.

A separate hosted project, `DAWQLY-Staging` (`mpgutfjcfuaudzddkuhw`), is healthy. Read-only inspection found 19 public tables with RLS enabled, the order and customer-address schema, and no customer, restaurant, menu or order records. Client roles do not have `TRUNCATE`, `REFERENCES` or `TRIGGER` on the application tables, and `anon` has no table-write grants.

**Staging migration history is not yet aligned with the current repository.** The Staging ledger has 19 entries but includes the historical name `20261221170000_order_item_ingredient_removals`, for which there is no matching migration file in current `main`; the current repository's final advisory-lock migration `20261221200000_publication_guard_advisory_lock.sql` is not recorded as applied. Do not rewrite the migration ledger manually or push the remaining migration until this is reconciled.

The Staging Security Advisor currently reports seven warnings for authenticated execution of SECURITY DEFINER RPCs: platform-admin listing/publication, restaurant creation/member management, delivery/dine-in submission and order status transition. The functions inspected use a fixed empty `search_path`, deny anonymous execution and contain operation-specific identity/role/input checks. These warnings require documented function-by-function human review; they must not be suppressed merely to clear the dashboard. Fourteen unused-index informational findings are not a basis for index deletion because Staging has no representative workload.

The connected Production project remains at the original two-migration baseline with 16 public tables, RLS enabled, 14 currency rows, no users/restaurants/orders and broad historical table privileges that must be corrected through the reviewed least-privilege rollout. No Production migration, seed, permission change or deployment was performed.

Current linked-account checks found no Vercel project for this repository and no Cloudflare Pages project. A Cloudflare compatibility dry-run is not a live deployment. Public hosting, hosted real-user Auth/JWT/browser acceptance, Staging fixtures and Production release approval remain outstanding.

See [docs/verified-project-state-2026-12-21-after-pr75.md](docs/verified-project-state-2026-12-21-after-pr75.md) for the detailed live snapshot and ordered release gates. Earlier historical audits remain useful as records of earlier inspections, but their migration counts and staging state should not be treated as current.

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
- docs/verified-project-state-2026-12-21-after-pr75.md — current repository, Staging, Production and hosting verification after PR #75.
