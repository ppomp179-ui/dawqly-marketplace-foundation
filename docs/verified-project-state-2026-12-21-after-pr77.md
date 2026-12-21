# DAWQLY — verified project state after PR #77

**Verification date:** 2026-12-21  
**Repository:** `ppomp179-ui/dawqly-marketplace-foundation`  
**Verified main commit:** `8360ee679925f76984e45b8e01c5ee6c166ec9b7`  
**Latest merged feature:** [PR #77 — platform-admin publication readiness metrics](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/77)

This report supersedes the earlier after-PR-75 snapshot. It separates what is in the repository, what passed in disposable CI, what was observed on hosted Staging and Production, and what remains unverified.

## 1. Main branch and automated verification

The verified main commit is `8360ee6`. It contains the bilingual marketplace foundation, customer Auth/profile/address/order-history code, guest Auth gated behind Turnstile configuration, restaurant management workspaces, modifier and ingredient customization, delivery and dine-in checkout RPCs, order lifecycle/audit history, the platform-admin moderation console, database publication-readiness enforcement and admin-side readiness metrics.

The main-commit push workflows completed successfully:

- [CI run 50854250934](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50854250934): dependency audit, build, TypeScript, lint, formatting and tests.
- [Supabase local Auth/PostgREST run 50854250823](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50854250823): disposable local reset, migration ledger, ACL/RLS, real local Auth/JWT and PostgREST, anonymous-user boundaries, order lifecycle, modifiers/ingredients, platform-admin and publication-readiness checks.
- [Cloudflare compatibility dry-run 50854250938](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50854250938): successful compatibility dry run. This is not a public deployment.

The current main branch contains 20 migration files: two original baseline migrations and 18 later migrations. The last two are `20261221200000_publication_guard_advisory_lock.sql` and `20261221210000_platform_admin_publication_readiness_metrics.sql`.

## 2. Specific hosted Staging regression found

**Project:** `DAWQLY-Staging`  
**Project ref:** `mpgutfjcfuaudzddkuhw`  
**Observed status:** `ACTIVE_HEALTHY`, PostgreSQL 17.12.

Read-only inspection found 19 public application tables, RLS enabled on all of them, and the order, order-item and customer-address schema. The environment has 14 currency records but zero Auth users, restaurants, branches, menu items, orders, order items or customer addresses. No Edge Functions are registered.

### Checkout ingredient snapshot mismatch

I executed the repository's existing `db/tests/menu-item-ingredient-checkout.sql` against Staging. The test ran its fixture setup in a transaction and failed at the first dine-in snapshot assertion. The database returned a snapshot shaped like:

```json
[{ "ingredient_id": "…", "name_ar": "طماطم", "name_en": "Tomato" }]
```

The current application readers for customer order history and the restaurant order queue require:

```json
[{ "id": "…", "name_ar": "طماطم", "name_en": "Tomato", "allergen_code": null }]
```

This is a real API/data-contract mismatch: the order history and kitchen UI expect an `id` field and allergen metadata which the live RPCs do not currently emit. It is not merely a migration filename issue.

The failing SQL test did not leave any data behind. A separate read-only count immediately afterwards confirmed zero Auth users, restaurants, orders, order items and ingredients. No permanent Staging data was modified by the test.

### Proposed forward-only repair in this PR

The current PR adds `db/migrations/20261221220000_align_ingredient_snapshot_contract.sql`. It replaces only the `submit_order` and `submit_dine_in_order` function definitions with the canonical source already present in the repository, restoring the server-derived `{id,name_ar,name_en,allergen_code}` snapshot and authenticated-only RPC grants. It does not alter the existing `order_items.removed_ingredients` column, rewrite order rows or change prices.

The migration is intentionally forward-only. A rollback to the old snapshot contract would reintroduce the defect and break the current clients. In the disposable CI workflow, the subsequent full ingredient-feature rollback restores the preceding RPC definitions as part of the complete reverse migration sequence.

The ingredient regression test has been moved to run **after** this repair migration, rather than before it. The new migration is included in the local Supabase migration-file check and the clean-reset ledger assertion. It is not yet applied to Staging or Production.

## 3. Staging migration history — preserve, do not rewrite

Staging currently reports 19 applied migration-ledger rows. Its ingredient history contains two older entries:

- `menu_item_ingredient_customization`
- `20261221170000_order_item_ingredient_removals`

These reflect an older split application history. The current repository has since consolidated that ingredient work into one canonical migration file. The current `main` branch also has two later migrations that are not yet applied to Staging:

- `20261221200000_publication_guard_advisory_lock.sql` — replaces the publication guard's parent-row lock with a transaction-scoped advisory lock to avoid the checkout/catalog-edit lock-order deadlock found in local HTTP testing.
- `20261221210000_platform_admin_publication_readiness_metrics.sql` — adds published branch/category/menu counts and `can_publish` to the protected platform-admin listing RPC.

The proposed snapshot-contract repair is the next repository migration, `20261221220000`.

Do not delete, rename or insert fake rows into `supabase_migrations.schema_migrations` to make Staging's historic ledger look identical to a clean reset. The correct process is to preserve the historic applied entries, apply reviewed forward-only migrations in order, and verify the live schema, function definitions and tests after each step.

## 4. Staging security and database observations

The observed Staging table ACL matrix is materially narrower than the original Production snapshot: `anon` has no table-write grants, and client roles lack `TRUNCATE`, `REFERENCES` and `TRIGGER` on the public application tables. Row-level security is enabled on all 19 public application tables.

The Staging Security Advisor has reported seven warnings for authenticated execution of `SECURITY DEFINER` RPCs:

- `admin_list_restaurants`
- `admin_set_restaurant_publication`
- `create_restaurant`
- `set_restaurant_member`
- `submit_dine_in_order`
- `submit_order`
- `transition_order_status`

The inspected definitions use an empty `search_path` and deny `anon` execution. These warnings still require function-by-function review of admin, owner, customer, manager, editor and tenant boundaries, including negative tests. They should not be suppressed just to clear the dashboard. Fourteen unused-index notices are informational; with no restaurant/order workload, they are not evidence that those indexes should be removed.

## 5. Production remains on its original baseline

The connected `DAWQLY-Production` project (`ryilcsjaeykbtkcdmncr`) remains healthy on PostgreSQL 17.12. The last read-only inspection found 16 public tables with RLS enabled, 14 currency records, no Auth users/restaurants/memberships/branches/categories/menu items, no `orders` or `order_items` tables, and only the original two migration entries. Its existing tables also retain broad historical structural privileges that require a separately reviewed least-privilege migration.

No Production schema, data, grants, function definitions, Auth settings or feature flags were changed during this work.

## 6. Hosting and launch state

The connected Vercel account has no project linked to this repository and no project named DAWQLY. The connected Cloudflare Pages account currently lists zero Pages projects. Therefore, a public DAWQLY site deployment has not been verified. The successful Cloudflare workflow is a compatibility dry run only.

The live feature flags remain gated. Staging contains no synthetic restaurant/catalogue data or real Auth test identities. Hosted Auth/PostgREST/browser E2E has not been completed.

## 7. Remaining work in priority order

1. **Complete PR CI for migration 22.** Require the disposable PostgreSQL suite, local Supabase Auth/PostgREST workflow, migration-ledger reset assertion, ingredient checkout tests and full rollback sequence to pass on the exact PR commit.
2. **Apply Staging migrations in sequence only after CI passes:** migration 20 (advisory-lock publication guard), migration 21 (platform-admin readiness metrics), then migration 22 (ingredient snapshot contract). Use the Supabase migration mechanism, preserve every historic ledger row and verify the exact function definitions after each application.
3. **Re-run hosted SQL acceptance:** ingredient delivery and dine-in snapshots, allergen fields, idempotent retry, non-removable/unpublished rejection, unchanged server-calculated prices, publication guard checks and platform-admin moderation. All synthetic fixtures must roll back.
4. **Complete real hosted Auth/PostgREST and browser tests** using disposable Staging identities/JWTs for customers, guests, restaurant owners/managers/editors and platform admins. Cover signup/confirmation/session expiry, CAPTCHA/Turnstile, address ownership, order history, restaurant queue and cross-tenant denial.
5. **Review the seven privileged RPC warnings** with explicit negative cases and document accepted exceptions.
6. **Populate controlled synthetic Staging catalogues** and validate mobile browsing, modifier groups, removable ingredients, delivery/dine-in checkout, order state transitions and admin approval. Reset fixtures after the test.
7. **Select and connect a free-first preview host**, configure only public Supabase values in browser variables and keep privileged keys server-side. Verify HTTPS, mobile/PWA shell, error states and runtime logs.
8. **Plan Production separately:** inspect backup/restore, reconcile schema and migration history, rehearse the exact approved migration sequence, confirm ACL/RLS and obtain explicit owner approval before any production change.
9. **Build later blueprint capabilities as separate projects/milestones:** 3D/AR menu viewing, AI call-center/WhatsApp agent with human handoff, payments, table/QR sessions, delivery dispatch/tracking and notifications. They are not operational today.

## 8. Release decision

**DAWQLY is not ready for public production launch or real orders.** The main branch has a substantial working application and green CI/local integration checks. However, a live Staging regression has exposed a checkout ingredient snapshot mismatch, Staging is still missing the two migrations from current main, the new repair is awaiting PR CI, hosted Auth/browser acceptance and synthetic catalogue validation remain open, Production is still on the original baseline, and no public hosting project is connected.

The immediate next gate is to merge only after the clean-reset workflows pass, then apply migrations 20–22 to Staging and rerun the hosted SQL acceptance suite. Do not enable live checkout or modify Production before these gates pass.
