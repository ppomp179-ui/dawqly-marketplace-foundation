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
- No real order submission, payment or restaurant notification.

### Live public catalogue — explicit opt-in

Setting VITE_DAWQLY_CATALOG_MODE=live switches the homepage, restaurant listing and restaurant detail routes to the Supabase public catalogue adapter.

Required browser-safe build variables:

- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY
- VITE_DAWQLY_CATALOG_MODE=live

The adapter uses bounded, explicit, read-only PostgREST queries. It selects published restaurant, branch, category, menu-item and modifier data only. The database RLS policy is the security boundary; client filters are not authorization. Missing configuration, request failures and empty results are shown as explicit states. Live mode never falls back to fictional records.

The /cart route is intentionally unavailable in live catalogue mode. The live catalogue is read-only; it is not a checkout workflow.

## 2. Route and module structure

| Route/module               | Current responsibility                                                         |
| -------------------------- | ------------------------------------------------------------------------------ |
| /                          | Demo homepage, or published restaurant directory in live catalogue mode        |
| /restaurants               | Demo discovery page, or published directory in live catalogue mode             |
| /restaurants/:slug         | Demo menu detail, or published restaurant/branch/category/menu/modifier detail |
| /cart                      | Browser-local demo cart; explicit unavailable notice in live catalogue mode    |
| /how-it-works              | Product explainer                                                              |
| src/lib/supabase-public.ts | Read-only public catalogue PostgREST adapter                                   |
| src/lib/checkout-rpc.ts    | Typed secure checkout RPC contract adapter; not wired into UI                  |
| src/lib/catalog-mode.ts    | Explicit demo/live public-catalogue mode switch                                |

TanStack Router owns route generation. Do not edit src/routeTree.gen.ts by hand.

## 3. Backend architecture and current reality

The Supabase foundation schema provides the catalogue and tenant model: restaurants, branches, categories, menu items, ingredients, modifier groups/options, business hours, delivery zones, profiles, memberships, roles, audit events and currencies.

The repository also contains reviewed migrations for:

1. Secure order/order-item storage plus server-authoritative submit_order and role-checked status transitions.
2. Checkout/currency hardening.
3. Fixed search_path and function ACL hardening.
4. Least-privilege public table/sequence/function grants and future default privileges.
5. A per-account limit of three self-service restaurant creations per rolling 24 hours.\n6. Automatic default profile creation for new Supabase Auth identities.

Those later migrations are code-reviewed and exercised in disposable PostgreSQL/local Supabase CI, but are **not deployed to the connected Production database**. Production still records only the two foundation migrations. It has no orders tables or checkout RPCs, and no Auth users or restaurant records.

The Production privilege state is also not yet at the repository's intended least-privilege state: direct catalog inspection found broad anon and authenticated table ACLs, including TRUNCATE. RLS does not cover TRUNCATE. The least-privilege migration must be validated against a dedicated staging schema before any Production rollout. See docs/production-release-gates-2026-12-19.md.

## 4. Checkout contract — implemented but dormant

src/lib/checkout-rpc.ts validates identifiers, customer details, quantities and modifier selections before sending an authenticated request to public.submit_order. It sends item IDs and quantities, not trusted client prices. It rejects privileged Supabase keys in browser configuration and confirms an order only when the server returns a valid order UUID.

This adapter is not integrated with the cart or UI. Its VITE_DAWQLY_LIVE_CHECKOUT=true gate must not be enabled: the Production database currently has no order tables or RPC, and there is no verified hosted staging deployment.

## 5. Multi-tenant security principles

- Every tenant-owned record is scoped by restaurant_id; the server/database, not the client, derives authority.
- Customer and restaurant staff data remain protected by RLS and membership-based helpers.
- Restaurant roles are owner, manager and editor; platform administration is a separate audited role.
- Clients must not write order rows or membership/admin roles directly.
- Checkout calculates prices, modifier totals, delivery charges and immutable snapshots on the server.
- Order status transitions must use the role-checked RPC rather than direct client writes.
- Never expose Supabase service-role or secret keys in browser/mobile bundles, VITE_* variables or source control.
- RLS and table ACLs are both required. RLS does not replace least-privilege grants, and does not protect TRUNCATE.

## 6. Customer Auth implementation and remaining product capabilities\n\nCustomer email/password registration, sign-in, email-confirmation messaging, tab-scoped session storage, token refresh on tab focus and logout are implemented behind the explicit `VITE_DAWQLY_AUTH_MODE=live` flag. Demo remains the default. A database trigger migration creates a default own-profile row on new Auth users; it is tested in disposable/local CI but not deployed to Production. The client does not grant or infer restaurant/admin roles.\n\nThe following capabilities remain unimplemented:

The master product direction includes:

- Customer accounts, addresses, order history and status tracking.
- Restaurant owner/manager/staff dashboard for menus, branches, business hours, delivery zones and order queue.
- Platform administration for onboarding, moderation, users, roles, plans and reports.
- Payment integration, notifications and restaurant-operated delivery workflow.
- AI-assisted phone and WhatsApp call centre, with verified provider webhooks and human escalation.

These are future product requirements, not current production capabilities. A 3D menu viewer is not part of the current implemented scope and needs a separate product/technical specification before development.

## 7. Delivery phases and release gates

| Phase | Scope                                                                           | Current state                                                                                                      |
| ----- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 0–1   | Foundation, responsive bilingual visual marketplace                             | Complete as a demo                                                                                                 |
| 2A    | Supabase public catalogue reader and live read-only UI mode                     | Implemented in code; needs verified least-privilege Production ACLs, approved records and deployment configuration |
| 2B    | Auth/session and customer profile foundation                                    | Auth UI/session foundation is implemented behind an opt-in flag; profile trigger migration is not deployed to Production. Customer address CRUD and restaurant onboarding/dashboard remain unimplemented |
| 3     | Live cart, secure checkout, payment decision, order queue and customer tracking | SQL and typed adapter exist in repository; Production schema and UI are not activated                              |
| 4     | Platform admin, notifications and operations                                    | Not implemented                                                                                                    |
| 5     | Phone/WhatsApp AI workflow                                                      | Not implemented                                                                                                    |

Production release requires, at minimum:

1. A dedicated hosted staging environment or an explicitly approved alternative with real Supabase Auth/PostgREST.
2. Reconcile the exact Production migration ledger and apply the reviewed migration chain in order.
3. Resolve the broad Production table ACLs using the tested least-privilege migration; verify effective grants and future defaults.
4. Apply the restaurant creation quota and re-test the RPC against real Auth identities.
5. Re-run Supabase Security Advisor and tenant authorization tests.
6. Seed approved restaurant data using an authorized process.
7. Implement customer/restaurant authentication and dashboard flows.
8. Wire checkout only after order schema/RPC and hosted HTTP tests pass.
9. Confirm hosting, environment variables, monitoring, backup, rollback and operational support.
