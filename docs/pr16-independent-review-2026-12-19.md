# Independent review of PR #16 and integration plan — 2026-12-19

Scope: independent review of PR #16 (`integration/audit-prs-12-13-14`, head `d63382b1d06dbb8fa463fa42dfa2b542af0d3feb`, tree `ce36bd54813123f507cd691e07ba3945ccee49e2`, base `main` `5f53ee38d524b660a88aa04268c222174ddcc7d6`), plus PRs #15, #17, #18, #19, #20 and the final F1–F21 register.

Safety: no PR was merged, `main` was not changed, no production database or service was contacted, no deployment, no live checkout, no paid service and no secret was used or added. All checks ran on disposable local PostgreSQL 19 or free GitHub Actions runners.

## 1. PR #16 review

### 1.1 Scope and CI evidence tied to the head SHA

GitHub reports **42 changed files** in PR #16 (`git diff --stat 5f53ee3 d63382b`: 42 files, 3722 insertions, 122 deletions). The earlier report said 46; **42 is correct**. The local reviewed worktree has zero diff against `d63382b`, so the reviewed content equals the CI-tested tree.

All three checks completed with `SUCCESS` on head `d63382b1d06dbb8fa463fa42dfa2b542af0d3feb`:

- CI / validate: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50488763372/job/155786555062
- Secure checkout SQL staging: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50488763538/job/155786555417
- Supabase local HTTP: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50488763515/job/155786555318

### 1.2 SQL migrations, RLS, SECURITY DEFINER, ACL, search_path

Reviewed: migrations `202612160001_phase2_foundation.sql`, `202612170002_secure_order_storage.sql`, `202612170003_harden_checkout_and_currency.sql`, `202612180004_harden_function_acl.sql`.

- All six SECURITY DEFINER functions (`create_restaurant`, `set_restaurant_member`, `submit_order`, `transition_order_status`, `dawqly_private.has_restaurant_role`, `dawqly_private.is_platform_admin`) set `search_path = ''` and use schema-qualified names.
- `PUBLIC` and `anon` are revoked on every RPC. `authenticated` has EXECUTE only on the four intended RPCs. The two private helpers are executable by `authenticated` and `service_role` only. `create_restaurant` derives the owner from `auth.uid()` and accepts no user id. `set_restaurant_member` locks the tenant row, requires owner role and cannot assign or change an owner.
- Tenant isolation uses composite tenant foreign keys, RLS on every public table and membership helpers that derive the caller from `auth.uid()`. Direct client INSERT/UPDATE/DELETE on `orders`, `order_items`, `restaurant_memberships` and `user_roles` is denied.
- No secret is present. The only `service_role` mentions are role grants and checks. The HTTP seed uses synthetic per-run passwords built from `RUN_ID`.

### 1.3 Rollback review (executed on disposable PostgreSQL 19.0)

Applied `0001 → 0002 → 0003 → 0004`, smoke and function-ACL tests, then reverse chain `0004 → 0003 → 0002 → 0001` on a fresh local database. Result: **PASS**.

After the complete reverse chain, the catalog had: no tables, no enum types, no functions in `public` or `dawqly_private`, no RLS policies, no table grants, no sequences/views/default ACLs left in `public`, and no `dawqly_private` schema. Only `public` and the disposable `auth` shim remained.

Notes:

- `db/rollback/202612180004_harden_function_acl.sql` is an intentional no-op because 0004 only re-asserts protections already created by 0001 and 0002.
- Rollback 0003 restores the 0002 function bodies (weaker NULL handling and weaker currency guard). That is the correct previous state; the weaker behaviour exists only after a deliberate partial rollback.
- Rollbacks must run in strict reverse order. Applying `0002` without first applying `0003` drops `orders` while the 0003 `protect_restaurant` body still references it. CI already uses the reverse order.
- PR #16 CI applies the rollback files but does not assert the empty catalog afterwards. The empty-state proof is this local PostgreSQL 19 run; a CI catalog assertion is optional follow-up.

### 1.4 Checkout RPC, idempotency, price validation, lifecycle, concurrency

- `submit_order` accepts only ids, quantities, customer fields and a request key. All prices, labels, delivery fee and totals are calculated from locked catalog rows (`FOR SHARE`). A client `p_total` argument fails the RPC signature; client price fields inside item JSON are ignored (proved by the 64-assertion HTTP suite).
- Idempotency: `request_key` is required; `pg_advisory_xact_lock` serializes the same customer and key; `UNIQUE (customer_id, request_key)`, `ON CONFLICT DO NOTHING` and a request fingerprint prevent duplicates and reject the same key with a different payload.
- Concurrency: SQL CI starts two parallel `psql` clients and asserts one order id and one row; HTTP CI runs four parallel RPC calls. Both passed on the PR #16 SHA.
- Lifecycle: `transition_order_status` allows pending → accepted/cancelled, accepted → preparing/cancelled, preparing → ready/cancelled, ready → completed; owner/manager only. Negative tests reject customer, editor, admin without membership and second-tenant owner.
- No defect found in PR #16 SQL that needed a code change.

### 1.5 CSP and security headers

- `src/lib/security-headers.ts` sets CSP and baseline headers on every SSR response path (200, 404, 500). `public/_headers` carries the same values for static hosting. Policy origins match exactly the external origins used by the app (`fonts.googleapis.com`, `fonts.gstatic.com`, `images.unsplash.com`); no other external origin exists in `src`.
- Production `script-src` includes `'unsafe-inline'` and has **no nonce**, because TanStack Start emits inline hydration scripts. `'unsafe-eval'` is not allowed in production. Dev mode adds `'unsafe-eval'` and `ws:`/`wss:` only for Vite HMR and omits HSTS.
- `connect-src 'self'` is correct now because no browser code calls Supabase yet. Before wiring the public catalog client or checkout adapter, add **only** `https://<project-ref>.supabase.co` to `connect-src` in both places and test. Do not add wildcards.
- `frame-ancestors 'none'` and `X-Frame-Options: DENY` forbid all iframe embedding, including a Lovable preview iframe. This is a product decision; do not relax it without an explicit owner choice.
- HSTS is production-only: `max-age=63072000; includeSubDomains` (no `preload`).
- Cloudflare worker/static hosting response headers are not proven here; verify on the first approved preview deployment.

### 1.6 Security checklist status

- CSP / unsafe-inline / no nonce: present and documented; residual XSS hardening gap.
- connect-src and future Supabase client: `'self'` only now; add the exact Supabase origin later.
- frame-ancestors / X-Frame-Options: both deny framing; blocks iframe and Lovable preview injection by design.
- HSTS and baseline headers: set in production, absent in dev; hosted behavior not yet verified.
- Service role or secret leakage: none found; browser modules reject `service_role` JWTs and `sb_secret_` keys; no workflow prints keys.
- Rate limiting / abuse protection: **not implemented in the repository**; needs a hosting or Supabase-side control before public onboarding. `create_restaurant` is callable by any signed-in user.
- Restaurant and order isolation: RLS, tenant FKs and definer helpers; SQL negative/definer tests and 64-assertion real-JWT HTTP suite pass.
- Price manipulation: server-side recalculation; tampered client prices and extra total argument rejected.
- Duplicate requests / idempotency: unique request key, advisory lock, fingerprint and conflict fallback; parallel HTTP and SQL tests pass.
- Order status permissions: owner/manager only through role-gated RPC and state machine; negative tests pass.
- Unauthorized RPC execution: `PUBLIC`/`anon` revoked, fixed `search_path`, only intended roles granted; function-ACL test passes.

### 1.7 Corrections to the earlier PR #16 report

- PR #16 changed files: **42**, not 46.
- **F21 is FIXED**, not open: PR #16 includes commit `da52af5`, which changes `summarizeCart` to per-currency `totals` and `hasMixedCurrencies`, updates `CurrencyCode` to the 14 seeded currencies and updates the cart page to show one subtotal per currency with an explanatory note. `src/test/cart.test.ts` proves mixed ILS/USD carts keep separate subtotals, same-currency restaurants merge and unknown lines are ignored. The older table in `docs/audit-report-2026-12-18.md` still marks F21 and F20 as Open; section 4 here supersedes it.

## 2. PR #15, #17, #18, #19, #20 review

### 2.1 PR #15 — tablet navigation (`fix/tablet-navigation-breakpoint`, head `8e56419`)

Branch is built on older base `c96b0c0`, but its own change is only `src/components/layout/site-header.tsx` (3 breakpoint classes `md` → `lg`) and new `src/test/site-header.test.tsx`. GitHub reports `MERGEABLE`/`CLEAN`; `git merge-tree` against PR #16 produces a clean tree (`369d298`). A temporary merge commit of PR #15 on PR #16 passed: **40 tests** (6 files), typecheck, lint, `format:check` and build. `routeTree.gen.ts` is unchanged by PR #15 and keeps the PR #16 version. Verdict: **compatible, no update needed**; merge after PR #16.

### 2.2 PR #17 — Prettier on main (`fix/main-prettier-format`, head `6608c0d`)

File-by-file against PR #16: `AGENTS.md`, `db/tests/free-local-staging.md`, `db/tests/secure-order-staging-test-plan.md`, `db/tests/secure_checkout_rls_test_plan.md`, `docs/local-verification-2026-12-18.md`, `docs/local-verification-gates-2026-12-18.md` and `src/routes/README.md` are identical. PR #16 is a superset for `.github/workflows/ci.yml` (adds `permissions: contents: read` and `bun audit`), `.github/workflows/secure-checkout-staging.yml` (adds 0003/0004, new SQL tests, rollback step), `package.json` (adds `ws`, `minimatch`, `semver` overrides) and `roadmap.md` (adds audit follow-up entries). All PR #17 changes are already in PR #16, and PR #16 `format:check` passed in CI. Verdict: **superseded by PR #16**.

### 2.3 PR #18 — clean rebuild of PR #11 (`fix/pr11-clean-rebuild`, head `074a69e`)

Adds only `src/lib/checkout-rpc.ts`, `src/lib/checkout-rpc.test.ts` (8 tests) and two docs on top of main. Adapter validates UUIDs, quantities (1–50), 1–50 lines, ≤40 unique options and customer fields; refuses `service_role` JWTs and `sb_secret_` keys; stays disabled unless `VITE_DAWQLY_LIVE_CHECKOUT === "true"` plus URL and publishable key; sends only ids/quantities with the user JWT; confirms only a valid order UUID; maps auth/network/RPC errors. `grep` confirms the module is imported only by its test; it is **not wired to the UI** and does not activate checkout. No defect found. CI green on head: runs 50488643272 (validate) and 50488643244 (disposable-postgres).

### 2.4 PR #19 — clean rebuild of PR #2 (`fix/pr2-clean-rebuild`, head `0d7ae29`)

Adds `.env.example` (placeholders only), four docs, `src/lib/supabase-public.ts` and 16 tests. Client is read-only: only GET on `/rest/v1/restaurants` with exact columns, `is_published=eq.true`, page size 1–50, response filtering, URL protocol check and AbortSignal support. It rejects `service_role` JWTs and `sb_secret_` keys and uses only `VITE_SUPABASE_PUBLISHABLE_KEY`; no writes, admin actions, auth calls or secrets. Not imported by any route; not wired to the UI. No defect found. CI green on head: run 50488644671.

### 2.5 PR #20 — read-only production schema comparison (`docs/production-schema-comparison`, head now `6ce2131`)

Review found these gaps in the original head `375cad9`; fixed in commit `6ce2131` on the same branch:

1. Function query covered only `public`, so it missed `dawqly_private.has_restaurant_role` and `is_platform_admin`.
2. No dedicated effective function EXECUTE ACL query, no schema grant query, and table grants used `information_schema`, which can hide objects from a restricted read-only role.
3. Migration-history query selected `name`, absent in some Supabase CLI versions.
4. Table columns and triggers used privilege-filtered `information_schema` views instead of system catalogs.
5. The doc listed an outdated `submit_order` signature and did not state exact required inputs.

The updated script has **13 read-only query groups, all SELECT statements on catalogs** (no DDL, DML, ANALYZE, VACUUM or state-changing function calls). It ran end-to-end on a disposable PostgreSQL 19 database with the repository schema: 16 result sets returned expected rows (effective function ACL shows `authenticated` only for RPCs and no `anon`), and object counts were unchanged afterwards. It has **not** been executed against production. F16 stays **BLOCKED**. New head CI: SUCCESS (run 50499201297).

## 3. PR status overview (#2–#20)

- #2 open, conflicting, CI SUCCESS on `7b21262`: superseded by #19; close only with owner approval.
- #3 open, clean, CI SUCCESS on `d43abbd`: docs only, separate review, not in integration.
- #4 open, clean, CI SUCCESS on `c30342e`: search feature, separate review.
- #5 closed (not merged), head `6b7001b`: superseded by #6/#10.
- #6 merged, head `52ef7e6`: already in main.
- #7 open, clean, CI SUCCESS on `f1c32b1`: docs only, separate review.
- #8 closed (not merged), head `4cecbe6`: superseded by #10.
- #9 merged, head `6ba3da5`: already in main.
- #10 merged, head `abd71e3`: already in main.
- #11 open, conflicting, CI SUCCESS on `c033713`: superseded by #18; close only with owner approval.
- #12 open against main, conflicting, CI SUCCESS on `68d36d2`: superseded by #16.
- #13 open against #12 branch, clean, CI SUCCESS on `8d4088c`: included in #16; close after #16 merge.
- #14 open against #12 branch, clean, CI SUCCESS on `582c36c`: included in #16; close after #16 merge.
- #15 open, clean, CI SUCCESS on `8e56419`: merge after #16; test merge on #16 green.
- #16 open, clean, CI SUCCESS ×3 on `d63382b`: reviewed integration candidate; do not merge without approval.
- #17 open, clean, CI SUCCESS on `6608c0d`: superseded by #16.
- #18 open, clean, CI SUCCESS ×2 on `074a69e`: adapter valid, not wired, no defect.
- #19 open, clean, CI SUCCESS on `0d7ae29`: read-only client, not wired, no defect.
- #20 open, clean, CI SUCCESS on `6ce2131` (was `375cad9`): audit queries fixed; not run on production.

## 4. Final Findings register (F1–F21)

Status meaning: FIXED = fix present in PR #16 (or noted PR) and proven by the listed test; VERIFIED = proof exists without a new fix in #16; BLOCKED = needs owner input; OPEN = not done.

- **F1** (Medium) currency change allowed after orders existed — fixed in `0003_harden_checkout_and_currency.sql` (`protect_restaurant` checks `orders`); proof: negative SQL test, PR #16 SQL CI. Status: **FIXED**.
- **F2** (Medium) NULL customer fields skipped range check — explicit NULL checks in `submit_order` (`0003`); proof: negative test expects `22023`; SQL CI. **FIXED**.
- **F3** (Medium) missing reverse migrations — added 0002/0003/0004 rollbacks; proof: PR #16 SQL CI rollback step and local PostgreSQL 19 clean-state run. **FIXED + VERIFIED**.
- **F4** (Medium) cart quantity 99 vs RPC 50 — `MAX_CART_QUANTITY = 50` and stored-line filtering (`src/lib/cart.ts`); proof: `src/test/cart.test.ts`. **FIXED**.
- **F5** (Medium) price rounding to 0 decimals — `formatPrice` keeps up to 2 fraction digits (`src/lib/i18n.ts`); proof: `src/test/dawqly-data.test.ts`. **FIXED**.
- **F6** (Medium) bad category/search caused not-found — `.catch(undefined)` in `src/routes/restaurants.index.tsx`; proof: `src/test/app-routing.test.tsx`. **FIXED**.
- **F7** (Medium) blocked localStorage could crash app — safe storage helpers in `src/contexts/locale-context.tsx`; proof: `src/test/locale-context.test.tsx`. **FIXED**.
- **F8** (Low) stale customizer copy — copy and success message updated (`src/lib/i18n.ts`); proof: `dawqly-data.test.ts`. **FIXED**.
- **F9** (Low) silent customizer storage failure — validates lines, fresh start, error alert (`src/routes/restaurants.$slug.tsx`); proof: cart validation tests + review. **FIXED**.
- **F10** (Low) cart buttons lacked item names — added Arabic/English `aria-label` (`src/routes/cart.tsx`); proof: review + browser flow. **FIXED**.
- **F11** (Medium) Prettier failed on 8 files, no format gate — formatted files and added `format:check` in CI (PR #17 and PR #16); proof: PR #16 CI and PR #17 CI. **FIXED** (PR #17 superseded by PR #16).
- **F12** (High) 4 dependency advisories — overrides for `ws`, `semver`, `minimatch` in `package.json`/`bun.lock`; proof: `bun audit` clean in PR #16 CI. **FIXED**.
- **F13** (Low) CI gates missing — added audit/format steps, rollback path filter, `permissions: contents: read`; proof: PR #16 CI + SQL CI. **FIXED**.
- **F14** (Low) stale docs — roadmap updated; README uses Bun and `/cart` is documented (already in main); proof: diff/file review. **FIXED**.
- **F15** (Info) PR #11 adapter unmerged — clean rebuild in PR #18 (`checkout-rpc.ts` + 8 tests), env unified to `VITE_SUPABASE_PUBLISHABLE_KEY`, not wired to UI; proof: PR #18 CI. **VERIFIED** (not merged, not wired).
- **F16** (High) production schema differs — read-only queries/plan in PR #20; script tested on disposable PostgreSQL 19 only; production not contacted. **BLOCKED**.
- **F17** (High) no real Supabase Auth/PostgREST test — real local Auth + PostgREST + PostgreSQL CI stack (64 assertions) in PR #16; proof: `local-supabase-http` SUCCESS on `d63382b`. **VERIFIED (local free CI)**; hosted staging still not tested.
- **F18** (Medium) parallel idempotency retry — parallel `psql` step and 4-way parallel HTTP retry; proof: PR #16 SQL CI and HTTP CI. **VERIFIED**.
- **F19** (Low) pages/dialogs not browser-reviewed — Playwright Chromium review 34/34 (RTL/LTR, desktop/mobile, cart, 404) on integration tree; proof: local Playwright run, not a committed CI job. **VERIFIED (local; not automated in CI)**.
- **F20** (Low) no CSP/security headers — CSP + baseline headers + HSTS in `security-headers.ts`, `server.ts`, `public/_headers` with 5 tests; proof: PR #16 CI, local 200/404 header checks; hosted response not tested. **FIXED** (hosted headers not verified).
- **F21** (Low) cart added prices across currencies — per-currency subtotals and mixed-currency note in `cart.ts`/`cart.tsx`; proof: mixed-currency tests in `src/test/cart.test.ts`. **FIXED** (not OPEN).

## 5. Issues found and fixed during this review

1. PR #20 audit script gaps (missing `dawqly_private` functions, no effective function/schema grant queries, privilege-filtered `information_schema`, migration `name` assumption, stale RPC signature). Fixed in commit `6ce2131` on `docs/production-schema-comparison`; re-tested locally on disposable PostgreSQL 19 (16 result sets, no writes). Still not run on production.
2. Report corrections recorded here: PR #16 changed files are 42, not 46; F21 is FIXED, not OPEN; F20 is fixed in PR #16. The stale table in `docs/audit-report-2026-12-18.md` is superseded by section 4.
3. No product code or SQL defect was found in PR #16 itself that required a new commit. PR #16 head stayed `d63382b` so its green CI remains tied to the reviewed SHA.

## 6. Blocked items and exact owner inputs needed

- F16 production schema compare: run `psql "$READONLY_URL" -X -v ON_ERROR_STOP=1 -f db/audit/production-schema-readonly-queries.sql` (or `pg_dump --schema-only --no-owner --no-privileges`) in a read-only session and share the output outside the repo. Never share connection strings or keys in chat or repo.
- Hosted staging: confirm an existing free Supabase staging project ref separate from production and authorize its use, or defer.
- Rate limiting / abuse control: choose control point (Cloudflare or Supabase) and thresholds before public onboarding.
- Frame embedding / Lovable preview: decide whether embedding is needed; if yes, specify allowed origins and re-review CSP.
- CSP inline scripts: accept `'unsafe-inline'` for now or schedule nonce/hash work with framework changes.
- Hosted response headers: verify on the first approved preview deployment.
- Comments on old PRs and merging/closing PRs: require owner approval of text and order.

## 7. Recommended merge order and dependencies

1. **PR #16 → `main`** after owner approval: reviewed integration candidate with all three CI workflows green on `d63382b`, clean rollback proof and full local HTTP matrix. It supersedes #12, #13 and #14 (close them after merge with approval).
2. **PR #15 → `main`** after #16: clean merge verified; re-run CI on the result.
3. **PR #18 → `main`** after #16/#15: adapter only, not wired, tests pass; keep live checkout disabled until UI wiring and `connect-src` update are reviewed together.
4. **PR #19 → `main`** after #16: read-only client, not wired; add exact Supabase origin to `connect-src` before wiring.
5. **PR #20 → `main`** any time (docs + read-only SQL only); commit `6ce2131` CI is green.
6. **Close after merge with owner approval:** #2 and #11 (replaced by #19 and #18), #12/#13/#14 (superseded by #16), #17 (superseded by #16).
7. **Separate review, not in this integration:** #3, #4, #7.

Blocking release gates after this order: F16 read-only production comparison, hosted staging proof on the exact merged candidate, hosted Security Advisor run, hosted response-header verification, rate limiting/abuse decision, and owner approval for any production migration. Current status: **READY FOR MERGE REVIEW of PR #16**, **NOT READY FOR HOSTED STAGING or PRODUCTION**.
