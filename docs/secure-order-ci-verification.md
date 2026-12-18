# DAWQLY Secure Checkout Verification Report

**Verified:** 2026-12-17  
**Feature PR:** [#9](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/9) — merged  
**Feature commit tested:** `6ba3da5c103d35de9072be46a8233535afbb3915`  
**CI run:** [#19 — Secure checkout SQL staging](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50142744890)  
**Result:** PASS  
**Merge commit:** `8bc42b09a7a08319be4b77c969d72319c0d240d7`

## Executed checks

The workflow created a disposable PostgreSQL 17 container and removed it during cleanup. It applied the foundation and secure-checkout migrations in that isolated database, then passed:

- Schema/RLS/RPC ACL smoke checks.
- SECURITY DEFINER and empty `search_path` hardening checks.
- Anon/public execute denial and authenticated RPC grant checks.
- Synthetic two-restaurant tenant isolation for customer and owner reads.
- Authenticated order submission using server-sourced catalog price and delivery fee.
- Order totals and immutable item snapshot assertions.
- Idempotent retry returning the same order without duplicate rows.
- Reuse of a request key with changed payload rejected.
- Cross-tenant menu item rejected.
- Zero quantity rejected.
- Customer status transition denied.
- Restaurant owner can accept their own order; invalid backward transition rejected.
- A second tenant's owner cannot transition the first tenant's order.
- Direct authenticated INSERT, UPDATE, and DELETE on order rows denied.
- Two concurrent authenticated submit requests return the same order ID and create exactly one row.

## Supabase production status

Read-only inspection of `DAWQLY-Production` showed it healthy on PostgreSQL 17.12. Its migration history remains only:

- `20261217130527_dawqly_phase2_initial_schema`
- `20261217130942_dawqly_currency_fk_index`

The new `orders` / `order_items` tables and checkout RPC have **not** been applied to production. No production data or schema was changed.

The Supabase organization is on the Free tier. A separate Supabase development branch could not be provisioned because branch creation requires a paid plan. The CI PostgreSQL container is the verified no-cost alternative for the SQL integration and concurrency tests; it is not a substitute for a final live Supabase/PostgREST staging check.

## Existing advisor warnings reviewed

The production Security Advisor reports two warnings for existing Phase 2 `SECURITY DEFINER` RPCs:

- `public.create_restaurant(text,text,text,text)`
- `public.set_restaurant_member(uuid,uuid,public.restaurant_role)`

Code review found these are authenticated business RPCs: restaurant creation assigns the caller as owner; membership changes lock the restaurant and require owner access while preventing owner-role assignment/removal. These warnings predate the checkout migration and were not changed by PR #9. They remain explicitly reviewed—not marked as resolved. A live advisor review of the new checkout RPCs can only occur after they are applied to a disposable Supabase staging project.

## Remaining release boundary

- Real frontend checkout is not connected to `submit_order`.
- No payment provider, payment capture/refund, restaurant notification, or delivery tracking is integrated.
- A real local Auth + PostgREST HTTP call has been exercised on a disposable stack (see `docs/audit-followup-2026-12-18.md`); a hosted Supabase staging project has not been exercised.
- Catalog price/availability edits racing checkout have row-lock design coverage but not a dedicated two-session CI race test.
- Production migration remains gated until a disposable Supabase staging project, live API integration tests, final advisor review, and a rollback plan are available.
