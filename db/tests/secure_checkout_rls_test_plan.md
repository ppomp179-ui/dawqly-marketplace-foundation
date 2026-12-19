# DAWQLY secure checkout SQL validation plan

This plan is a release gate for `20261217131000_secure_order_storage.sql`. It is not evidence that SQL tests have already run. Run only against a disposable Supabase project seeded with synthetic users, restaurants, branches, zones, categories, menu items, modifier groups/options, and memberships.

## Positive-path checks

- Signed-in customer submits a published restaurant item with no optional modifiers and receives one pending order + one item snapshot.
- Submit with valid optional/required modifier selections; verify unit price = current item price + selected option deltas, line total = unit price × quantity, subtotal, delivery fee and total.
- Repeat the same authenticated checkout with the same `p_request_key`; it must return the same order ID and create no additional order or item rows, even if the client retries after a timeout.
- Reuse a request key concurrently from two requests; unique constraint must prevent duplicate orders and both callers should resolve to the single order ID.
- Client generates a fresh UUID request key for each new checkout intent and persists it for retries; never reuses it for a separate cart.
- Verify stored Arabic/English names, option IDs/names/deltas and currency remain unchanged after catalog price/name edits.
- Verify multiple item lines and quantity limits; verify delivery-zone minimum order is enforced.
- Restaurant owner/manager advances status through pending → accepted → preparing → ready → completed.

## Negative checkout tests

- Anonymous call to `submit_order` fails with insufficient privilege.
- Unpublished restaurant, branch, delivery zone, category, menu item, or modifier option is rejected.
- Branch or delivery zone belonging to another restaurant/branch is rejected.
- Menu item from another tenant is rejected.
- Missing, malformed, scalar, empty, or oversized cart JSON is rejected.
- Zero, negative, over-limit, or fractional quantities are rejected.
- Unknown, foreign-tenant, unavailable, unpublished, unrelated, duplicate, or too many option IDs are rejected.
- Selection below a modifier group's minimum or above its maximum is rejected.
- Subtotal below zone minimum is rejected.
- Client-supplied price/total fields have no effect; server catalog price is authoritative.
- Invalid UUID/text payloads fail without leaving order or item rows behind.
- Force an error on a later cart line; confirm transaction leaves zero partial order/order_item rows.

## RLS isolation matrix

Create Customer A/B and Restaurant X/Y with separate memberships and at least one order each.

- Customer A selects only A's orders and order_items; cannot select B's or restaurant records.
- Restaurant X owner/manager/editor sees X order rows only; cannot read Y order rows or item snapshots.
- Restaurant Y staff cannot read X records.
- Non-member authenticated user sees no tenant orders.
- Anonymous user sees no orders/order_items.
- Customer cannot INSERT/UPDATE/DELETE orders or order_items directly.
- Restaurant editor cannot transition order status; owner/manager can only transition their own tenant's orders.
- A customer or staff member cannot transition an order belonging to another tenant.
- Invalid or backward status transitions fail; completed/cancelled are terminal.

## Concurrency and release checks

- Concurrent menu price/availability update and checkout: checkout must use a consistent locked catalog state or fail cleanly.
- Concurrent duplicate submit behavior must pass the request-key tests above before connecting any client retry flow.
- Inspect query plans for customer and restaurant order list indexes.
- Run Supabase security advisor, inspect function ACLs/search_path, and verify no service-role secret is present in web/mobile bundles.
- Do not apply to production until all checks pass and a rollback plan is documented.
