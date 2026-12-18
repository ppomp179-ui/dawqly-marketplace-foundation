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
It uses `supabase/setup-cli@v1`, starts the disposable local Docker stack with `supabase start`, applies all three repository migrations (including `202612170003`), and runs `db/tests/supabase-local-http-integration.mjs`.
`supabase/config.toml` is local-only and contains no production URL, key or secret.
The workflow copies `db/migrations/*.sql` into `supabase/migrations/` only inside the CI job; it does not commit files under `supabase/migrations/`.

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

## 5. Remaining open items

- **F16 Production schema:** Blocked. See section 2.
- **F20 Security headers/CSP:** Open. No hosting/deployment configuration was changed in this follow-up; this needs an approved hosting target and headers policy.
- **F21 Multi-currency cart:** Open. The demo catalog is ILS-only. A mixed-currency cart rule (for example, split carts per restaurant currency) is a product decision; the checkout adapter and RPC accept one restaurant per order.

## 6. Production safety

- Production database: not connected, not changed.
- Production data: not changed.
- Deployment: not performed; no deployment settings changed.
- Live checkout: disabled by default and not wired into the UI.
- Paid services: none used. Local tests ran on free local binaries; CI uses free GitHub-hosted runners.
- Secrets: none added, logged or committed.
