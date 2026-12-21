# DAWQLY — verified project state after PR #75

**Verification date:** 2026-12-21  
**Repository:** `ppomp179-ui/dawqly-marketplace-foundation`  
**Verified main commit:** `5ca8e93fcc9ebe4160a8641dbd339195549823ad`  
**Latest feature merge:** [PR #75 — restaurant publication readiness guard](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/75)

This is a current-state supplement to the original DAWQLY Master Blueprint and the earlier staging report. It distinguishes code present in GitHub, behavior tested in disposable environments, state observed on hosted Staging, and state observed on Production.

## 1. Current repository and CI

The current `main` HEAD is `5ca8e93` (2026-12-21 16:52 UTC). PR #75 adds database enforcement that a published restaurant must have a published branch, a published category and at least one published/available menu item in a published category. It also replaces an earlier parent-row lock with a transaction-scoped advisory lock after a real local HTTP concurrency test exposed a checkout/catalog-edit deadlock.

The following workflows completed successfully on the current main commit:

- [CI run 50851063243](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50851063243).
- [Supabase local Auth and PostgREST run 50851063275](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50851063275). All job steps completed, including disposable Supabase reset, clean migration-ledger assertion, ACL checks, real local Auth/JWT and PostgREST coverage, guest privilege boundaries, dine-in lifecycle, modifier and ingredient validation, platform-admin moderation and publication-readiness tests.

These results verify the exact repository commit and disposable/local test environments. They do not prove that hosted Staging has completed all real-user/browser tests or that Production is ready.

## 2. Features now present in main

The current codebase includes:

- Arabic-first bilingual marketplace UI, RTL/LTR, home, restaurant directory, restaurant detail and demo mode.
- Optional live public catalogue reader with explicit loading, error, empty and not-found states.
- Customer sign-up/sign-in, session handling, profiles and private addresses behind feature gates.
- CAPTCHA-protected guest Auth foundation behind feature gates.
- Cart and server-authoritative delivery and dine-in checkout RPC adapters, with prices and order snapshots derived on the server.
- Restaurant workspaces for branches, categories, menu items, ingredients, modifier groups/options, business hours and delivery zones.
- Customer order history and a restaurant order queue with delivery/dine-in-specific status transitions.
- Actor-attributed order-status audit history.
- Platform-admin restaurant moderation and approval RPCs, with checks for catalog completeness.
- Database-enforced publication readiness across direct table writes as well as the admin RPC.
- Installable PWA shell and offline fallback; this is not offline ordering or data synchronization.

Code presence and local tests are not the same as Production activation. Live feature flags remain gated until the release conditions below pass.

## 3. Live DAWQLY-Staging inspection

**Project:** `DAWQLY-Staging`  
**Project ref:** `mpgutfjcfuaudzddkuhw`  
**Observed health:** `ACTIVE_HEALTHY`, PostgreSQL 17.12.

Read-only database inspection on 2026-12-21 found:

- 19 public application tables; RLS is enabled on all 19.
- 14 currency rows.
- Zero Auth users, restaurants, branches, menu items, orders, order items and customer addresses.
- Delivery and dine-in order tables and RPCs are present.
- No Edge Functions are registered.
- Client-role table privileges no longer include `TRUNCATE`, `REFERENCES` or `TRIGGER`. `anon` has no table write privileges; its read access is limited to catalog tables. Authenticated write privileges are limited to the relevant application tables and remain subject to RLS.

### Staging migration-history discrepancy — release blocker

Staging currently reports 19 migration-ledger entries. Its ledger contains the historical name `20261221170000_order_item_ingredient_removals`, for which there is no matching migration file in current `main`. Current `main` contains `20261221170000_menu_item_ingredient_customization.sql` and the later `20261221200000_publication_guard_advisory_lock.sql`. Staging has the publication-readiness guard migration, but does not have the final advisory-lock migration recorded as applied.

Do not delete or rename rows in `supabase_migrations.schema_migrations` by hand. Do not push migration 20 until the old ledger entry is reconciled against the exact schema changes already present in Staging and a repeatable, reviewed migration sequence is established. The migration-ledger mismatch is a deployment blocker, not a reason to bypass history checks.

## 4. Staging Security Advisor findings

The latest Staging Security Advisor inspection returned seven warnings for `SECURITY DEFINER` functions callable by `authenticated`:

- `admin_list_restaurants`
- `admin_set_restaurant_publication`
- `create_restaurant`
- `set_restaurant_member`
- `submit_dine_in_order`
- `submit_order`
- `transition_order_status`

The live definitions inspected use an empty `search_path`; the same functions deny `anon` execution. Their intended authenticated RPC paths include platform-admin checks, owner checks, anonymous-session restrictions, server-side input/price validation or manager-only order transitions. Supabase's lint is a warning about the exposed privileged function surface, not by itself proof that each function is exploitable. However, all seven must remain in the human security-review register until function-by-function negative tests and authorization boundaries have been independently reviewed. Do not silence the warnings merely to make the dashboard green.

Staging also reports 14 unused-index informational findings. With no restaurant or order workload in the project, these are not sufficient evidence that indexes should be deleted.

## 5. Production remains separate and unchanged

The connected `DAWQLY-Production` project (`ryilcsjaeykbtkcdmncr`) remains healthy on PostgreSQL 17.12. The read-only Production snapshot shows:

- 16 public tables with RLS enabled and 14 currency records.
- No Auth users, restaurants, memberships, branches, categories or menu items.
- No `orders` or `order_items` tables and no live order submission/status RPCs.
- Only the original two migration entries: `20261217130527_dawqly_phase2_initial_schema` and `20261217130942_dawqly_currency_fk_index`.
- Broad historical table ACLs remain on the existing Production tables, including structural privileges that RLS does not govern. The least-privilege migration has not been applied there.
- Two Production Advisor warnings remain for authenticated execution of `create_restaurant` and `set_restaurant_member`.

No Production DDL, DML, migration, seed, permission change or runtime setting was performed as part of this verification.

## 6. Hosting and publication

A current connected-account lookup found no Vercel project linked to this repository and no Vercel project named DAWQLY. A current Cloudflare Pages account lookup returned zero Pages projects. Therefore, no public DAWQLY deployment was verified. A successful Cloudflare build/dry-run is not a deployment.

No production feature flag should be enabled and no public launch should be claimed on this evidence.

## 7. Remaining work — ordered release gates

1. **Reconcile Staging migration history.** Compare the legacy ingredient-removal entry to the exact migration effects and current repository files; preserve history and document the mapping. Then rehearse the complete repository migration sequence on Staging.
2. **Apply and verify migration 20 on Staging only.** Test publication guard behavior and concurrent checkout/catalog price edits after the history discrepancy is resolved. Re-run rollback and ACL/RLS suites.
3. **Complete hosted Auth/PostgREST E2E.** Use disposable real Auth identities/JWTs in Staging to exercise customer sign-up/confirmation/session expiry, guest Turnstile, profile/address ownership, restaurant owner/manager/editor roles, customer order reads and cross-tenant denial.
4. **Add controlled Staging fixtures.** Populate synthetic restaurants, branches, categories, items, ingredients, modifier groups, delivery zones and dine-in settings. Validate the public catalogue, cart, checkout, customer order history, restaurant queue and platform-admin approval in a browser. Remove or reset synthetic data after acceptance.
5. **Review all seven privileged RPC warnings.** Keep the intended authenticated RPCs where required, but independently verify every authorization branch, input bound, tenant boundary and negative case before deciding whether each Advisor finding is an accepted design exception.
6. **Verify CAPTCHA, abuse limits and recovery.** Test anonymous Auth/Turnstile, restaurant creation quota (including concurrency), duplicate checkout/idempotency, session expiry, backups and rollback.
7. **Prepare a preview deployment.** Choose one free-first hosting target, connect the Git repository, configure only public Supabase URL/publishable key in browser variables, and keep privileged keys server-side. Verify mobile layout, PWA, HTTPS, runtime logs and error handling before any public release.
8. **Plan Production separately.** Reconcile its historical migration ledger, compare exact schema/ACL/functions, rehearse backup and restore, obtain a maintenance window and owner approval, and only then consider the reviewed migration set. Do not use Production as a test environment.
9. **Build the later marketplace capabilities as separate milestones:** payment integration, table/QR sessions, courier dispatch and live tracking, customer/restaurant notifications, AI phone/WhatsApp agent with human handoff, and the 3D/AR menu viewer. These are not operational features today. Define provider, privacy, cost and acceptance requirements before implementation.

## 8. Release decision

**Current decision: not ready for public production launch or real orders.** The repository has a strong marketplace and order-processing foundation and the current main CI/local HTTP checks are green. Hosted Staging has the core schema and row-level security foundations, but has empty test data, an unresolved migration-history discrepancy and privileged-RPC warnings awaiting human review. Production is still at the original baseline and is not activated. Public hosting and the blueprint's later services remain outstanding.

The next engineering task is Staging migration-history reconciliation, not turning on checkout or modifying Production.
