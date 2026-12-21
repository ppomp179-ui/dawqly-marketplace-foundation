# DAWQLY — verified project state after PR #79

**Verification date:** 2026-12-21  
**Repository:** `ppomp179-ui/dawqly-marketplace-foundation`  
**Merged main commit:** `624eeab4c3e3ac3c94159b4d851c91cd18aef804`  
**Latest merged repair:** [PR #79 — align ingredient checkout snapshots with clients](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/79)

This report supersedes the after-PR-77 snapshot. The original 20-page blueprint remains the product scope reference; this report separates implemented code, tested backend behavior, hosted database state and the features that remain unbuilt.

## 1. Current application surface

The current main branch contains these routes:

- `/` — bilingual marketplace homepage.
- `/restaurants` — public restaurant directory.
- `/restaurants/$slug` — restaurant detail and menu.
- `/cart` — demo cart or gated live cart/checkout.
- `/orders` — customer order history (feature-gated).
- `/restaurant-dashboard` — authenticated restaurant workspace and order queue.
- `/platform-admin` — platform-admin restaurant moderation and readiness.
- `/how-it-works` — product explainer.

The repository also contains modules and tests for Auth/session management, public catalogue reads, customer profiles/addresses, cart/checkout RPC calls, order history, restaurant workspace, modifiers, order status auditing, platform moderation, currency handling, PWA assets and Supabase client security.

### Implemented, but still gated or not activated in Production

- Arabic-first RTL and English LTR interface, responsive pages and demo data.
- Optional public Supabase catalogue adapter with strict loading/error/empty/not-found states.
- Customer registration, login, email confirmation, session refresh and logout.
- Guest Supabase Anonymous Auth + Turnstile foundation behind default-off flags.
- Customer profile and private saved addresses.
- Cart using product/branch/modifier/ingredient identifiers, not trusted browser totals.
- Delivery and dine-in checkout through server-authoritative RPCs.
- Restaurant branches, categories, menu, ingredients, modifier groups/options, hours and delivery zones.
- Restaurant order queue and role-checked order lifecycle.
- Actor-attributed order-status audit history.
- Platform-admin restaurant listing/moderation and catalogue completeness metrics.
- PWA installation shell and static offline fallback.

The live runtime gates remain off until hosted Auth, catalogue and order acceptance are complete. Demo mode remains separate and does not create real orders.

## 2. PR #79 repair — now merged and applied to Staging

A direct Staging execution of `db/tests/menu-item-ingredient-checkout.sql` exposed a genuine mismatch: its delivery and dine-in RPCs stored removed-ingredient snapshots as `{ingredient_id,name_ar,name_en}`, while current customer-history and restaurant-kitchen readers require `{id,name_ar,name_en,allergen_code}`.

PR #79 added migration `20261221220000_align_ingredient_snapshot_contract.sql`. It replaces the two RPC definitions with the canonical authenticated-only implementations, preserves the existing `order_items.removed_ingredients` column and all order data, and makes no changes to price calculation. It is a forward-only compatibility repair because restoring the old JSON shape would break the current clients.

**PR #79 was merged** to main as commit `624eeab`. On the exact PR commit, all required checks passed:

- [CI](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50857343676) — success (build, TypeScript, lint, Prettier and unit tests).
- [Secure checkout SQL staging](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50857344891) — success (PostgreSQL apply, ingredient test after migration 22 and full reverse-migration cleanup).
- [Supabase local Auth/PostgREST](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50857343633) — success (clean local reset, ledger assertion, real local Auth/JWT and PostgREST, RLS and RPC tests).

The merged main CI push check [50858180333](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50858180333) passed. The corresponding main-commit local Auth/PostgREST workflow [50858177986](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50858177986) also completed successfully.

## 3. Hosted DAWQLY-Staging — current observed state

**Project:** `DAWQLY-Staging`  
**Project ref:** `mpgutfjcfuaudzddkuhw`  
**Observed status:** `ACTIVE_HEALTHY`, PostgreSQL 17.12.

The following migrations were applied with Supabase's migration operation, in order:

1. `publication_guard_advisory_lock` — fixes the publication trigger's lock order using a transaction-scoped advisory lock.
2. `platform_admin_publication_readiness_metrics` — adds published branch/category/menu counts and `can_publish` to the protected admin listing RPC.
3. `align_ingredient_snapshot_contract` — aligns delivery and dine-in ingredient snapshots with the current client contract.

The hosted ledger now contains **22 entries**. The three newly applied records are present as:

- `20261221172656 publication_guard_advisory_lock`
- `20261221172658 platform_admin_publication_readiness_metrics`
- `20261221172700 align_ingredient_snapshot_contract`

Staging's older history contains two legacy ingredient entries (`menu_item_ingredient_customization` and `20261221170000_order_item_ingredient_removals`). These were preserved. The ledger was not edited manually or rewritten to mimic the clean 21-file repository history.

### Read-only inventory after tests

- 19 public application tables; RLS enabled on 19/19.
- 14 currency rows.
- Zero Auth users, restaurants, memberships, branches, categories, menu items, ingredients, modifier groups, customer addresses, orders or order items.
- No Edge Functions registered.
- `anon` has no table-write grants.
- `anon` and `authenticated` have zero `TRUNCATE`, `REFERENCES` and `TRIGGER` grants across the public application tables.

### Hosted Staging SQL tests — all passed

The following test suites were executed against Staging; tests that used synthetic fixtures ran inside transactions and rolled them back:

- Removable ingredient validation and delivery/dine-in snapshot shape, idempotency and price invariance.
- Dine-in checkout, branch eligibility, idempotency and lifecycle.
- Modifier group/option/assignment tenant isolation.
- Platform-admin listing, moderation, audit, non-admin denial and ACL.
- Restaurant publication readiness, advisory lock, private trigger function security and deferred-trigger behavior.
- Effective ACLs and future default privileges.
- Anonymous Auth guest checkout and restaurant-admin boundary.
- Auth profile creation trigger.
- Customer address ownership, RLS, default selection and ACL.
- Function ACL and empty `search_path`.
- SECURITY DEFINER privilege boundaries and tenant isolation.
- RLS plus secure checkout RPC integration.
- Negative validation, isolation and lifecycle checks.
- Order foreign-key indexes.
- Consolidated order read policies.
- Checkout schema/RLS/RPC smoke checks.

A post-test read-only count confirmed all fixture tables remain empty. The RPC definitions now include both the ingredient `id` and `allergen_code` fields; the publication guard uses the advisory lock.

## 4. Security Advisor findings

Staging still reports seven authenticated-callable SECURITY DEFINER RPCs:

- `admin_list_restaurants`
- `admin_set_restaurant_publication`
- `create_restaurant`
- `set_restaurant_member`
- `submit_dine_in_order`
- `submit_order`
- `transition_order_status`

These are intentional API entrypoints; the connected client roles must call them. The inspected functions use an empty `search_path`, deny anonymous execution and contain identity/role/tenant checks. The staged negative tests and direct RPC ACL tests passed. The seven lint warnings remain open for a formal function-by-function security review; they must not be silenced by indiscriminately revoking authenticated execution.

Production currently reports two warnings for the older `create_restaurant` and `set_restaurant_member` functions. Staging also reported 14 unused-index informational notices; there is no real order workload yet, so do not delete indexes based on those notices.

### Fine-grained Staging ACL and ownership review

A direct PostgreSQL privilege inspection on 2026-12-21 confirmed:

- All 19 current `public` application tables have RLS enabled; none is missing RLS.
- All 20 current public application relations (19 tables plus the audit sequence) are owned by `postgres`.
- `anon` has no INSERT, UPDATE or DELETE privilege on any public application table. Its table-level SELECT grant is limited to the published public catalogue and currencies; private profiles, addresses, memberships, roles, orders and order items are not granted to anonymous users.
- `authenticated` has no TRUNCATE, REFERENCES or TRIGGER privilege on any application table. `orders` and `order_items` have SELECT-only table grants; order creation and state changes use the checked RPCs. Customer addresses and profiles have the required table grants but remain protected by owner-scoped RLS. Restaurant workspace writes are similarly restricted by RLS and the role-checked application paths.
- The audit sequence has no USAGE/SELECT/UPDATE grant to `anon` or `authenticated`.
- `service_role` retains broad table/sequence access and has PostgreSQL's `BYPASSRLS` attribute. This is a trusted server credential only; it must never be placed in browser-visible variables or shipped to the client.
- The `dawqly_private` schema grants USAGE but not CREATE to the API roles. The helper `restaurant_is_published(uuid)` is `SECURITY INVOKER`, uses an empty `search_path`, and has EXECUTE grants for catalogue policy evaluation. Other private privileged helpers deny `anon` execution; the sensitive definer RPCs are individually covered by the SQL security tests.

### Future object defaults

The current application objects are owned by `postgres`, which is also the verified SQL migration session role. Global and `public` schema default privileges for that owner revoke client access to new tables, sequences and functions, while granting the intended trusted `service_role` access. This is covered by `secure-checkout-ci-acl-hardening.sql`.

The catalog also contains broad default ACL entries for the Supabase-managed superuser `supabase_admin` (and other platform schemas). Those entries are platform-managed and do not own the current DAWQLY application tables; the application's actual objects and migration session are owned by `postgres`. Do not mutate Supabase platform-role defaults as a project-level cleanup. Keep future DAWQLY migrations running under the reviewed `postgres` owner and re-run the ACL/default-privilege regression after schema changes.

The connected database inspection does not by itself expose the hosted PostgREST `db-schemas` setting. The committed local Supabase configuration exposes only `public`; hosted real-JWT/PostgREST acceptance should additionally confirm that `dawqly_private` is not exposed as an API schema before public activation.

## 5. Production remains untouched and not launch-ready

The connected `DAWQLY-Production` project (`ryilcsjaeykbtkcdmncr`) remains on its original two migration entries. The earlier read-only snapshot found 16 public tables with RLS enabled, 14 currency rows, no Auth users or restaurant/catalogue data, no `orders`/`order_items` tables and broad historical structural table grants. Its two Advisor warnings are for `create_restaurant` and `set_restaurant_member`.

No Production DDL, migration, data seed, permission change, Auth setting or feature flag was changed in this work. The new order migrations and least-privilege ACL corrections must be separately rehearsed and approved before any Production rollout.

## 6. Hosting and public availability

The connected-account checks did not find a Vercel project linked to this repository or a Cloudflare Pages project for DAWQLY. Cloudflare compatibility dry-runs are not deployments. Therefore, no public production website has been verified. A Lovable project/preview is not evidence that the public website is deployed and connected to the current backend.

A preview host, hostname, Supabase URL/publishable key, secure environment variables, HTTPS, runtime logging and deployment rollback plan remain to be configured and verified.

## 7. Original blueprint phase map (0–8)

| Blueprint phase                                     | Current verified state                                                                                                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 — identity, architecture and decisions            | Reference scope and core technology decisions are established.                                                                                                                              |
| 1 — marketplace UI and UX                           | Core web routes, bilingual RTL/LTR, demo and responsive foundation are implemented; production visual QA on real devices remains.                                                           |
| 2 — database and security                           | Major schema, RLS, ACL, order RPCs and hosted Staging tests exist; Production migration and ACL rollout is not done.                                                                        |
| 3 — live catalogue                                  | Read adapters and route integration exist; Staging has no approved restaurant catalogue records and Production is empty.                                                                    |
| 4 — accounts and workspaces                         | Customer Auth/profile/address code and restaurant roles/workspaces exist behind gates; real hosted Auth/role acceptance remains.                                                            |
| 5 — cart and orders                                 | Server-authoritative delivery/dine-in foundations, ingredient/modifier validation, snapshots, idempotency, lifecycle and tests are present; no real customer/restaurant order pilot exists. |
| 6 — administration, subscriptions and notifications | Restaurant moderation and readiness metrics exist; subscriptions, billing, full financial reporting and operational notifications are not built.                                            |
| 7 — AI and communications                           | AI phone/WhatsApp/voice agent, provider webhooks, human handoff and retrieval/orchestration are not implemented.                                                                            |
| 8 — pilot and scale                                 | Not started: no public hosting, approved live catalogue, real hosted Auth acceptance, restaurant pilot, support runbook or operational KPI review.                                          |

### Additional blueprint requirements not implemented

Repository searches found no implementation for:

- 3D/AR menu viewer or 3D product assets.
- AI Call Center / WhatsApp voice or chat integration, agent orchestration, RAG or human handoff.
- Payment gateway, capture/refund or settlement.
- Table QR, seat assignment or waiter sessions.
- Courier/driver app, dispatch, GPS or live delivery tracking.
- Operational push/email/SMS notifications and secure webhook delivery.
- Subscription plans, billing enforcement or metered usage.

These are future work, not hidden/activated features.

## 8. Next delivery gates

1. Finish the main-commit Supabase local Auth/PostgREST action and keep its result attached to `624eeab`.
2. Complete hosted Staging real-user Auth/JWT/browser tests. Use disposable accounts and approved test fixtures; the database is currently empty.
3. Review the seven Staging SECURITY DEFINER warnings function by function and document accepted exceptions plus negative authorization cases.
4. Add a small synthetic Staging catalogue and execute the full browser flow: public list/detail, restaurant workspace, modifiers/ingredient removals, delivery/dine-in checkout, customer history, restaurant queue and admin approval. Remove synthetic fixtures afterward.
5. Configure a free-first preview deployment and verify HTTPS, mobile layouts, PWA, public environment variables, logs and rollback.
6. Rehearse Production migrations 3–21 plus ACL/security changes using a backup/restore plan; reconcile the two historical Production migrations, verify all grants and get explicit owner approval before applying.
7. Build remaining Phase 6–7 features as separate milestones: payments, notifications, subscriptions, 3D/AR, AI phone/WhatsApp with human handoff, table QR and courier tracking.
8. Run a controlled Gaza pilot with a small approved set of restaurants only after all previous gates pass. Record failure rates, order acceptance latency, cancelled orders, delivery completion and customer support load before scaling.

## 9. Release decision

**DAWQLY is still not ready for public production launch or real orders.** The latest code and hosted Staging order foundations are materially stronger: PR #79 is merged, all three PR checks passed, three missing forward migrations are applied to Staging, the hosted ingredient snapshot regression is fixed, and the expanded Staging SQL security/order tests passed with no persistent fixtures.

The remaining blockers are real hosted Auth/browser acceptance, approved restaurant/catalogue data, review of privileged RPC warnings, preview hosting, Production migration/ACL rollout and the unbuilt payment/notification/AI/3D/AR/dispatch capabilities. Keep live Production flags disabled until these release gates are independently verified.
