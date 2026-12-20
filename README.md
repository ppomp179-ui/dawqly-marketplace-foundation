# DAWQLY Marketplace

DAWQLY (ذوقلي) is an Arabic-first, bilingual, multi-restaurant marketplace foundation for Gaza, Palestine. The application uses React 19, TypeScript, TanStack Start/Router, TanStack Query, Vite and Tailwind CSS v4.

## Current application state

The application keeps demo mode as the default and exposes separate opt-in live features:

- **Demo mode (default):** fictional restaurant/menu fixtures and a browser-local cart draft. This is the safe preview mode.
- **Live public catalogue (opt-in):** when VITE_DAWQLY_CATALOG_MODE=live is explicitly configured, the homepage, restaurant directory and restaurant detail routes read published catalogue data from Supabase through a read-only PostgREST adapter. It has localized loading, configuration, request-error, empty and not-found states. It never silently falls back to demo fixtures.
- **Customer Auth (opt-in):** a bilingual sign-up/sign-in dialog, email-confirmation handling, tab-scoped session restore/refresh and logout are implemented behind VITE_DAWQLY_AUTH_MODE=live. Demo mode remains the default.
- **Customer profile and addresses (opt-in):** customers can edit their own profile and manage private delivery addresses with RLS-enforced ownership.
- **Customer order history (separately opt-in):** a read-only order-history panel reads the signed-in customer's own orders, item snapshots and currency metadata when VITE_DAWQLY_ORDER_HISTORY_MODE=live is explicitly enabled. This is not a checkout or order-submission UI.

Live catalogue configuration uses only browser-safe values:

- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY
- VITE_DAWQLY_CATALOG_MODE=live
- VITE_DAWQLY_AUTH_MODE=live (only after hosted Auth/RLS staging verification)
- VITE_DAWQLY_ORDER_HISTORY_MODE=live (only after hosted order-schema/PostgREST staging verification)

Never put a service-role key or any privileged secret in a VITE_* variable.

### What is not operational yet

- Live catalogue data is empty in the connected Production database; the live pages will show the explicit empty state.
- The cart remains a demo draft. /cart is intentionally blocked in live catalogue mode.
- src/lib/checkout-rpc.ts is a typed, validated contract adapter only. It is not wired into the UI, and the live checkout gate must remain disabled until the order migrations are safely deployed and hosted staging verification passes.
- Customer Auth, profile editing, private address CRUD and a separately gated read-only order-history panel are implemented in the repository. The Auth profile-trigger, customer-address and order migrations are not applied to Production, and order history must stay disabled there. Live checkout/order submission UI, restaurant dashboard, platform admin dashboard, payment provider, delivery tracking, AI phone/WhatsApp integration and 3D menu viewer are not operational.
- The project is not confirmed as publicly deployed or published.

## Verified backend state

The connected Supabase Production project currently has 16 public tables with RLS enabled and 14 currency records. Read-only inspection found no Auth users, restaurants, restaurant memberships, branches or menu items. It has no orders or order_items tables and no submit_order or transition_order_status RPCs.

Only two migrations are recorded in the Production migration ledger:

- 20261217130527_dawqly_phase2_initial_schema
- 20261217130942_dawqly_currency_fk_index

The repository contains seven later migrations for secure order storage, checkout hardening, function ACLs, least-privilege table ACLs, restaurant-creation rate limiting, Auth profile creation and customer addresses. They have not been applied to Production. The customer order-history reader is gated because Production has no orders tables or RPCs.

**Important Production release blocker:** direct PostgreSQL privilege inspection found broad table privileges granted to both anon and authenticated, including TRUNCATE. RLS controls row access, but does not govern TRUNCATE. The reviewed least-privilege migration and its disposable-database tests are in the repository; they have not been applied to Production. See docs/production-release-gates-2026-12-19.md before enabling sign-up, onboarding or live operations. Customer Auth and addresses require the staged profile/address migrations and hosted Auth/PostgREST verification.

## PWA and offline behavior

The installable PWA shell is implemented. The web app manifest and application icon are served from `public/`, and the service worker pre-caches the offline page and required shell assets. App navigation remains network-first and shows the bilingual offline page when the network is unavailable. Only same-origin static assets under `/assets/` and the explicit shell list are eligible for caching; API and PostgREST paths are excluded. Restaurant, menu, customer, cart and order data are not persisted by the service worker, so this is an offline fallback—not offline ordering or data synchronization.

A regression test checks that every manifest icon and service-worker pre-cache entry exists in the repository, and that the offline page retains its bilingual retry message. This prevents a missing static file from breaking service-worker installation through `cache.addAll()`.

## Current verification

The GitHub Actions `CI` workflow runs on every pull request and push to `main`. It performs the dependency audit, TypeScript check, ESLint, Prettier check, unit tests and production build. Verify the run attached to the exact commit before relying on its result; a green run on an earlier commit does not validate later changes.

The SQL and local Supabase Auth/PostgREST workflows run separately for database-related changes or manual dispatch. Their success demonstrates disposable/local verification only; it does not mean that Production migrations were applied.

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

These checks are not a substitute for a hosted Supabase staging run with real Auth JWTs and PostgREST. Never run repository migration files against Production without schema reconciliation, staging verification, an approved maintenance window and a verified rollback/backup plan.

## Project references

- ARCHITECTURE.md — current architecture and integration boundaries.
- roadmap.md — implementation status and remaining release gates.
- docs/phase-2-public-catalog-ui.md — live catalogue runtime configuration.
- docs/secure-order-ci-verification.md — disposable checkout SQL verification evidence.
- docs/production-release-gates-2026-12-19.md — read-only Production findings and safe rollout sequence.
