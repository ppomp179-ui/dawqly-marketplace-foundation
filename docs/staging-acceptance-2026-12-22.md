# DAWQLY-Staging acceptance report — 2026-12-22

## Scope and environment

This report records the hosted Staging-only rollout of the two migrations merged through PR #90 and PR #92. It does not authorize or describe a Production rollout.

- Supabase project: `DAWQLY-Staging`
- Project ref: `mpgutfjcfuaudzddkuhw`
- Region: `eu-west-1`
- Database: PostgreSQL 17.12
- Observed project state: `ACTIVE_HEALTHY`
- Production project was not modified.
- NEXORA was not accessed or modified.

## Migrations applied

Before rollout, Staging had 22 ledger entries. Its historical ingredient customisation split was preserved; no migration-ledger rows were edited manually.

The following migrations were applied successfully through Supabase's migration mechanism on 22 December 2026:

| Repository migration                         | Hosted ledger version | Result  |
| -------------------------------------------- | --------------------: | ------- |
| `20261221230000_order_submission_rate_limit` |      `20261222170614` | Applied |
| `20261222100000_catalog_image_storage`       |      `20261222170630` | Applied |

The hosted ledger now contains 24 entries. The repository contains 23 migration files; the difference is the preserved historical Staging migration split.

## SQL and security acceptance

Three repository SQL suites were executed against Staging:

1. `db/tests/order-submission-rate-limit.sql` returned **`order submission rate limit tests passed`**. It covers the shared Delivery/Dine-in quota, rolling 10-minute and 24-hour windows, retry exemption, failed-validation exemption, and account isolation.
2. `db/tests/catalog-image-storage.sql` completed without SQL exception. It exercises owner/manager/editor upload and delete boundaries, cross-tenant denial, image-path tenant constraints and absence of Storage object listing policies.
3. `db/tests/security-definer-rpc-review.sql` returned **`SECURITY DEFINER function-by-function review checks passed`** after the migrations were applied.

All synthetic inserts and Storage object metadata in these test files are wrapped in transactions and rolled back. Post-test queries confirmed no synthetic records remained.

## Verified schema and Storage state

- Public application tables: 19.
- Public tables with RLS enabled: 19/19.
- `restaurants.cover_image_path`: present.
- `menu_items.image_path`: present.
- Storage bucket: `dawqly-public-catalog`.
- Bucket visibility: public object URLs enabled for catalogue imagery.
- Maximum file size: 5 MiB.
- Allowed types: JPEG, PNG, WebP and AVIF.
- `storage.objects` RLS: enabled.
- DAWQLY catalogue Storage policies: INSERT and DELETE only, both for `authenticated`, with tenant-role checks.
- Storage object SELECT policies: none.
- Files in the new bucket after testing: zero.

## Data inventory after testing

The following counts were all zero:

| Data                               | Rows |
| ---------------------------------- | ---: |
| Auth users                         |    0 |
| Restaurants                        |    0 |
| Branches                           |    0 |
| Menu items                         |    0 |
| Profiles                           |    0 |
| Restaurant memberships             |    0 |
| Orders                             |    0 |
| Order items                        |    0 |
| Objects in `dawqly-public-catalog` |    0 |

No restaurant or customer data was fabricated or inserted as production-like content.

## Advisor findings

Supabase Advisor continues to show seven authenticated-callable SECURITY DEFINER warnings on Staging:

- `admin_list_restaurants`
- `admin_set_restaurant_publication`
- `create_restaurant`
- `set_restaurant_member`
- `submit_dine_in_order`
- `submit_order`
- `transition_order_status`

The function-by-function review and SQL negative authorization tests passed. The Advisor warnings remain visible and are not being suppressed. A hosted browser/JWT acceptance pass with real separate identities remains required before live operation.

## Production isolation

DAWQLY-Production was not changed. It remains `ACTIVE_HEALTHY` on PostgreSQL 17.12 with its original two migration-ledger entries. It still lacks the orders schema, catalogue image columns and `dawqly-public-catalog` bucket. No Production migration, DDL, seed, grant, Auth setting or live feature flag was changed.

## Remaining acceptance gates

1. Create separate authorised test identities for a restaurant owner, manager, editor, customer and a user without restaurant membership.
2. Complete browser/API acceptance for cover upload, menu-item upload, image replacement and delete via the hosted Storage API. Verify that an editor cannot manage covers and cannot access another restaurant's paths.
3. Confirm public object URLs work without granting object listing.
4. Add one real pilot restaurant only after the owner approves its name, content, branch, hours, delivery zones, menu, prices and images.
5. Complete the customer journey on a real Android device and a weak connection: directory, restaurant detail, menu customisation, cart, Delivery/Dine-in checkout, order history and restaurant order-status workflow.
6. Keep Production and live checkout disabled until Staging acceptance, backup/restore rehearsal, ACL review, operational support planning and explicit release approval are complete.

**Decision:** the Staging database schema and the two new controls are installed and passed their transactional SQL/RLS checks. Staging is ready for the next controlled real-Auth/browser acceptance stage, but it is not yet a live pilot or a public customer-ordering environment.
