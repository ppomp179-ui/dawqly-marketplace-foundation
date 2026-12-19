# DAWQLY Secure Checkout — Staging Test Plan

**Scope:** Validate `db/migrations/20261217131000_secure_order_storage.sql` only on an isolated Supabase staging branch or disposable local Supabase stack. Never run this test plan against production.

## Required setup

1. Preferred free path: start a disposable local Supabase stack with Supabase CLI + Docker, then run repository migrations and this checkout migration locally. Do not link local commands to production. Paid Supabase Branching is optional.
2. Apply the checkout migration to that branch only.
3. Seed two restaurants (A and B), one branch and delivery zone per restaurant, published categories/menu items, modifier groups/options, and two authenticated customers.
4. Create test identities for restaurant A owner/manager/editor and restaurant B owner/manager. Ensure each member is only assigned to their intended tenant.
5. Run all tests as the corresponding JWT roles, not as SQL editor/service role; service-role bypass cannot validate RLS.

## Test matrix (must be evidenced before merge)

### Schema / constraints

- Migration applies cleanly on a fresh branch and is repeatable only through migration tracking.
- Cross-restaurant branch and delivery-zone references fail.
- Order totals must equal subtotal + delivery fee; negative, NaN and invalid precision amounts fail.
- Order item quantity outside 1..50 fails; JSON snapshot must remain immutable after catalog edits.

### Submit RPC validation

- Anonymous call fails; authenticated valid cart creates exactly one order and correct item snapshots.
- Empty cart, >50 lines, malformed line, non-UUID IDs, fractional/zero/>50 quantity fail with no partial order/items.
- Unpublished restaurant/branch/zone/category/item, unavailable menu item, foreign-tenant menu item, foreign-branch zone, below-minimum subtotal, unsupported currency and invalid customer data fail.
- Option IDs from another restaurant, another item/group, unpublished/unavailable options, duplicate IDs, invalid min/max group counts fail.
- Client-supplied prices or totals are ignored (RPC does not accept them); server-side menu + modifier + delivery prices determine stored totals.
- Use a reused request key with same payload: returns the same order UUID and creates no extra rows.
- Reuse request key with different cart/details: raises error and leaves existing order unchanged.
- Concurrent same-customer/same-key submissions: exactly one order, same UUID returned to all identical retries, no duplicate order_items.
- Concurrent same key but different payloads: one payload wins; mismatched retries error.
- Different customers with same request UUID do not collide logically; each can create their own order.
- Catalog price/availability changes racing submit are serialized by row locks; order item snapshots use the validated in-transaction prices, names and modifier details rather than re-reading mutable catalog values after validation.

### Additional malformed-input and boundary regressions

- Pass SQL NULL for each required customer field and for `p_items`; the RPC must reject the request cleanly and leave no rows.
- Pass a cart line with a missing quantity, null quantity, numeric overflow quantity, malformed UUID, or an object/array in place of an expected scalar; all must reject without partial writes.
- Pass optional modifier IDs as JSON null, nested arrays/objects, duplicate UUID strings, and more than the allowed count.
- Verify multiple identical menu-item lines are each snapshotted correctly and totals match line-by-line; request-key retries must not duplicate either line.
- Test a modifier option that belongs to a group linked to a different item in the same restaurant, and a group/option from another tenant; both must be rejected.
- Test very large valid quantities/prices that approach numeric column limits; overflow must roll back atomically.
- Exercise required modifier groups with zero selections, exact minimum, exact maximum, and one below/above each boundary.

### RLS / tenant isolation

Run SELECTs as customer A, customer B, restaurant A staff, restaurant B staff:

- Customer sees only own orders and own order_items.
- Restaurant A owner/manager/editor sees only A orders/items; cannot see B.
- Restaurant B staff sees only B orders/items; cannot see A.
- Customer who is not staff sees no other customer or restaurant order.
- Direct INSERT/UPDATE/DELETE on orders and order_items as anon/authenticated is denied.
- Verify order_items RLS cannot be bypassed through an order_id from another tenant.

### RPC ACL / SECURITY DEFINER hardening

- `submit_order(uuid,uuid,uuid,text,text,text,text,jsonb,uuid)` and `transition_order_status(uuid,public.order_status)` have `SECURITY DEFINER`, empty `search_path`, fully qualified object references, and only intended EXECUTE grants.
- PUBLIC and anon have no EXECUTE; authenticated can execute submit_order; authenticated can execute status RPC only because function enforces owner/manager role internally.
- No direct status mutation privileges; customer/editor cannot transition statuses.
- Check function owner is trusted migration/admin role; check Postgres/Supabase Security Advisor after apply.
- Inspect `pg_proc.prosecdef`, `proconfig`, `pg_get_function_identity_arguments`, and `has_function_privilege` for both RPCs.
- Test status transitions: pending→accepted/cancelled; accepted→preparing/cancelled; preparing→ready/cancelled; ready→completed. Reject invalid/backward transitions and non-manager users.

## Exit criteria

All above cases pass with captured results; Security Advisor findings for these two RPCs are resolved or explicitly reviewed; CI passes on the exact PR head; reviewer approves. Until then, do not merge, apply to production, or connect frontend checkout.

## SQL ACL inspection query

```sql
select
  p.oid::regprocedure as signature,
  p.prosecdef as security_definer,
  p.proconfig as function_settings,
  pg_get_userbyid(p.proowner) as owner,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute,
  EXISTS (
    SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
    WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
  ) as public_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('submit_order', 'transition_order_status');
```

**Note:** This document is a test specification, not proof that the tests have run.
