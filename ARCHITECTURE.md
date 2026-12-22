# DAWQLY — current architecture and delivery boundaries

**Product:** DAWQLY / ذوقلي  
**Initial market:** Gaza, Palestine  
**Application stack:** React 19, TypeScript, TanStack Start, TanStack Router, TanStack Query, Vite and Tailwind CSS v4.

## 1. Current runtime modes

The application deliberately separates preview data from live public data.

### Demo mode — default

- Fictional restaurant, category and menu fixtures.
- Arabic RTL by default; English LTR is supported.
- Demo interactions and a browser-local cart draft.
- No real order submission in default demo mode, payment or restaurant notification.

### Live public catalogue — explicit opt-in

Setting VITE_DAWQLY_CATALOG_MODE=live switches the homepage, restaurant listing and restaurant detail routes to the Supabase public catalogue adapter.

Required browser-safe build variables:

- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY
- VITE_DAWQLY_CATALOG_MODE=live

The adapter uses bounded, explicit, read-only PostgREST queries. It selects published restaurant, branch, category, menu-item and modifier data. Optional restaurant covers and menu-item images are delivered from the dedicated public catalogue Storage bucket; only deliberately public restaurant/menu imagery belongs there. The database RLS policy is the security boundary; client filters are not authorization. Missing configuration, request failures and empty results are shown as explicit states. Live mode never falls back to fictional records.

The live catalogue remains read-only for browsing. The /cart route exposes a separately gated live cart and authenticated checkout form when the relevant build-time flags are enabled; order submission must remain disabled until the order migrations are staged and deployed.

## 2. Route and module structure

- `/`: demo homepage, or published restaurant directory in live catalogue mode.
- `/restaurants`: demo discovery page, or published directory in live catalogue mode.
- `/restaurants/:slug`: demo menu detail, or published restaurant, branch, category, menu and modifier detail.
- `/cart`: browser-local demo cart in demo mode; gated live cart and checkout UI in live catalogue mode.
- `/how-it-works`: product explainer.
- `src/lib/supabase-public.ts`: read-only public catalogue PostgREST adapter.
- `src/lib/checkout-rpc.ts`: typed secure checkout RPC adapter used by the gated live checkout UI.
- `src/lib/catalog-mode.ts`: explicit demo/live public-catalogue mode switch.

TanStack Router owns route generation. Do not edit `src/routeTree.gen.ts` by hand.

## 3. Backend architecture and current reality

The Supabase foundation schema provides the catalogue and tenant model: restaurants, branches, categories, menu items, ingredients, modifier groups/options, business hours, delivery zones, profiles, memberships, roles, audit events and currencies.

The repository now contains 23 ordered migrations. In addition to the foundation schema, they provide secure order/order-item storage, server-authoritative delivery and dine-in checkout, order lifecycle/audit, currency and checkout hardening, function/table ACL restrictions, restaurant-creation and per-account order rate limits, Auth profiles/addresses, tenant-scoped catalogue image paths and Storage RLS. The image bucket is configured as public only for approved restaurant/menu imagery; private customer files must use a separate private bucket. The order limiter is applied by a database trigger and shares the account quota across delivery and dine-in submissions.

The full migration/test sequence is exercised in disposable PostgreSQL and local Supabase Auth/PostgREST CI. This is not a hosted rollout: DAWQLY-Staging still records 22 historical migrations, has no restaurant/customer/order data, and has not received the order-rate-limit or catalogue-image migrations. Production still records only the two foundation migrations. It has no orders tables or checkout RPCs, no catalogue image bucket/columns and no Auth users or restaurant records.

The Production privilege state is also not yet at the repository's intended least-privilege state: direct catalog inspection found broad anon and authenticated table ACLs, including TRUNCATE. RLS does not cover TRUNCATE. The least-privilege migration must be validated against a dedicated staging schema before any Production rollout. See docs/production-release-gates-2026-12-19.md.

## 4. Checkout contract — implemented but dormant

src/lib/checkout-rpc.ts validates identifiers, customer details, quantities and modifier selections before sending an authenticated request to public.submit_order. It sends item IDs and quantities, not trusted client prices. It rejects privileged Supabase keys in browser configuration and confirms an order only when the server returns a valid order UUID.

The live cart form uses this adapter only when its feature gate is enabled. Its VITE_DAWQLY_LIVE_CHECKOUT=true gate must not be enabled in Production: the Production database currently has no order tables or RPC, and there is no verified hosted staging deployment.

## 5. Multi-tenant security principles

- Every tenant-owned record is scoped by restaurant_id; the server/database, not the client, derives authority.
- Customer and restaurant staff data remain protected by RLS and membership-based helpers.
- Restaurant roles are owner, manager and editor; platform administration is a separate audited role.
- Clients must not write order rows or membership/admin roles directly.
- Checkout calculates prices, modifier totals, delivery charges and immutable snapshots on the server.
- Restaurant-operated delivery uses the explicit ready → out_for_delivery → completed status sequence. This is a manual status handoff; it is not courier dispatch or GPS tracking.
- Successful order-status changes create an audit_events row in the same transaction, recording actor, previous state and next state. RLS permits owners/managers to read these events; editor/customer access is denied.
- Order status transitions must use the role-checked RPC rather than direct client writes.
- Never expose Supabase service-role or secret keys in browser/mobile bundles, VITE_* variables or source control.
- RLS and table ACLs are both required. RLS does not replace least-privilege grants, and does not protect TRUNCATE.

## 6. Target product capabilities not yet implemented

The master product direction includes capabilities that are not operational today:

- Platform administration for onboarding, moderation, users, roles, plans and reporting.
- Staff invitations and membership-management workflows.
- Payment gateway integration, payment capture/refund and settlement.
- A 3D/AR menu viewer and its approved 3D asset pipeline.
- Automated notifications and operational monitoring.
- Courier assignment, courier workflows and GPS tracking.
- AI-assisted phone and WhatsApp call centre with verified provider webhooks and human escalation.

The restaurant dashboard and manual delivery-status handoff already exist in code, but they do not provide a courier-tracking service. A 3D menu viewer is not part of the current implemented scope and needs a separate product and technical specification.

## 7. Delivery phases and release gates

- **Phase 0–1 — foundation and visual marketplace:** complete as a demo.
- **Phase 2A — public catalogue:** reader, bilingual directory/detail and tenant-scoped catalogue image upload/display code are implemented; approved Staging data, hosted Storage acceptance and deployment configuration remain outstanding.
- **Phase 2B — Auth, customer profile, addresses and gated restaurant onboarding:** implemented in code; hosted Staging and Production enablement remain blocked.
- **Phase 3 — cart, secure checkout and restaurant order operations:** gated cart/checkout, delivery and dine-in RPCs, order queue/lifecycle, idempotency and per-account rate limits exist in code; the required migrations are absent from hosted Production.
- **Phase 4 — platform administration and operations:** core restaurant workspace exists; platform administration, notifications and operational tooling remain incomplete.
- **Phase 5 — phone/WhatsApp AI workflow:** not implemented.
- **3D/AR menus:** not implemented; requires a separate specification, 3D assets, device-performance testing and an accessible non-3D fallback.

Production release requires, at minimum:

1. A dedicated hosted staging environment or an explicitly approved alternative with real Supabase Auth/PostgREST.
2. Reconcile the exact Production migration ledger and apply the reviewed migration chain in order.
3. Resolve the broad Production table ACLs using the tested least-privilege migration; verify effective grants and future defaults.
4. Apply the restaurant-creation and order-submission rate-limit migrations and re-test them against real Auth identities.
5. Re-run Supabase Security Advisor and tenant authorization tests.
6. Seed approved restaurant data using an authorized process.
7. Verify customer/restaurant authentication, restaurant/menu image upload, public catalogue reads and dashboard flows on hosted Staging; UI code exists but is not production-enabled.
8. Enable checkout only after order schema/RPC and hosted HTTP tests pass.
9. Confirm hosting, environment variables, monitoring, backup, rollback and operational support.
