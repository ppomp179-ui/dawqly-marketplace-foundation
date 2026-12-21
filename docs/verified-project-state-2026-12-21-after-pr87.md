# DAWQLY — verified project state after PR #87

**Verification date:** 2026-12-21  
**Repository:** `ppomp179-ui/dawqly-marketplace-foundation`  
**Merged main commit:** `d3ae54b740a53b2663114f9471e7d9ec6d597c54`  
**Latest merged work:** PRs #79–#83 — hosted checkout contract, phase roadmap, Auth race protection, PWA/brand alignment and the Cloudflare Workers Preview deployment path.

This report supersedes the after-PR-82 snapshot. The original 20-page blueprint remains the product scope reference; this report separates implemented code, tested backend behavior, hosted database state, Cloudflare hosting readiness and the features that remain unbuilt.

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

## 5. Production remains untouched and not launch-ready

The connected `DAWQLY-Production` project (`ryilcsjaeykbtkcdmncr`) remains on its original two migration entries. The earlier read-only snapshot found 16 public tables with RLS enabled, 14 currency rows, no Auth users or restaurant/catalogue data, no `orders`/`order_items` tables and broad historical structural table grants. Its two Advisor warnings are for `create_restaurant` and `set_restaurant_member`.

No Production DDL, migration, data seed, permission change, Auth setting or feature flag was changed in this work. The new order migrations and least-privilege ACL corrections must be separately rehearsed and approved before any Production rollout.

## 6. Cloudflare hosting and public availability

**Cloudflare Workers is the only intended hosting target. Vercel is not used.** The current main branch uses TanStack Start + Nitro's `cloudflare-module` preset; no root Wrangler config has been committed because Nitro generates the deploy config during the build at `.output/server/wrangler.json`.

### Verified Cloudflare build

- Main commit: `b37302fa72a6f1bd563c232fa9aaa03f1e787278`.
- [Cloudflare Workers compatibility run 50861900703](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50861900703): success on the exact main commit.
- Nitro generated the Cloudflare Worker server bundle and `.output/public`.
- Wrangler 4.176.1 read the Nitro-generated config, packaged 43 static assets and reported a dry-run upload size of about 1.93 MiB (about 410 KiB gzip).
- This is a successful **dry run only**; it does not create a Worker or publish a website.

### Cloudflare account inventory

- Account ID: `0b49fba7878c77a0c2be8e13983aa13c`.
- Account workers.dev subdomain: `bdh39058`.
- No Cloudflare Pages projects and no zones/custom domains were returned by the account inventory.
- The only existing Worker found was `bybit-bridge`, an unrelated project. It was not modified.
- The account has no Workers Builds token and no build configuration for DAWQLY.
- The connected Cloudflare OAuth integration cannot call the user-token API; Cloudflare returned 403 stating that API Tokens Read/Write is not available to this OAuth connection. No token was created or exposed.

### Prepared demo Preview deployment

The repository now includes `.github/workflows/cloudflare-preview-deploy.yml`. It builds `main` with Bun 1.4.5 and deploys a separate Worker named `dawqly-marketplace-preview`, not the unrelated Worker and not a Production backend. Deployment is guarded by a manual `workflow_dispatch` boolean or the opt-in repository variable `DAWQLY_CLOUDFLARE_PREVIEW_DEPLOY_ENABLED=true`.

The workflow requires these GitHub Actions settings:

- Secret: `CLOUDFLARE_API_TOKEN` — a user-owned API token scoped to this Cloudflare account with the permissions needed to deploy Worker scripts.
- Variable: `CLOUDFLARE_ACCOUNT_ID` — `0b49fba7878c77a0c2be8e13983aa13c`.
- Optional variable: `DAWQLY_CLOUDFLARE_PREVIEW_DEPLOY_ENABLED=true` to allow subsequent main pushes to refresh the Preview automatically. Leave unset until the first manual Preview has been accepted.

The expected address after a successful first deployment is `https://dawqly-marketplace-preview.bdh39058.workers.dev`; it is **not active yet**. The connected OAuth session cannot create the required user-owned token. Create/store it through Cloudflare and GitHub secure settings only; never paste it into chat or commit it.

The Preview build runs with the repository's demo-first defaults. It must not be connected to Supabase Production or receive a service-role key. The Preview URL is public unless an Access policy is added, so it must contain only demo data and no private customer information.

No public production website has been verified. A successful Preview deploy will prove hosting and browser behavior only; it will not satisfy hosted Auth, real catalogue, checkout, Production migration or operational launch gates.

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

1. Complete hosted Staging real-user Auth/JWT/browser tests. Use disposable accounts and approved test fixtures; the database is currently empty.
2. Review the seven Staging SECURITY DEFINER warnings function by function and document accepted exceptions plus negative authorization cases.
3. Add a small synthetic Staging catalogue and execute the full browser flow: public list/detail, restaurant workspace, modifiers/ingredient removals, delivery/dine-in checkout, customer history, restaurant queue and admin approval. Remove synthetic fixtures afterward.
4. Store the scoped Cloudflare API token and account ID in GitHub Actions secure settings, manually deploy the gated demo Preview, and test HTTPS, all app routes, PWA assets, logs and rollback. Keep the Preview public data strictly fictional.
5. Confirm the hosted PostgREST schema list does not expose `dawqly_private` before enabling public operations.
6. Rehearse Production migrations 3–21 plus ACL/security changes using a backup/restore plan; reconcile the two historical Production migrations, verify all grants and get explicit owner approval before applying.
7. Build remaining Phase 6–7 features as separate milestones: payments, notifications, subscriptions, 3D/AR, AI phone/WhatsApp with human handoff, table QR and courier tracking.
8. Run a controlled Gaza pilot with a small approved set of restaurants only after all previous gates pass. Record failure rates, order acceptance latency, cancelled orders, delivery completion and customer support load before scaling.

## 9. Release decision

**DAWQLY is still not ready for public production launch or real orders.** PRs #79–#82 are merged. The Staging checkout snapshot regression is fixed, Auth session races are covered by regression tests, the DAWQLY PWA brand/cache is aligned, and all 19 Staging application tables have RLS with least-privilege client boundaries. The Cloudflare Worker bundle passes dry-run validation and a gated demo Preview deploy workflow is prepared, but no DAWQLY Worker has been published yet.

The remaining blockers are hosted real-user Auth/browser acceptance, approved restaurant/catalogue data, review of privileged RPC warnings, first Cloudflare Preview deployment, Production migration/ACL rollout and the unbuilt payment/notification/AI/3D/AR/dispatch capabilities. Keep live Production flags disabled until these release gates are independently verified.

## 10. Fine-grained Staging ACL and ownership review

A direct PostgreSQL privilege inspection on 2026-12-21 confirmed:

- All 19 current `public` application tables have RLS enabled; none is missing RLS.
- All 20 current public application relations (19 tables plus the audit sequence) are owned by `postgres`.
- `anon` has no INSERT, UPDATE or DELETE privilege on any public application table. Its table-level SELECT grant is limited to published public catalogue data and currencies; private profiles, addresses, memberships, roles, orders and order items are not granted to anonymous users.
- `authenticated` has no TRUNCATE, REFERENCES or TRIGGER privilege on any application table. `orders` and `order_items` have SELECT-only table grants; order creation and state changes use checked RPCs. Customer addresses/profiles and restaurant workspace writes remain protected by owner/role-scoped RLS.
- The audit sequence has no USAGE/SELECT/UPDATE grant to `anon` or `authenticated`.
- `service_role` retains broad table/sequence access and PostgreSQL's `BYPASSRLS` attribute. It is a trusted server credential only; it must never be placed in browser-visible variables or shipped to the client.
- The `dawqly_private` schema grants USAGE but not CREATE to API roles. `restaurant_is_published(uuid)` is `SECURITY INVOKER`, uses an empty `search_path`, and has the execution grant required for catalogue policy evaluation.

The current application objects and SQL migration session are owned by `postgres`. Its global and `public` schema default privileges revoke client access to future tables, sequences and functions, while granting trusted `service_role` access. Broad default ACL entries for the Supabase-managed `supabase_admin` role belong to platform internals and were not changed. The hosted PostgREST `db-schemas` setting was not exposed by the SQL inspection; verify that `dawqly_private` is not an exposed API schema before public activation.

## 11. Latest merged code checks

- PR #81 — Auth session operation sequencing — merged. CI and Cloudflare compatibility dry run passed; delayed restore/refresh responses can no longer overwrite a newer sign-in or recreate a session after logout.
- PR #82 — PWA and brand alignment — merged. CI and Cloudflare compatibility dry run passed; browser theme, manifest, SVG favicon, PWA icon, offline page and service-worker shell cache now use the DAWQLY palette and cache v2.
- Main Cloudflare Workers dry run [50861900703](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50861900703) passed on `b37302fa72a6f1bd563c232fa9aaa03f1e787278`.

## 12. PR #83 — Cloudflare Preview deployment path merged

PR #83 was merged to `main` as `d3ae54b740a53b2663114f9471e7d9ec6d597c54`. It adds a guarded workflow at `.github/workflows/cloudflare-preview-deploy.yml` and extends the Cloudflare dry-run check to validate the explicit Worker name `dawqly-marketplace-preview`.

PR #83's CI [50864591361](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50864591361) and Cloudflare dry run [50864591422](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50864591422) both passed before merge. On the merge commit, the Cloudflare dry run [50864780052](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50864780052) also passed. The Preview deploy workflow [50864780040](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50864780040) was skipped by the default guard; this is expected and confirms that no Worker is deployed until credentials and an explicit opt-in are configured.

The workflow requires a user-owned Cloudflare API token stored as the GitHub Actions secret `CLOUDFLARE_API_TOKEN`, plus the Cloudflare account ID stored as the Actions variable `CLOUDFLARE_ACCOUNT_ID`. An optional repository variable `DAWQLY_CLOUDFLARE_PREVIEW_DEPLOY_ENABLED=true` enables later main pushes to refresh the Preview. Alternatively, a manual workflow dispatch must explicitly set `deploy_preview=true`. Do not paste the token into ChatGPT or commit it.

## 13. Post-merge main verification

After PR #83 was merged, main CI [50865037734](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50865037734) passed on the documentation-only verification commit `f3a40b5e3ea70903b83958d7dfac83a1bce93a40`. The Cloudflare Workers dry run [50864780052](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50864780052) passed on the PR #83 merge commit. The Cloudflare Preview deployment run [50864780040](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50864780040) was skipped by the default guard, so no Worker was created or published.

## 14. PR #86–#87 — live directory stale-request protection

PR #86 merged the live public restaurant directory race-condition fix as `9893cc4d9911f43858a12f010516199ccf607ce1`. It now synchronizes route-provided search text when the component remains mounted, aborts in-flight pagination on retry/unmount, prevents overlapping load-more calls and rejects stale responses before appending rows. PR #87 merged regression tests for route-query synchronization and aborting an in-flight pagination request on unmount as `805b070e586b94c206162d5aa4c51dc93cb8a8d5`.

PR #86 CI [50866605049](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50866605049) passed. PR #87 CI [50867664506](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50867664506) passed, including the new component regression tests. After PR #87 merge, main CI [50867869944](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50867869944) and Cloudflare Workers dry run [50867870037](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50867870037) both passed. Preview deployment [50867869901](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50867869901) was skipped by its default safety gate; no DAWQLY Worker is live.
