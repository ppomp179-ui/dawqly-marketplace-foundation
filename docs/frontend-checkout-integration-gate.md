# DAWQLY Frontend Checkout Integration Gate

**Status:** Planning contract only. No frontend checkout submission, Supabase connection, payment, or production behavior is enabled by this document.

## Source of truth

Follow the DAWQLY Project Master Blueprint (17 Dec 2026), especially its principles on tenant-owned data, RLS, server-side pricing, idempotency, order-state transitions, staged rollout, and release acceptance gates. The merged secure checkout migration and its PostgreSQL CI verification report are the implementation baseline.

## Current verified boundary

- The cart is a client-side draft; it is untrusted and not an order.
- Secure submit_order is implemented in SQL and passed isolated PostgreSQL 17 smoke, integration, tenant-isolation, ACL, idempotency, and concurrent-request checks.
- Production Supabase has not received the checkout migration.
- A live Supabase/PostgREST staging check is still outstanding; the project’s current Supabase Free plan blocked creation of a separate staging branch.
- No payment gateway, capture/refund, restaurant notification, or delivery tracking is integrated.

## Proposed initial frontend checkout

1. Require a signed-in customer for submission; browsing and cart drafting remain available without sign-in. This matches the current RPC authorization contract.
2. Validate the draft client-side only for user experience. Never trust client totals, menu prices, restaurant ownership, delivery fees, or status.
3. Initial checkout submits exactly one restaurant per order. A multi-restaurant cart must be split into separate checkout flows/orders; never send mixed-tenant items to one RPC.
4. Collect and validate required restaurant/branch/delivery-zone IDs, customer name and phone, delivery address, optional note, and a stable request UUID.
5. Convert selected UI modifiers to database option UUIDs. Do not send display labels as authority.
6. Call authenticated Supabase RPC submit_order with its declared signature. Let the database calculate prices, validate catalog and delivery settings, enforce minimum order and currency precision, create immutable snapshots, and apply idempotency.
7. Show a confirmed order only after the RPC returns an order UUID. Handle retry with the same request key and unchanged payload; a changed payload requires a new key.
8. Display order status read-only to the customer. Only the restaurant-side role-gated transition RPC may advance status.
9. Keep payment and delivery tracking clearly marked as not yet available; do not imply that an order is paid or being delivered.

## Required implementation checks

- Authenticated customer only; anonymous RPC invocation denied.
- Empty cart, invalid restaurant/branch/zone, unavailable item/option, bad quantity, missing required modifier, below-minimum subtotal, invalid address/contact, and network failure produce actionable UI errors without a false success.
- Client-supplied price/total is ignored and not included as trusted RPC input.
- One-restaurant-per-order enforced in UI and verified by RPC.
- Request UUID remains stable across safe retries; duplicate submissions create one order.
- Order confirmation is based on server response and displays server-calculated currency and totals.
- RTL Arabic and LTR English layouts, responsive mobile checkout, accessible form labels, and no overflow.
- Unit tests for payload mapping and validation; integration tests against a disposable staging Supabase project; CI build/typecheck/lint/test all pass.

## Release gates

Do not apply checkout migration to production or enable real checkout until:

1. Disposable Supabase staging is available without unauthorized spend.
2. Live authenticated PostgREST/RPC tests pass with JWT role and tenant isolation.
3. Security Advisor findings are reviewed and documented.
4. Frontend integration tests pass against staging.
5. Migration/rollback plan and explicit release approval are recorded.

## Next code task

Implement a typed checkout RPC adapter and isolated checkout form against this contract, behind a feature flag and with no production credentials. Keep mock/demo mode as the default until live staging verification is complete.

## Frontend adapter added (feature gate remains OFF)

- `src/lib/checkout-rpc.ts` now provides a typed `submit_order` adapter matching the reviewed SQL RPC signature. It sends restaurant/branch/zone/item/modifier UUIDs, quantities and customer details only; no client-side price or total is sent.
- The adapter validates payload shape and UUIDs, requires a signed-in access token, sends the token as Bearer auth, maps network/auth/server failures, and returns a confirmed order only if the RPC responds with a valid order UUID.
- `isLiveCheckoutEnabled` requires `VITE_DAWQLY_LIVE_CHECKOUT=true`, a Supabase URL and `VITE_SUPABASE_PUBLISHABLE_KEY` (legacy `VITE_SUPABASE_ANON_KEY` is still accepted). There is no UI call site and the demo cart remains local-only. The flag must remain false until local Supabase HTTP integration and frontend CI pass.
- `src/lib/checkout-rpc.test.ts` covers disabled gate, validation, authenticated request headers/body, confirmation response validation, auth failure and network failure.
- `.github/workflows/frontend-checkout-contract.yml` runs frozen Bun install, the adapter tests, TypeScript typecheck and a build with checkout disabled.

## Actual CI feedback

- First local Supabase run reached CLI startup and failed fast because Supabase CLI 3.7.0 rejects deprecated `[inbucket]` configuration. The config was corrected to `[local_smtp]`; rerun is pending.
- Do not label the local Supabase Auth/PostgREST suite passed until a later Actions run completes all steps successfully.
- No checkout page, live cart submission, payment flow, or production credentials have been wired into the UI.
