# Audit follow-up report — 2026-12-18

Branch: `feature/freebuff-audit-followup` (based on `feature/freebuff-full-audit` at `68d36d2`).
This work builds on PR #12. It does not merge anything and does not change production.

## 1. Local Supabase Auth, PostgREST and RPC test

### What ran locally in the sandbox

Docker, Podman and the Supabase CLI are not available in this sandbox. The sandbox user cannot use `sudo`.
As a safe free alternative, the sandbox ran a real local stack built from official binaries:

- PostgreSQL 19.0 from `@embedded-postgres/linux-x64` (`19.0.0-beta.20`), real server process on port 55432.
- GoTrue / Supabase Auth `v2.200.0` (`auth-v2.200.0-amd64.tar.xz`), real server on port 9999. It ran its own 78 auth migrations.
- PostgREST `16.8` (`postgrest-v16.8-linux-static-x86-64.tar.xz`), real server on port 55431.
- A small local HTTP gateway on port 54321 mapped `/auth/v1` and `/rest/v1` to the two servers, matching the Supabase URL layout.
- The three repository migrations were applied directly, in order: foundation, secure order storage, hardening.

`db/tests/supabase-local-http-integration.mjs` ran against this stack and passed **64 assertions**:

- 7 synthetic users signed up through real GoTrue and received real HS256 JWTs with role `authenticated`.
- Identities: customer, second customer, tenant A owner, tenant A manager, tenant A editor, tenant B owner, platform admin.
- `submit_order` happy path through real PostgREST: server-calculated subtotal, delivery fee, total and item snapshot (including modifier label).
- Price tampering: a client-supplied `p_total` argument is rejected by the RPC signature; client price fields inside item JSON are ignored; stored total is unchanged.
- Cross-restaurant item, branch and delivery zone are rejected through the RPC.
- Unauthorized roles are rejected: anonymous RPC calls, customer status change, editor status change, platform admin without tenant membership, and second-tenant owner.
- RLS tenant isolation: each customer sees only own orders; tenant A staff see only tenant A orders and items; tenant B staff see only tenant B; admin without membership sees no order rows.
- Idempotency: same key and payload returns the same order UUID; same key with a different payload is rejected; one row is stored.
- Concurrent retry: 4 parallel HTTP RPC calls return the same order UUID; exactly one order and one item line exist.
- Order status transition rules: pending -> accepted -> preparing -> ready -> completed is allowed for owner/manager; pending -> ready, ready -> cancelled, completed -> accepted and cancelled -> accepted are rejected; pending -> cancelled is allowed.
- Direct table writes are blocked for `orders` and `order_items` (INSERT, UPDATE, DELETE) through PostgREST.
- Restaurant currency cannot change while catalog and orders exist; a second-tenant owner cannot change tenant A's restaurant.

The run used synthetic data only. No tokens were printed.

### CI job

`.github/workflows/supabase-local-http.yml` runs the same script on a free GitHub-hosted `ubuntu-latest` runner.
It uses `supabase/setup-cli@v1` pinned to CLI `3.7.0`, starts the disposable local Docker stack with `supabase start`, applies all three repository migrations (including `202612170003`), and runs `db/tests/supabase-local-http-integration.mjs`.
`supabase/config.toml` is local-only and contains no production URL, key or secret. It uses `[auth.email] enabled = true`; the deprecated `enable_signup` key was removed after the first CI run.
The workflow copies `db/migrations/*.sql` into `supabase/migrations/` only inside the CI job; it does not commit files under `supabase/migrations/`.

All three workflows passed on commit `4420d93`:

- CI: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50316849327
- Secure checkout SQL staging: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50316848929
- Supabase local Auth and PostgREST HTTP integration: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50316848829

The first Supabase CI run failed because two seed variables were unquoted for real `psql`. Commit `4420d93` fixed the quoting and the rerun passed. The final follow-up commit pins the CLI version and removes the config warning; it reruns the same workflows and its links are recorded in PR #13.

## 2. Production schema read-only review (F16)

Status: **Blocked**.

What was checked:

- The connected tools available here include GitHub only. There is no Supabase integration, MCP tool, CLI or credential in this environment.
- Environment variables contain no Supabase URL, key or token.
- The repository contains no production schema dump or full production migration history. The only SQL files are the review migrations, rollbacks and tests under `db/`.
- `docs/secure-order-ci-verification.md` records two production migration names (`20261217130527_dawqly_phase2_initial_schema`, `20261217130942_dawqly_currency_fk_index`) and the earlier read-only inspection. It does not contain table, column, policy, function or grant definitions.

No connection was made to production. Nothing was changed.

What the owner must provide to close F16:

1. A read-only schema-only dump from the production database, for example:
   `pg_dump --schema-only --no-owner --no-privileges "$READ_ONLY_PROD_URL" > prod-schema.sql`
   or the output of read-only catalog queries for tables, columns, constraints, indexes, RLS policies, functions and grants.
2. Or a temporary read-only role/connection handled by the owner. Then the schema can be compared with `db/migrations/` item by item.

## 3. PR #2 and PR #11 review (read-only)

### PR #2 — `chore/scale-readiness-and-free-first`

Files:

- Docs: `.env.example`, `docs/FREE_FIRST_SCALE_CHECKLIST.md`, `docs/SCALE_AND_RELEASE_PLAN.md`, `docs/SUPABASE_PUBLIC_CATALOG_INTEGRATION.md`.
- Code: `src/lib/supabase-public.ts`.

`supabase-public.ts` review:

- Safe for browser use: it reads only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`; it has no service-role key, writes, auth calls, checkout calls or secrets.
- It sends a GET to `/rest/v1/restaurants` with an explicit column list, `is_published=eq.true`, bounded page size 1..50, stable order and response shape checks. Public RLS remains the real boundary. No secret leak was found.
- It uses `VITE_SUPABASE_PUBLISHABLE_KEY`, while PR #11 uses `VITE_SUPABASE_ANON_KEY`. The two PRs disagree on the public key variable name. Pick one name before wiring either client.
- The PR body calls the change documentation-only, but it adds code.

Why `validate` fails:

- `bun run typecheck` fails in `src/lib/supabase-public.ts` with 11 TypeScript errors: 10 `TS4111` errors (index-signature properties such as `record.id` and `import.meta.env.VITE_...` need bracket access under `noPropertyAccessFromIndexSignature`) and 1 `TS2769` error for `signal: options?.signal` under `exactOptionalPropertyTypes`. The other checks were not reached in CI.
- `prettier --check` also flags the new docs and the new code file.

Verdict: **needs split and fixes; do not merge as-is.**
Concrete split:

1. Docs PR: the four docs and `.env.example`, formatted with Prettier. This can pass CI alone.
2. Code PR: `src/lib/supabase-public.ts` with TS fixes (bracket access for env and record fields, conditional `signal` spread), a bounded URL check, Prettier formatting, and unit tests for missing config, HTTP errors, malformed payloads, pagination bounds and URL handling.

### PR #11 — `docs/frontend-checkout-integration-gate`

Files:

- Workflows: `.github/workflows/frontend-checkout-contract.yml`, `.github/workflows/full-repository-quality-audit.yml`, `.github/workflows/supabase-local-checkout.yml`.
- SQL fixture: `db/tests/supabase-local-http-seed.sql`.
- Docs: `docs/frontend-checkout-integration-gate.md`, `docs/staging-free-verification-strategy.md`.
- Code/tests: `src/lib/checkout-rpc.ts`, `src/lib/checkout-rpc.test.ts`.
- Config: `supabase/config.toml`.

Workflow review against existing CI:

- `frontend-checkout-contract.yml`: duplicates existing CI (`ci.yml` already installs, runs all tests, typechecks and builds on every pull request). It has read-only permissions, no secrets and no skipped exit codes. Its push filter targets only the PR branch. Harmless but redundant.
- `full-repository-quality-audit.yml`: near copy of `ci.yml`; also duplicates test, lint, typecheck and build. It lacks the dependency audit and format check that `ci.yml` now has. Recommend delete or fold into `ci.yml`.
- `supabase-local-checkout.yml`: overlaps with existing `secure-checkout-staging.yml` and the new follow-up workflow. It copies only migrations 0001 and 0002, so it does not apply the 0003 hardening migration. Its concurrency seed is loaded but no parallel HTTP check runs. It writes the disposable local `service_role` key to step output even though no later step uses it; remove that output. It uses `version: latest` instead of a pinned CLI version. It has no conflicting triggers, no production secrets and no skipped exit codes.
- The two failing checks on PR #11 are `CI / validate` and `Full repository quality audit / quality`. Both fail at `bun run lint` with 20 `prettier/prettier` errors in `src/lib/checkout-rpc.ts` and `src/lib/checkout-rpc.test.ts`. The contract test, SQL staging and local Supabase HTTP jobs passed on the PR head.

`supabase/config.toml` review:

- `AGENTS.md` bans adding or editing `supabase/migrations/` and `drizzle/`, not `supabase/config.toml`. PR #11 does not commit files in `supabase/migrations/`; it copies them inside the workflow. So it does not break that rule.
- The config is local-only (`project_id = "dawqly-local-ci"`, local ports, Studio and SMTP disabled, no production reference or secret).
- Lovable compatibility: it has no generated header, but it adds a `supabase/` directory at the project root. Keep it local-only and never link it to production. Because `supabase/config.toml` has no Prettier parser, it must be listed in `.prettierignore` or `format:check` fails; the follow-up branch adds that ignore entry.

`src/lib/checkout-rpc.ts` review against real `submit_order`:

- Payload keys match the real RPC signature exactly: `p_restaurant_id`, `p_branch_id`, `p_delivery_zone_id`, `p_customer_name`, `p_customer_phone`, `p_delivery_address`, `p_customer_note`, `p_items`, `p_request_key`.
- Item shape matches `selected_option_ids`, and the adapter treats the scalar UUID response as a confirmed order ID.
- Guards match the RPC limits (quantity 1..50, 1..50 lines, up to 40 options, UUID checks, no duplicate options). It stays disabled unless `VITE_DAWQLY_LIVE_CHECKOUT === "true"` plus URL and key are present. It is not wired to the UI.
- Env variable mismatch with PR #2 (`VITE_SUPABASE_ANON_KEY` vs `VITE_SUPABASE_PUBLISHABLE_KEY`) needs one decision.

Verdict: **needs cleanup and workflow consolidation; do not merge as-is.**
Concrete recommendation:

1. Fix Prettier in the two TS files and add `supabase/config.toml` to `.prettierignore`.
2. Drop the `service_role` step output, pin the Supabase CLI version, and include migration 0003 if its workflow is kept.
3. Remove the duplicated quality and contract workflows; let `ci.yml` cover frontend checks.
4. Keep one local Supabase integration workflow. The follow-up branch adds the fuller version with all migrations and the full real-JWT HTTP matrix; PR #11's workflow should be dropped in favour of it.
5. Split docs from code/workflows and correct the PR description that says documentation-only.

No code from PR #2 or PR #11 was copied into the follow-up branch; they are unmerged and were reviewed read-only.

## 4. Real browser UI review (F19)

Playwright 1.66.1 with Chromium Headless Shell 161 ran against the local Vite dev server.
The review script and screenshots are in the chat workspace folder `ui-review/`; they are not committed to the repository.

The browser flow passed **52 checks**:

- Home in Arabic RTL and English LTR; language switch; persistence of language; demo ribbon on both.
- Home search, restaurant listing, category filter and URL updates; unknown category falls back to all 6 restaurants instead of 404.
- Restaurant detail, sample menu, customizer dialog, modifier selection and local cart save with honest demo confirmation.
- Cart page: two lines, demo labels, no checkout/payment controls, quantity increase, refresh persistence, remove one line, clear cart, empty state.
- Back and forward navigation, unknown restaurant slug page, unknown app route 404 page, how-it-works page.
- Arabic RTL restaurant, customizer save and cart.
- Sign-in button is disabled and titled as unavailable in the demo.
- Mobile 390x844 Arabic home, menu open, language switch, menu navigation, restaurant page, bottom-sheet customizer, cart; no horizontal overflow.
- No console errors and no uncaught page errors except the expected 404 document request from the deliberate bad-URL test.
- No network request to Supabase, RPC endpoints or order/checkout/payment URLs. Live checkout stays disabled.

### Bug found in the browser review

**F22 — Arabic cart shows modifier names in English.**

- Cause: the cart stores the stable English modifier key (`modifier.en`) and the cart page printed that key without localizing it.
- Fix: add `localizeSelectedModifiers` in `src/lib/cart.ts` and use it in `src/routes/cart.tsx`. Draft keys stay unchanged for storage compatibility and cross-language merging.
- Proof: new unit tests in `src/test/cart.test.ts`, plus the browser check "Arabic cart shows selected modifier in Arabic, not English key".

## 5. Remaining open items (updated 2026-12-18)

- **F16 Production schema:** Blocked. No read-only credential or schema dump is available. See sections 2 and 18.
- **F20 Security headers/CSP:** Fixed in PR #14 (`fix/security-headers-csp`, commit `582c36c`). See section 16.
- **F21 Multi-currency cart:** Fixed in PR #13 (commit `da52af5`). Subtotals are kept per currency and never added across currencies. See section 15.
- **Checkout adapter / environment name:** PR #2 and PR #11 agree on `VITE_SUPABASE_PUBLISHABLE_KEY`; live checkout stays disabled and unwired.

## 6. Production safety

- Production database: not connected, not changed.
- Production data: not changed.
- Deployment: not performed; no deployment settings changed.
- Live checkout: disabled by default and not wired into the UI.
- Paid services: none used. Local tests ran on free local binaries; CI uses free GitHub-hosted runners.
- Secrets: none added, logged or committed.

## 7. PR #2 and PR #11 conflicts and required cleanup

### File conflicts

- `db/tests/supabase-local-http-seed.sql`: **add/add conflict**. PR #11 adds a small one-user fixture; PR #13 adds the full 7-user, 3-tenant fixture used by the 64-assertion HTTP suite. Keep the PR #13 fixture and drop the PR #11 seed file.
- `supabase/config.toml`: **add/add conflict**. Both files are local-only and use the same local ports. PR #13 disables Studio and local SMTP, uses only the `public` schema, and adds protective comments. Keep one file, preferably the PR #13 version, and drop the PR #11 duplicate.
- `.github/workflows/supabase-local-checkout.yml` (PR #11) and `.github/workflows/supabase-local-http.yml` (PR #13): no text conflict, but duplicate purpose. PR #13 covers all three migrations, real Auth JWTs, RLS, RPC lifecycle, idempotency and concurrency, uses a pinned CLI, and does not write a local `service_role` output. Drop the PR #11 workflow and keep the PR #13 workflow.
- No file conflict between PR #2 and PR #12/PR #13. PR #2 adds `.env.example`, three docs, and `src/lib/supabase-public.ts`; none of those paths overlap PR #12, PR #13 or PR #11.

### Semantic conflict

- PR #2 uses `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.example` and `src/lib/supabase-public.ts`. PR #11 uses `VITE_SUPABASE_ANON_KEY` in `src/lib/checkout-rpc.ts` and its tests. The two PRs must use one public env variable name before either client is wired. This is an owner decision (section 9).

### Required cleanup before PR #2 can merge

1. Fix `src/lib/supabase-public.ts` TypeScript errors: bracket access for `import.meta.env` and record fields (`TS4111`), and conditional `signal` spread (`TS2769`).
2. Format the new doc and code files with Prettier.
3. Correct the PR body: it says documentation-only, but the PR adds code. Either split docs and code or update the description.
4. Add focused unit tests for missing config, HTTP errors, malformed payloads, pagination bounds and URL handling.
5. Apply the owner decision on the public env variable name.

### Required cleanup before PR #11 can merge

1. Fix Prettier in `src/lib/checkout-rpc.ts` and `src/lib/checkout-rpc.test.ts` so `bun run lint` passes.
2. Drop `.github/workflows/frontend-checkout-contract.yml` and `.github/workflows/full-repository-quality-audit.yml`; `ci.yml` already runs the full suite, lint, typecheck, format check, audit and build.
3. Drop `.github/workflows/supabase-local-checkout.yml`; PR #13 has the fuller workflow.
4. Drop `db/tests/supabase-local-http-seed.sql` and `supabase/config.toml` from PR #11; PR #13 provides both.
5. Keep `src/lib/checkout-rpc.ts` and its tests, but apply the owner decision on the env variable name.
6. Update the two docs to remove stale claims that the local Supabase rerun is pending; PR #13 now has a passing local Supabase HTTP CI run.
7. Correct the PR description if it still calls the change documentation-only.

### PR #11 status detail

- `checkout-contract` and `local-supabase-http` checks passed on PR #11 head `7bb70fe`.
- `validate` and `quality` failed at `bun run lint` because of 20 Prettier errors in the two checkout adapter files.
- The adapter is not wired to the UI and stays disabled unless `VITE_DAWQLY_LIVE_CHECKOUT === "true"`.

## 8. Safe merge order

1. **PR #13 → `feature/freebuff-full-audit`**: merge first after the final commit is green. It only adds tests, CI, docs and the F22 cart locale fix. No production impact.
2. **PR #12 → `main`**: merge after PR #13 is included and the owner accepts the release gates. F16 production schema comparison remains blocked; production migration stays gated.
3. **PR #2 → `main`**: merge after PR #12 only if the owner chooses to keep its docs and code together. Fix TypeScript, Prettier, PR description and add tests first. No file conflicts with PR #12 or PR #13.
4. **PR #11 → `main`**: merge last, after PR #2 and the env-name decision, and only after the cleanup in section 7. It overlaps PR #13 seed/config paths, so merging PR #13 first avoids add/add conflicts.
5. PR #3, #4 and #7 were not part of this review. Keep them separate and review them before any merge.

Do not merge PR #2 or PR #11 as-is. Do not merge anything to `main` until the owner approves the order above.

## 9. Decisions needed from the owner

1. **Public env variable name:** choose `VITE_SUPABASE_PUBLISHABLE_KEY` (PR #2) or `VITE_SUPABASE_ANON_KEY` (PR #11). One name must be used by both clients and `.env.example`.
2. **PR #2 shape:** keep docs and code in one PR after fixes, or split into a docs PR and a code PR.
3. **PR #2/#11 cleanup permission:** allow direct commits to those branches, or ask for clean replacement PRs. They were reviewed read-only and were not edited.
4. **F16 production schema:** provide a read-only schema-only dump or a read-only role, or explicitly defer production migration.
5. **F20 security headers/CSP:** choose the hosting target and headers policy.
6. **F21 multi-currency cart:** choose the mixed-currency cart rule.
7. **Merge approval:** approve PR #13 into `feature/freebuff-full-audit` and the later PR #12 merge into `main`.

## 10. Follow-up cleanup applied to PR #2 and PR #11

### PR #2 (`chore/scale-readiness-and-free-first`)

- Fixed strict TypeScript and Prettier in `src/lib/supabase-public.ts`.
- Hardened the public catalog client: URL protocol validation, trailing-slash normalization, and rejection of a `service_role` JWT placed in the browser key variable.
- Added `src/lib/supabase-public.test.ts` with 15 tests: missing configuration, incomplete configuration, service-role key rejection, legacy anon-role JWT acceptance, invalid URLs, endpoint and headers, trailing slashes, abort signal forwarding, page-size clamping (1..50), negative/fractional pages, HTTP 401/429/503 errors, non-array payloads, invalid JSON and malformed rows.
- PR description corrected to describe the code and tests, not documentation only.

### PR #11 (`docs/frontend-checkout-integration-gate`)

- Kept `src/lib/checkout-rpc.ts` and its tests; the adapter remains disabled by default and is not wired into the UI.
- Public env variable unified on `VITE_SUPABASE_PUBLISHABLE_KEY`; legacy `VITE_SUPABASE_ANON_KEY` is accepted only as a fallback.
- Removed duplicate files now owned by PR #13: `.github/workflows/supabase-local-checkout.yml`, `supabase/config.toml`, `db/tests/supabase-local-checkout-seed.sql`.
- Removed duplicate frontend workflows: `.github/workflows/frontend-checkout-contract.yml` and `.github/workflows/full-repository-quality-audit.yml`; `.github/workflows/ci.yml` already runs install, audit, typecheck, lint, format, tests and build.
- Updated the two docs to match the cleanup and the passing local Supabase HTTP workflow on PR #13.
- PR description corrected.

## 11. Deep security review (Phase 4)

### What was reviewed from the migration source

- Foundation migration: 16 public tables, RLS enabled on all 16, 60 policies, 14 ISO currencies with minor-unit checks.
- `SECURITY DEFINER` functions: `create_restaurant`, `set_restaurant_member`, `submit_order`, `transition_order_status`, plus private helpers `has_restaurant_role` and `is_platform_admin`. Every one sets `search_path = ''` and uses schema-qualified names.
- Grants: `PUBLIC` and `anon` are revoked on every RPC; `authenticated` has EXECUTE only on the intended RPCs; `service_role` is server-only.
- Direct table writes: `orders` and `order_items` have SELECT-only grants for `authenticated`; `restaurant_memberships`, `user_roles`, `audit_events` and similar privileged tables have no client write grants or policies.
- RLS and tenant isolation: existing negative tests cover cross-tenant reads/writes, membership escalation, direct writes, order status transitions, idempotency, concurrency, price tampering and currency locking. The local Supabase HTTP suite proves the same through real GoTrue JWTs and PostgREST.

### Production Security Advisor warnings

The two warnings are for `create_restaurant` and `set_restaurant_member`.

- Functional verdict: the grants are correct. Both functions must run as `SECURITY DEFINER` because `authenticated` has no direct INSERT privilege on `public.restaurants` or `public.restaurant_memberships`, and both are meant to be called by signed-in users.
- Security verdict: `search_path` is fixed and `PUBLIC`/`anon` execution is revoked. `create_restaurant` derives the owner from `auth.uid()` and creates an unpublished restaurant. `set_restaurant_member` locks the tenant row, requires the caller to be an owner of that tenant, and cannot assign or change an owner membership.
- Residual risk: any authenticated user can create a restaurant (spam/abuse) and warnings about authenticated execution of a definer function are expected. Add rate limiting and moderation before public onboarding.
- Safe experimental fix: `db/migrations/202612180004_harden_function_acl.sql` re-asserts `search_path = ''` and the exact least-privilege ACLs for the six definer RPC/helpers. It changes no behavior or data and is not applied to production. `db/tests/secure-checkout-ci-function-acl.sql` checks search_path, function ACLs and direct-write denial. `db/rollback/202612180004_harden_function_acl.sql` is an intentional no-op because the migration only re-asserts existing protections.

## 12. Production schema review (Phase 5) — blocked, no connection made

- No Supabase credential, CLI login, MCP tool or schema dump exists in this environment. Production was not contacted.
- Known production migration history: `20261217130527_dawqly_phase2_initial_schema` and `20261217130942_dawqly_currency_fk_index`. These names do not match `db/migrations/202612160001_phase2_foundation.sql` or a currency-index migration, so history reconciliation is required before any apply.
- Production is missing the review-only order migrations `202612170002`, `202612170003` and `202612180004` (not applied by design).
- Risks if applied blindly: migration history mismatch, function ACL/search_path drift, missing indexes or constraints from the foundation, and untested checkout migration against real data.
- Safe apply plan: obtain a read-only schema-only dump or read-only role; diff tables, columns, constraints, indexes, RLS policies, functions, grants and migration history; approve a baseline migration; apply on a disposable PostgreSQL 17 database and a Supabase staging branch; run all SQL and HTTP suites; then apply to production only with an explicit owner approval and adb backup/restore plan.
- Rollback plan: keep the three reverse migrations in `db/rollback/`; verify them on a disposable database before production. A production rollback must use the Supabase backup or a reviewed reverse migration after confirming data compatibility.

## 13. Master Blueprint alignment (Phase 7)

The `DAWQLY Project Master Blueprint AR.pdf` file is not present in this workspace or in the attachments available to this session. The table below uses `docs/MASTER_BLUEPRINT_EXECUTION_REGISTER.md` from branch `docs/master-blueprint-current-state-2026-12-17` and code/CI evidence. Upload the PDF for an exact line-by-line check.

| Feature                   | Status                           | Evidence and gap                                                                                                                                                                      |
| ------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer browsing         | Prototype only                   | Bilingual home, restaurant list/detail and menu use local sample data. Public REST client exists in PR #2 but is not wired.                                                           |
| Restaurants and branches  | Partially implemented            | Schema, RLS and tenant FKs exist in review migrations; frontend is demo data. Production schema is not compared (F16).                                                                |
| Menu and customization    | Partially implemented            | Catalog schema, modifier groups/options and local cart customizer exist; live catalog and server-backed menu UI are not wired.                                                        |
| Customer accounts         | Not started (UI)                 | Profiles and auth FKs exist; no sign-in/sign-up UI and sign-in button is disabled.                                                                                                    |
| Restaurant staff accounts | Partially implemented (backend)  | Membership roles, helpers, provisioning and member management RPCs with tests; no restaurant dashboard UI.                                                                            |
| Platform administration   | Partially implemented (backend)  | `app_role admin`, `user_roles`, `is_platform_admin`; no admin dashboard or audited operator flow.                                                                                     |
| Orders                    | Partially implemented (backend)  | Review-only order schema, `submit_order`, status transitions, idempotency and concurrency tests pass; checkout adapter is feature-gated and not wired; production not migrated.       |
| Currencies                | Partially implemented            | 14 ISO currencies, minor-unit triggers and currency lock; frontend demo is ILS-only; mixed-currency cart rule F21 is open.                                                            |
| Delivery                  | Partially implemented (backend)  | Branch, delivery zone, fee and minimum-order schema exists; no drivers, tracking or delivery UI.                                                                                      |
| Order status tracking     | Partially implemented (backend)  | Role-gated transition RPC and lifecycle tests exist; no customer or restaurant tracking UI.                                                                                           |
| Notifications             | Not started                      | No notification schema, queue or provider integration.                                                                                                                                |
| AI Call Center            | Not started                      | Architecture boundary only; no code, provider or credentials.                                                                                                                         |
| WhatsApp                  | Not started                      | Architecture boundary only; no code, provider or credentials.                                                                                                                         |
| Security                  | Partially implemented            | RLS, fixed search_path, narrow grants and negative tests pass locally and in disposable PostgreSQL/Supabase local HTTP CI. Hosted staging and production schema diff are outstanding. |
| Performance               | Partially implemented            | Bounded pagination client and useful indexes exist; no load test or p95 measurement.                                                                                                  |
| Scalability               | Not started                      | Free-first plan docs only; no load, quota or failover testing.                                                                                                                        |
| PWA                       | Not started                      | No manifest, service worker or offline cache in `public/`.                                                                                                                            |
| Android / iOS             | Not started                      | Capacitor is only a documented future step.                                                                                                                                           |
| Admin dashboard           | Not started                      | No admin UI or operator workflow.                                                                                                                                                     |
| Payments                  | Not started (disabled by policy) | No payment provider, checkout page or live checkout.                                                                                                                                  |
| Live checkout             | Disabled                         | Adapter is gated and not imported by any route; cart remains browser-local demo.                                                                                                      |

## 14. Merge order after this cleanup

1. PR #13 → `feature/freebuff-full-audit` after the new migration/ACL workflow run is green.
2. PR #12 → `main` after owner review and explicit approval.
3. PR #2 → `main` after PR #12.
4. PR #11 → `main` last, after PR #13 so the shared config/seed/workflow files exist once.

No PR was merged and production was not touched.

## 15. Multi-currency cart fix (F21) — commit `da52af5` (PR #13)

Problem found in the old code:

- `summarizeCart` added all item prices into one number without looking at currency.
- `src/routes/cart.tsx` formatted that number with `restaurants[0]?.currency`, so a cart with a restaurant in USD next to the first catalog restaurant in ILS showed a wrong symbol and a misleading sum.
- `CurrencyCode` only allowed `ILS`, while the foundation migration seeds 14 ISO currencies.

Fix:

- `CurrencyCode` now matches the 14 seeded currencies: ILS, USD, EUR, GBP, JOD, AED, SAR, EGP, QAR, KWD, BHD, OMR, JPY, CLF.
- `summarizeCart` returns `totals: { currency, subtotal }[]` and `hasMixedCurrencies`. It groups by restaurant currency, rounds each subtotal to 2 decimals, sorts by currency, and ignores unknown lines. Different currencies are never added.
- The cart page shows one subtotal row per currency with its ISO code. When more than one currency exists, it shows a note in Arabic and English that currencies are not combined.
- Four new tests in `src/test/cart.test.ts`: mixed ILS/USD cart keeps two subtotals and never prints the combined sum; two restaurants with the same currency merge into one subtotal; unknown lines are ignored and fractional sums round; existing single-currency tests updated to `totals`.

Result: 15 cart tests pass. The ILS-only demo catalog still shows one ILS subtotal. The checkout adapter and RPC accept one restaurant per order, which matches this rule.

## 16. Security headers and CSP (F20) — PR #14, commit `582c36c`

New PR: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/pull/14
Branch `fix/security-headers-csp`, based on `feature/freebuff-full-audit` (PR #12) so the diff is independent of PR #13.

Added:

- `src/lib/security-headers.ts` builds CSP and baseline headers and returns a new `Response` with headers set.
- `src/server.ts` applies the headers to every SSR response, including 404 and the 200/500 error paths.
- `public/_headers` gives the same headers to static assets on Cloudflare hosting.
- `src/test/security-headers.test.ts` has 5 tests for the production policy, baseline headers, dev policy, response preservation and error responses.

Production CSP:
`default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: https://images.unsplash.com; font-src 'self' https://fonts.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' 'unsafe-inline'; connect-src 'self'`

Other headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()` (payment stays disabled), and HSTS `max-age=63072000; includeSubDomains` in production only.

Dev mode relaxes only `script-src` (adds `'unsafe-eval'`) and `connect-src` (adds `ws: wss:`) for Vite HMR, and omits HSTS.

Limits and notes:

- `script-src` keeps `'unsafe-inline'` because TanStack Start emits inline hydration scripts without a nonce. Production CSP still blocks eval.
- Local dev server responses were checked with curl: headers are present on `/` (200) and `/nope` (404).
- The production worker output is a Cloudflare target. Local `vite preview` and direct `node .output/server/index.mjs` do not serve it in this sandbox, so the production header path was checked by unit tests and build output inspection, not by a live production-like server. Verify the headers after the first hosting preview/deploy.

## 17. SECURITY DEFINER / RPC / RLS privilege tests — commit `8ac8652` (PR #13)

Reviewed functions: `create_restaurant`, `set_restaurant_member`, `submit_order`, `transition_order_status`, and private helpers `has_restaurant_role`, `is_platform_admin`. All set `search_path = ''`, revoke `PUBLIC`/`anon`, and grant only the intended roles.

New test file `db/tests/secure-checkout-ci-definer-rpc.sql`, wired into `.github/workflows/secure-checkout-staging.yml`. It runs in one rolled-back transaction and proves:

- `create_restaurant` has no user-id argument; the owner is always `auth.uid()`; missing auth subject is rejected.
- A created restaurant is unpublished and has exactly one owner membership; direct INSERT into `restaurants` or `restaurant_memberships` is denied for `authenticated`.
- Outsider cannot call `set_restaurant_member` to make itself owner; editor cannot promote itself or add members; owner A cannot assign the owner role, cannot demote/remove an existing owner, and cannot manage tenant B memberships.
- Owner A can add, update and remove non-owner members in tenant A only.
- RLS hides tenant B memberships and unpublished restaurants from outsiders, new owners and anon; anon cannot read `restaurant_memberships`.

Local SQL run: all five SQL test files (smoke, function ACL, integration, negative, new definer RPC) passed on the disposable local PostgreSQL 19.0 database. The concurrency check and rollback chain run in CI on PostgreSQL 17. Local PostgreSQL 17 was not available because the sandbox has no Docker; this difference is recorded, not hidden.

## 18. Production schema-only comparison (item 1) — still blocked

Tried again before this report:

- No Supabase credential, read-only URL, CLI session, integration or schema dump exists in this environment. Environment variables have no Supabase values. The only connected app is GitHub.
- Production was not contacted, no migration was applied, and no Production data was read or changed.

To execute item 1, provide one of:

1. A read-only connection string or temporary read-only role for Production, handled by the owner (then run read-only catalog queries or `pg_dump --schema-only --no-owner --no-privileges`).
2. A `schema-only` dump file from Production. Then compare tables, columns, constraints, indexes, RLS policies, functions, grants and migration history with `db/migrations/` and record the diff.

Known mismatch: Production migration names `20261217130527_dawqly_phase2_initial_schema` and `20261217130942_dawqly_currency_fk_index` do not match `db/migrations/202612160001_phase2_foundation.sql`; history reconciliation is required before any Production apply.

## 19. Re-review of PR #13, #12, #2 and #11

GitHub state (2026-12-18):

- PR #13 head `8ac8652`, base `feature/freebuff-full-audit`: open, mergeable clean. CI, SQL staging and Supabase HTTP integration are green.
- PR #12 head `68d36d2`, base `main`: open, mergeable clean. CI and SQL staging are green.
- PR #2 head `6802b77`, base `main`: open, mergeable clean. CI green. It adds docs plus `src/lib/supabase-public.ts`; 27 tests pass; typecheck, lint and Prettier pass; no `service_role` use.
- PR #11 head `cc577eb`, base `main`: open, mergeable clean. CI and SQL staging green. Duplicate workflows are gone from the remote branch (only `ci.yml` and `secure-checkout-staging.yml` remain). Typecheck, lint and 27 tests pass. `npx prettier --check .` fails only on `roadmap.md`, which the branch leaves exactly as on `main`; PR #12/PR #13 already format that file. PR #11's CI has no format-check step. No conflict with PR #13/PR #12 on `roadmap.md`.
- PR #14 head `582c36c`, base `feature/freebuff-full-audit`: open, mergeable clean. CI green.

Workflow duplicate check by branch:

- `main`: `ci.yml`, `secure-checkout-staging.yml`.
- PR #12: same two.
- PR #13: adds `supabase-local-http.yml` only.
- PR #14: same two.
- PR #2: `ci.yml` only.
- PR #11: `ci.yml`, `secure-checkout-staging.yml` only.

Conflict simulation with merged refs: all pairwise `git merge-tree` checks are clean, and a temporary merge of PR #12 branch + PR #13 + PR #14 + PR #2 + PR #11 completed with no conflicts. No PR was merged.

## 20. Test runs for this round

Local (Bun 1.4.5), PR #13 head `8ac8652`:

- `bun run typecheck` — PASS
- `bun run lint` — PASS
- `bun run format:check` — PASS
- `bun run test` — PASS, 34 tests in 4 files
- `bun run build` — PASS
- SQL test files on disposable local PostgreSQL 19.0: smoke, function ACL, integration, negative, new definer RPC — PASS
- Real local GoTrue + PostgREST HTTP integration — PASS, 64 assertions
- Playwright Chromium 161 browser flow against dev server — PASS, 52 checks, 0 failed; no live checkout or Supabase requests

Local (Bun 1.4.5), PR #14 head `582c36c`:

- typecheck, lint, format:check — PASS
- tests — PASS, 34 tests in 5 files
- build — PASS (`.output/public/_headers` includes the new policy)
- dev server header check: 200 and 404 responses include CSP and hardening headers

Local review checks:

- PR #2 head `6802b77`: typecheck, lint, `npx prettier --check .` and 27 tests — PASS.
- PR #11 head `cc577eb`: typecheck, lint and 27 tests — PASS; `npx prettier --check .` fails on unchanged `roadmap.md` only.

GitHub Actions on code commits:

- PR #13 `8ac8652`: CI https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50354499395 · SQL staging https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50354499485 · Supabase local HTTP https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50354499559
- PR #14 `582c36c`: CI https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50354610996
- PR #2 `6802b77`: CI https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50346979711
- PR #11 `cc577eb`: CI https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50347720849 · SQL staging https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50347720982
- PR #12 `68d36d2`: CI https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50300482691 · SQL staging https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50300482710

Not run or blocked:

- Production schema-only comparison: blocked by missing read-only credential (section 18).
- Live production-like CSP response: production worker preview is not runnable locally; checked by unit tests and dev response headers.
- PostgreSQL 17 local SQL: no Docker in sandbox; CI ran PostgreSQL 17. Local SQL ran on PostgreSQL 19.0.
- No PR merge, no Production change, no deployment, no live checkout, no paid service.

## 21. Updated merge order and approval list

Recommended order (all need explicit owner approval; nothing merged here):

1. PR #13 → `feature/freebuff-full-audit`.
2. PR #14 → `feature/freebuff-full-audit`.
3. PR #12 → `main` (now includes #13 and #14).
4. PR #2 → `main`.
5. PR #11 → `main` last.

Owner approvals needed before action:

- Approve the merge order above and each merge.
- Provide read-only Production access or a schema-only dump to close F16 and reconcile migration history.
- Approve a Production migration and rollback window separately; never apply migrations from this round.
- Confirm the hosting target for CSP/headers and check headers after the first preview deployment.
- Approve enabling any checkout or payment work; both remain disabled.


## 22. Production migration-ledger alignment update — 2026-12-19

A read-only Production catalog/history inspection confirmed the existing applied entries are:

- `20261217130527 / dawqly_phase2_initial_schema`
- `20261217130942 / dawqly_currency_fk_index`

The repository migration names are now aligned on the dedicated branch `fix/production-migration-ledger-alignment` (based on PR #27's verified head). The files preserve the currently tested SQL contents and use this exact order:

1. `20261217130527_dawqly_phase2_initial_schema.sql` — existing Production foundation.
2. `20261217130942_dawqly_currency_fk_index.sql` — existing Production currency index.
3. `20261217131000_secure_order_storage.sql` — new order storage.
4. `20261217131100_harden_checkout_and_currency.sql` — checkout/currency hardening.
5. `20261217131200_harden_function_acl.sql` — function search_path/ACL hardening.
6. `20261217131300_least_privilege_public_acl.sql` — F22 least-privilege ACLs.

Rollback filenames are aligned to the same versions. Disposable PostgreSQL and local Supabase workflows now reference only the new names. The F16 snapshot runs after the two already-applied baseline migrations and before the new order schema is added.

Added `db/tests/migration-ledger-alignment.sql`: after a clean local `supabase db reset`, it requires those six exact `version/name` pairs, exactly six entries, and rejects any coexistence of the legacy version IDs. The local Supabase workflow runs this check before Auth/PostgREST tests.

**Safety boundary:** this changes repository filenames, workflow references, tests and documentation only. No Production migration, `supabase migration repair`, `db push`, schema/data/ACL mutation or deployment was performed. Before any real Production migration command, the current live migration ledger must be queried read-only again, the expected six-entry plan reviewed, backup/export evidence verified, hosted staging run, and a separate owner-approved change window recorded.
