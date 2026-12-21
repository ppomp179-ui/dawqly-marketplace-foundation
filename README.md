# DAWQLY Marketplace

DAWQLY (ذوقلي) is an Arabic-first, bilingual, multi-restaurant marketplace foundation for Gaza, Palestine. The application uses React 19, TypeScript, TanStack Start/Router, TanStack Query, Vite and Tailwind CSS v4.

## Current application state

Demo mode remains the default. The application has several implemented features behind independent opt-in gates:

- **Demo marketplace:** fictional restaurant/menu fixtures and a browser-local cart draft for preview. It does not create real orders.
- **Live public catalogue:** when VITE_DAWQLY_CATALOG_MODE=live is configured, the homepage, directory and restaurant detail routes read published catalogue records through a read-only Supabase/PostgREST adapter. Loading, error, empty and not-found states are explicit; a failed live query does not silently fall back to demo fixtures.
- **Customer accounts:** bilingual sign-up/sign-in, email-confirmation handling, tab-scoped session restore/refresh and logout are behind VITE_DAWQLY_AUTH_MODE=live.
- **Customer profile and saved addresses:** profile editing and private address CRUD are implemented using authenticated requests and ownership policies.
- **Customer order history:** a read-only account panel and /orders page are implemented behind VITE_DAWQLY_ORDER_HISTORY_MODE=live. They display server-stored order/item snapshots and status; they do not submit orders.
- **Live cart and checkout UI:** /cart renders the live cart/checkout view when live catalogue mode is selected. The form maps a single restaurant's menu and modifier IDs, branch, delivery zone and customer details to the secure submit_order RPC. The submission gate remains OFF until VITE_DAWQLY_LIVE_CHECKOUT=true, Auth is enabled, the signed-in session is valid, and the required backend migrations have passed staging and production release gates.
- **Restaurant workspace:** the code includes restaurant/branch, category/menu, business-hours and delivery-zone management, plus a role-gated order queue and status-transition RPC client with a restaurant-managed out-for-delivery stage. Successful status changes are recorded in a protected audit log with the actor and before/after states; the log is readable by restaurant owners/managers only. These features depend on the post-baseline backend migrations and are not operational against the current Production database.

Never put a service-role key or any privileged secret in a VITE_* variable. Browser configuration must use a Supabase publishable key (or the supported legacy anon key).

## What is not operational yet

- The connected Production database has no Auth users, restaurants, memberships, branches, categories, menu items or order records. The live catalogue therefore has no restaurant data to display.
- The order schema and submit_order/transition_order_status RPCs, including the out_for_delivery state, are in repository migrations, not in Production. Customer order history, live checkout submission and the restaurant order queue must remain disabled for Production.
- The Production database currently grants broad table privileges to both anon and authenticated, including TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN on the 16 inspected public tables. RLS does not govern TRUNCATE. The least-privilege ACL migration exists in the repository but is not applied. This is a release blocker; do not enable live operations before the exact migration chain is staged and verified.
- No payment gateway, payment capture/refund, courier assignment/location tracking, automated restaurant/customer notifications, AI phone/WhatsApp agent or 3D menu viewer is implemented as an operational service.
- The PWA provides a cached static shell and offline fallback only. It does not persist private records or support offline ordering/synchronization.
- Public deployment and production publication have not been verified.

## Verified Production backend state (2026-12-20)

The connected Supabase project is healthy and uses PostgreSQL 17.12. Read-only inspection found 16 public tables with RLS enabled and 14 currency records. The migration ledger contains only:

- 20261217130527_dawqly_phase2_initial_schema
- 20261217130942_dawqly_currency_fk_index

The repository contains nine later migrations for secure order storage, checkout hardening, function ACLs, least-privilege table ACLs, restaurant-creation rate limiting, Auth profile creation, customer addresses, the restaurant delivery lifecycle and actor-bound order-status auditing. None is recorded as applied in Production.

The current Security Advisor reports two warnings for authenticated execution of SECURITY DEFINER functions: create_restaurant and set_restaurant_member. Their current Production definitions use an empty search_path, reject unauthenticated calls, and apply ownership checks where relevant. The warnings remain open. The repository also contains a later restaurant-creation quota migration that Production has not received.

See docs/production-readiness-audit-2026-12-20.md and docs/production-release-gates-2026-12-19.md for evidence and rollout constraints.

## PWA and offline behavior

The installable PWA shell is implemented. The web app manifest and application icon are served from public/, and the service worker pre-caches the offline page and required shell assets. App navigation remains network-first and shows the bilingual offline page when the network is unavailable. Only same-origin static assets under /assets/ and the explicit shell list are eligible for caching; API and PostgREST paths are excluded. Restaurant, menu, customer, cart and order data are not persisted by the service worker, so this is an offline fallback—not offline ordering or data synchronization.

A regression test checks that every manifest icon and service-worker pre-cache entry exists in the repository, and that the offline page retains its bilingual retry message.

## Current verification

The GitHub Actions CI workflow runs on every pull request and push to main. It performs dependency auditing, TypeScript checks, ESLint, Prettier, unit tests and the production build. Verify the run attached to the exact commit before relying on its result; a green run on an earlier commit does not validate later changes.

Separate SQL and local Supabase Auth/PostgREST workflows verify disposable environments. Their success does not mean that Production migrations were applied or that hosted Staging has passed. No separate hosted Supabase Staging branch is currently provisioned for this project.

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
- docs/production-readiness-audit-2026-12-20.md — current read-only Production findings and release blockers.
