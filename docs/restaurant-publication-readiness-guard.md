# Restaurant Publication Readiness Guard

## What this migration closes

Before this guard, restaurant owners/managers could update `restaurants.is_published` through the normal authenticated PostgREST table API. The platform-admin publication RPC separately checked that a restaurant had a published branch, category, and available published menu item, but a direct table update could bypass that RPC-level check.

Migration `20261221190000_restaurant_publication_readiness_guard.sql` closes that gap at the database layer.

## Database enforcement

Four deferred constraint triggers run at transaction end for changes to:

- `public.restaurants`
- `public.branches`
- `public.categories`
- `public.menu_items`

Whenever a restaurant is published, or a child record changes in a way that could invalidate an already-published restaurant, the final transaction state must contain:

1. At least one published branch.
2. At least one published menu category.
3. At least one published and available menu item belonging to a published category.

The check takes a row lock on the parent restaurant before checking its children. This serializes concurrent readiness changes for the same restaurant and prevents two concurrent updates from each disabling a different final child while both independently observe the other's old state.

Taking a restaurant offline remains allowed. Once it is unpublished, its owner can edit its branch/category/menu configuration and republish only after readiness is restored.

The private trigger and validation functions are SECURITY DEFINER with a fixed empty search_path. Their direct EXECUTE privileges are revoked from `PUBLIC`, `anon`, and `authenticated`; they run only as trigger internals.

## Tests

`db/tests/restaurant-publication-readiness.sql` uses synthetic users and restaurants in a transaction that ends with ROLLBACK. It verifies:

- An incomplete restaurant cannot be published through a direct authenticated update.
- A published restaurant cannot lose its final published branch, category, or available published item.
- An owner can first unpublish a restaurant and then edit its menu.
- The four triggers are deferred.
- Both guard functions retain SECURITY DEFINER and an empty search_path.
- Neither anonymous nor authenticated API roles can directly execute the private functions.

This test passed on DAWQLY-Staging after the migration was applied.

## Staging migration-history note

The repository now contains 18 migration files in the clean local sequence. DAWQLY-Staging reports 19 ledger rows after the guard was applied. Its ledger includes an older extra entry named `20261221170000_order_item_ingredient_removals`, which has no matching current repository migration file; the current repository's ingredient migration is `20261221170000_menu_item_ingredient_customization.sql`.

This is a historical Staging ledger discrepancy, not a reason to delete or rewrite migration history manually. It must be reconciled deliberately before relying on Supabase CLI migration-diff/push operations against Staging or Production. The clean local reset is tested against the repository's 18-file chain. Production has not been modified.

## Rollout safety

- This change has been applied and tested on DAWQLY-Staging only.
- Production schema and migration history remain read-only.
- Rollback: `db/rollback/20261221190000_restaurant_publication_readiness_guard.sql`.
- Merge only after local Supabase reset, disposable SQL, CI, and Cloudflare checks pass.
