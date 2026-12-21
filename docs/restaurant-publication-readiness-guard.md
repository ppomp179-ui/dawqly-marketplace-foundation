# Restaurant Publication Readiness Guard

## What this closes

Restaurant owners and managers could update `restaurants.is_published` through the authenticated PostgREST table API. The platform-admin RPC checked the readiness of a restaurant, but a direct table update could bypass that RPC-level check.

Migration `20261221190000_restaurant_publication_readiness_guard.sql` adds database-level enforcement through four deferred constraint triggers on:

- `public.restaurants`
- `public.branches`
- `public.categories`
- `public.menu_items`

Whenever a restaurant is published, or a child record changes in a way that could invalidate an already-published restaurant, the final transaction state must contain at least one published branch, one published menu category, and one published/available menu item in a published category.

Owners can still take a restaurant offline, edit its catalog and republish it after it is complete.

## Concurrency and lock ordering

The first implementation used `SELECT ... FOR UPDATE` on the parent restaurant inside a deferred row trigger. The local HTTP suite exposed a lock-order deadlock:

1. Checkout locks the restaurant, then waits for a menu-item row being edited.
2. The menu-item update owns that row, then its deferred publication trigger waits for the restaurant row.
3. Neither transaction can proceed.

Migration `20261221200000_publication_guard_advisory_lock.sql` replaces the parent row lock with a transaction-scoped advisory lock keyed by the restaurant UUID. All readiness checks for the same restaurant are serialized until commit, but this lock does not conflict with checkout's row-level locks. Hash collisions can only serialize unrelated restaurants; they cannot weaken the readiness invariant.

The lock is acquired before checking the final transaction state. As a result, two concurrent edits that would each remove a different final published child cannot both commit: the second readiness check sees the first transaction's committed change and rejects the now-incomplete state.

The existing concurrent catalog-price/checkout HTTP integration test is retained. It must pass with both the menu-item update and checkout completing, and checkout must snapshot the post-update price.

## Function security

The private trigger and validation functions remain SECURITY DEFINER with a fixed empty `search_path`. Their direct EXECUTE privileges are revoked from `PUBLIC`, `anon`, and `authenticated`; they run only as trigger internals. The advisory-lock migration uses `pg_catalog`-qualified built-ins.

## Tests

`db/tests/restaurant-publication-readiness.sql` uses synthetic users and restaurants in a transaction that ends with ROLLBACK. It verifies:

- An incomplete restaurant cannot be published through a direct authenticated update.
- A published restaurant cannot lose its final published branch, category, or available published item.
- An owner can unpublish first, edit the catalog, and keep it unpublished.
- The four readiness triggers are deferred.
- Both guard functions retain SECURITY DEFINER and an empty `search_path`.
- The readiness validator uses a transaction advisory lock and no parent `FOR UPDATE` lock.
- Anonymous and authenticated API roles cannot directly execute the private functions.

The Supabase HTTP integration suite also exercises the real checkout-versus-menu-price-update lock race. The disposable PostgreSQL workflow applies both migrations, runs the publication tests and complete checkout suite, then rolls back migration 20 before removing the guard.

## Migration ledger and rollout safety

The clean repository sequence contains 19 migration files after migration 20 is added. DAWQLY-Staging had 19 ledger rows immediately after migration 19 was applied; that ledger includes an older extra entry named `20261221170000_order_item_ingredient_removals`, which has no matching migration file in the current repository. The current ingredient migration is `20261221170000_menu_item_ingredient_customization.sql`.

Migration 20 is verified by clean local Supabase reset and disposable PostgreSQL CI; it has not been pushed to Staging while the extra ledger entry remains unreconciled. Do not delete or rewrite migration history manually. Reconcile the Staging history deliberately before using Supabase CLI migration-diff/push against Staging or Production.

- Migration 19 publication guard was applied and tested on DAWQLY-Staging.
- Migration 20 advisory-lock correction is currently tested in disposable CI only.
- Production schema and migration history remain unchanged.
- Rollback migration 20 first with `db/rollback/20261221200000_publication_guard_advisory_lock.sql`, then roll back migration 19 with `db/rollback/20261221190000_restaurant_publication_readiness_guard.sql`.
- Do not merge until CI, local Supabase HTTP, disposable PostgreSQL, rollback and Cloudflare checks pass.
