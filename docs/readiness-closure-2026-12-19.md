# Readiness closure: rollback CI proof, read-only audit hardening, and pre-merge plans — 2026-12-19

This document is a technical record with evidence. It is **not** a formal approval from a human reviewer to merge. Merge and protection decisions remain with the repository owner.

Safety: no PR was merged, no Production schema/data/grants/migrations/settings were changed, no Production migration was run, no deployment, no live checkout/payment, no paid resource, and no secret was added. Supabase Production was inspected with read-only catalog queries inside explicit `BEGIN TRANSACTION READ ONLY` / `ROLLBACK`. `main`'s tracked tree currently matches its original tree SHA `545143b139f7baa834397bc181badef55cbe1205`; however, its commit history advanced by four commits while two files were accidentally added to the default branch and then removed in two follow-up commits. The final tree has no remaining file diff; no force-push or history rewrite was performed. All CI/staging tests ran on disposable PostgreSQL or local Supabase stacks and GitHub-hosted runners.

## 1. Work done in this stage

5. **Main branch history disclosure:** During creation of PR #27's two new SQL files, the GitHub file-creation operation targeted the default branch rather than the intended feature branch. The migration and rollback files were subsequently removed from `main` in two follow-up commits. Verified original and current `main` commit tree SHAs are identical (`545143b139f7baa834397bc181badef55cbe1205`); the `main` HEAD itself advanced by four commits (two file additions, two removals). No file content remains changed and no history rewrite was performed.

1. New PR #22 (`test/rollback-residue-check`, commit `cd32360`, based on PR #16 head `d63382b`): adds `db/tests/secure-checkout-ci-rollback-verify.sql` and a separate step in `.github/workflows/secure-checkout-staging.yml` that runs it after the full reverse migration chain. PR #16 content and SHA are unchanged.
2. PR #20 updated on `docs/production-schema-comparison` with commit `666fb1b`: the audit SQL now runs in `BEGIN TRANSACTION READ ONLY ... ROLLBACK`, has a guard that raises unless `transaction_read_only = on`, prints a mode-proof row, and the plan documents the local proof.
3. PR #21 description updated with an explicit status note: it is a technical review record, not human approval to merge.
4. GitHub `main` protection state verified through the API: `protected: false`, classic protection disabled, zero repository rulesets, zero active branch rules.

## 2. Tests actually run

Local disposable PostgreSQL 19.0 (port 55432, server started from `/tmp/pgbin`, stopped after tests):

- PR #22 residue check, full chain: applied auth shim + migrations 0001→0004; check run before rollback **failed** and listed the remaining objects; ran rollback 0004→0003→0002→0001; check **passed**; created a stray `public.stray_leftover` table; check **failed**; dropped it; check **passed**; `auth.users` shim remained present. Result: **PASS**.
- PR #20 read-only audit file: applied auth shim + 0001→0004 + synthetic `supabase_migrations.schema_migrations`; executed the whole file in one go. Result: **20 result sets**, the mode row printed `transaction_read_only = on`, all 13 query groups returned rows (effective function ACL and policies included), object count before/after was identical (153/153). A deliberate `CREATE TABLE` inside `BEGIN TRANSACTION READ ONLY` was rejected with **SQLSTATE 25006**. Running the file without its `BEGIN TRANSACTION READ ONLY` line made the guard raise `Read-only transaction required, transaction_read_only=off`. Result: **PASS**. Production was not contacted during this disposable-database test; a separate read-only Production catalog inspection was performed on 2026-12-19.

GitHub Actions on the new commits:

- PR #22 head `cd32360`: `validate` SUCCESS (run 50505646964), `disposable-postgres` SUCCESS (run 50505647045, includes the new residue step), `local-supabase-http` SUCCESS (run 50505647049).
- PR #20 head `666fb1b`: `validate` SUCCESS (run 50505648655). The SQL staging workflow does not trigger for `db/audit/**`; the audit file is owner-run only.
- Remote file contents for both branches were fetched and compared byte-for-byte with the tested local files: identical.

## 3. PR status and merge plan

<!-- prettier-ignore -->
| PR | Branch / head | State | CI evidence | Role in merge |
| ---------- | ----------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| #16 | `integration/audit-prs-12-13-14` / `4631d34` | open, clean; technical review recorded, human approval pending | CI + SQL staging + local Supabase all SUCCESS (runs 50526750399, 50526750348, 50526750416); added collision-safe cart line keys | Main integration candidate; 64/64 local Auth/PostgREST assertions |
| #22 | `test/rollback-residue-check` / `cd32360` | open, stacked on #16 branch | 3 checks SUCCESS on `cd32360` | Merge after #16; adds CI rollback-empty assertion |
| #25 | `fix/currency-minor-unit-precision` / `ba9d7da` | open, stacked on #16 branch | CI SUCCESS on `ba9d7da` (run 50516190579): audit, typecheck, lint, format, 41 tests, build | Merge after #16; fixes JPY/JOD/KWD/BHD/OMR/CLF precision |
| #26 | `fix/arabic-search-normalization-integration` / `dd0f4a8` | open, stacked on #16 branch | CI SUCCESS on final head (run 50516700855): audit, typecheck, lint, format, 39 tests, build | Merge after #16; normalizes Arabic tashkeel/hamza/alef search variants |
| #24 | `security/f22-least-privilege-acl` / `31fb78c` | open, stacked on #22 branch | CI + SQL staging + local Supabase HTTP SUCCESS (runs 50517183380, 50517183499, 50517183406); 79 HTTP assertions | Merge after #22; F22 ACL hardening plus restaurant/member JWT authorization tests |
| #27 | `fix/production-currency-index-after-f22` / `73ef249` | open, stacked on #24 branch | CI + PostgreSQL F16 + exact-head local Supabase all SUCCESS (runs 50526788450, 50526788484, 50526788461); 93/93 HTTP assertions including six anonymous catalog-table reads, checkout lock wait and immutable price snapshot | Merge after #24; reconciles currency index and gates complete foundation catalog parity |
| #28 | `test/mobile-navigation-accessibility` / `ee2bcb8` | open, stacked on #16 branch | CI SUCCESS on latest head (run 50525115376): 542-package audit, typecheck, lint, format, **43 tests/6 files**, build | Merge after #16; adds mobile focus/Escape tests, RTL/LTR and preference tests, plus tablet `md`→`lg` breakpoint fix; supersedes PR #15 |
| #15 | `fix/tablet-navigation-breakpoint` / `8e56419` | open, clean; superseded by #28 | CI SUCCESS on `8e56419` | Do not merge separately: tablet breakpoint fix is included and tested in PR #28; close only with owner approval |
| #18 | `fix/pr11-clean-rebuild` / `3b5ca29` | open, clean | CI + SQL staging SUCCESS on latest head (runs 50516771061, 50516771046); 29 tests | Merge after #16; adapter rejects privileged apikey and Authorization tokens; not wired, checkout disabled |
| #19 | `fix/pr2-clean-rebuild` / `4a00e81` | open, based on main | CI SUCCESS (run 50526556745): TypeScript, lint, 41 tests/4 files, build | Complete read-only adapter for restaurant, branch, category, menu, modifier groups/options; remote HTTPS-only; not wired because Production has zero catalog rows |
| #20 | `docs/production-schema-comparison` / `25a0fd3` | open, clean | SQL staging PASS (run 50519920012); CI running on latest head | Merge after #16; documents exact F16 snapshot proof and historical migration-ledger blocker |
| #21 | `docs/pr16-integration-review-2026-12-19` / `26af54e` | open, clean | CI SUCCESS on `26af54e` | Merge last; review record, not approval |
| #17 | `fix/main-prettier-format` / `6608c0d` | open | CI SUCCESS | Superseded by #16; close only with approval |
| #2, #11 | old branches / `7b21262`, `c033713` | open | CI SUCCESS | Superseded by #19 and #18; close only with approval |
| #12 | `feature/freebuff-full-audit` / `68d36d2` | open, conflicting | CI SUCCESS | Superseded by #16; close only with approval |
| #13, #14 | target #12 branch / `8d4088c`, `582c36c` | open | CI SUCCESS | Included in #16; close only with approval |
| #3, #4, #7 | docs / search / resilience | open, clean | CI SUCCESS | Independent; separate review, not in this integration |

### Proposed merge order (owner approval required for each step)

1. **#16 → `main`** after human review and final base CI checks.
2. **#25 and #26 → `main`** after #16. Retarget each from the integration branch to `main`, rerun CI on each new base, then merge currency precision and Arabic normalization.
3. **#28 → `main`** after #16. Retarget and rerun CI; this PR contains both the tablet breakpoint fix and mobile/accessibility regression tests. PR #15 is now a stale duplicate of the tablet CSS change; keep it open until the owner approves closing it as superseded.
4. **#22 → `main`** after #16. Retarget the rollback proof to `main` and rerun all three gates.
5. **#24 → `main`** after #22. Retarget and rerun CI/SQL/local Supabase gates; adds F22 ACL hardening and Auth/PostgREST restaurant/member authorization tests.
6. **#27 → `main`** after #24. Retarget and rerun all three gates; this includes Production foundation catalog parity, the currency index representation and the concurrent checkout/catalog price test.
7. **#18 → `main`** (adapter, not wired). Keep `VITE_DAWQLY_LIVE_CHECKOUT` unset and do not import the adapter in routes.
8. **#19 → `main`** (read-only client, not wired). Keep it unwired until a separate UI integration PR is reviewed; enforce HTTPS for remote project URLs.
9. **#20 → `main`** (read-only Production schema comparison findings).
10. **#21 → `main`** (review record and evidence).
11. With owner approval, close superseded PRs #15, #17, #2, #11, #12, #13, #14 and #4 (older Arabic-search implementation superseded by #26).
12. #3 and #7 remain independent.

Alternative order (not recommended): merge #22 into the #16 branch first. That changes PR #16's head and needs a full CI rerun on the new SHA.

## 4. Rate limiting and abuse protection — design only, not implemented

No rate limit exists in the repository. `public.create_restaurant(text,text,text,text)` is executable by any `authenticated` user and creates an unpublished restaurant plus an owner membership, with no count limit, no moderation queue and no per-user cap. The public catalog is readable by `anon` through RLS policies (`is_published` only). `submit_order` is idempotent per `(customer_id, request_key)` and serialized per customer+key, so retries are safe, but a client can create new pending orders with new keys without limit.

### Threat model

<!-- prettier-ignore -->
| Threat | Current exposure | Impact |
| -------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- |
| Account creation abuse (signup, OTP, password reset) | Supabase Auth settings not verified here; no CAPTCHA in app | Fake accounts, email quota, Auth cost |
| Restaurant spam via `create_restaurant` | Any signed-in user, unlimited, slugs must be unique | Database clutter, fake listings (unpublished), support load |
| RPC flooding: `submit_order` with fresh request keys | Unlimited per user | Order table growth, locks, support load |
| RPC flooding: `transition_order_status` / `set_restaurant_member` | Role-gated; low abuse value | Minor |
| Public read flooding (`/rest/v1/restaurants` and catalog tables as `anon`) | PostgREST allows arbitrary ranges; app client page 1–50 only | Egress and free-tier quota exhaustion |
| Request floods on SSR pages | No host-level rule configured | CPU time, availability, free-tier limits |

### Where to enforce (free options)

1. **Supabase Auth settings (owner, dashboard, free)**: email confirmation on, Auth rate limits for signup/token/OTP set explicitly, Cloudflare Turnstile CAPTCHA for signup when public onboarding starts. This is the only reliable place for signup abuse.
2. **Database layer for the two risky RPCs (free, recommended for `create_restaurant` and `submit_order`)**: because browser clients call Supabase directly, application-layer checks would not cover direct PostgREST calls. A private counter table plus advisory lock per user+action inside the definer function enforces per-user quotas for every client. Raise `SQLSTATE 54000` (program_limit_exceeded) or a chosen code; retries that return an existing order must be checked before consuming quota. This is the most reliable free control for RPC abuse.
3. **Cloudflare edge (free tier, only if/when the app is served behind a Cloudflare zone)**: WAF custom rules and the free-plan rate-limiting rule on SSR page paths and any future `/api/*` path, keyed by IP. It does **not** protect direct calls to `*.supabase.co` because that host is not in the Cloudflare zone. Free-plan rule quotas change; confirm in the dashboard before relying on them.
4. **Supabase API settings (free)**: set the exposed schemas to `public` only (`dawqly_private` not exposed) and a global `db-max-rows` cap for REST reads (for example 100) as a backstop; keep the app client page size at 1–50.
5. **Application layer**: useful only for SSR routes and any future server-side proxy; it does not see direct browser→Supabase calls. Do not treat it as the main control.

### Proposed limits (starting points; require owner approval, not applied)

<!-- prettier-ignore -->
| Action | Key | Proposed limit | Rationale |
| -------------------------------------------------- | --------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `create_restaurant` | user | 5 per 24 h; at most 3 unpublished restaurants per user | A real owner needs 1–2; blocks scripted spam while allowing trials. Tighten/loosen to the business model. |
| `submit_order` (new order rows) | user | 10 per 10 min and 50 per 24 h | Normal customer places 1–3 in a short window; retries do not count. |
| `transition_order_status`, `set_restaurant_member` | user | 60 per minute | Staff actions are low volume; stops scripted loops. |
| Public catalog reads | IP (edge) | 120 requests per minute, burst 30 per 10 s; PostgREST `db-max-rows` 100 | Covers page loads and client pagination; protects egress. |
| SSR pages | IP (edge) | 120 requests per minute; challenge on bursts above 300 | Stops flood traffic before worker execution. |
| Auth signup/token | IP/email | Supabase Auth settings + Turnstile | Provider-managed and free. |

### Tests required before enabling

- SQL: quota exceeded raises the chosen SQLSTATE; idempotent `submit_order` retry returns the same order without consuming quota; two users do not share quotas; window expiry resets; parallel requests cannot exceed the cap (advisory lock test); normal flows in existing negative/integration suites stay green.
- HTTP: integration run against the local Supabase stack (free CI) with real JWTs; 4-way parallel retry remains one order.
- Staging: scripted burst test against staging (after approval) confirming 429/challenge at the edge and quota errors from RPCs; record results.
- Rollback: quotas are additive; disable by reverting the single new migration without touching business tables.

### Decisions needed before any code change

- How many restaurants may one account create, and how many unpublished ones can stay pending?
- Should restaurant creation stay open to all signed-up users or move behind moderation/approval?
- Is Cloudflare the hosting/proxy target? If not, edge rules cannot be planned yet.
- Confirm the chosen numeric limits.

## 5. Hosted Supabase staging — requirements (not created)

Only `DAWQLY-Production` exists as an active DAWQLY project. No staging project is authorized. Production must not be used for tests. No project or Supabase branch was created.

Before creating a separate staging environment, the owner must confirm:

1. A dedicated Supabase project (for example `dawqly-staging`) on the free plan, used only by DAWQLY, with no production data copied. Confirm the organization still has free project capacity and accept any plan limits; no paid plan without approval.
2. A staging-only publishable key and URL stored as GitHub environment secrets (or local env), never in the repository.
3. Roles for synthetic test users only; email confirmation settings agreed for staging.
4. Initial SQL: apply the local auth shim only if using the SQL test files that need it; on real Supabase apply migrations 0001→0004 in order and load synthetic seed data adapted from `db/tests/supabase-local-http-seed.sql` (no real emails or passwords in the repo).
5. Scope of the first hosted run: HTTP integration assertions against staging (anon read, RLS isolation, `submit_order` idempotency/concurrency, function ACLs, member RPC boundaries) and the Security Advisor checks below.
6. Cost check: free-tier limits, no add-ons; delete or pause the staging project when idle.

### Supabase Security Advisor checks to run on staging later

1. RLS enabled on every table in `public`; no table without policies.
2. Policies using `USING (true)` / `WITH CHECK (true)`: confirm only the intended catalog `public_read` policies (with `is_published`) and the reference `currencies` read; flags anything wider.
3. `SECURITY DEFINER` functions executable by `anon` or `authenticated`: expect only the four intended RPCs for `authenticated`, none for `anon`; private helpers not callable by `anon`.
4. Functions with mutable `search_path`: expect none (all set `search_path = ''`).
5. Extensions installed in the `public` schema: move to `extensions` if flagged.
6. Auth protections: leaked-password protection, OTP expiry, MFA options, signup rate limits and redirect URL allow-list.
7. Storage: no public buckets or unexpected objects.
8. Realtime: disabled on tables that do not need it.
9. API settings: only `public` schema exposed; `db-max-rows` set; `dawqly_private` not exposed through PostgREST.
10. Database SSL and connection settings; default privileges for `anon`/`authenticated` on `public` objects.
11. Schema diff: apply the PR #20 read-only query file to the staging database and compare with the production output once the owner supplies it (F16).

## 6. CSP and security headers — recommendations

Current state (PR #16 `src/lib/security-headers.ts`, `server.ts`, `public/_headers`): production CSP has `script-src 'self' 'unsafe-inline'` (no `eval`, no nonce), `connect-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`; `X-Frame-Options: DENY`; HSTS production only (`max-age=63072000; includeSubDomains`, no preload); dev adds `'unsafe-eval'` and `ws:`/`wss:` and omits HSTS. No checkout or public catalog client is wired.

<!-- prettier-ignore -->
| Item | Recommendation | Owner decision |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `'unsafe-inline'` without nonce | **Keep for now.** TanStack Start emits inline hydration scripts; `'unsafe-inline'` is ignored when a nonce/hash is added, so adding one needs custom script injection across SSR paths. No user HTML is rendered today. Schedule nonce work before any user-generated HTML feature. | Optional: fund/approve nonce work now |
| nonce/hash with TanStack Start | Hash is brittle for dynamic inline scripts; nonce requires per-request header + forwarding nonce into emitted scripts in the server entry. Design later with tests on 200/404/500 responses. | No change now |
| `connect-src` for Supabase | Keep `'self'` now. When PR #18/#19 wiring is approved, add **only** `https://<project-ref>.supabase.co` (for example the staging ref, later the production ref `https://ryilcsjaeykbtkcdmncr.supabase.co`) to both `security-headers.ts` and `public/_headers`. No wildcards, no `*.supabase.co`. | Approve origin when wiring |
| `frame-ancestors 'none'` + `X-Frame-Options: DENY` | Keep. It blocks all framing, including a Lovable preview iframe. If embedding is needed, change CSP to the exact allowed origin list and drop `X-Frame-Options` only after review; never allow `*`. | Only if embedding needed |
| HSTS and Cloudflare headers | Keep HSTS production-only without preload. On the first approved preview deployment, verify there is one HSTS header, no duplicate/conflicting headers, CSP unchanged, and no Cloudflare feature (for example Rocket Loader) injecting/changing scripts. | Verify on first preview |
| SSR vs static hosting | SSR responses get headers from the server middleware; static files rely on `public/_headers` (honored by hosts such as Cloudflare Pages, not all static hosts). Verify both SSR routes and static assets with header checks; keep values identical. | Verify on first preview |

## 7. GitHub `main` protection — recommendation (not applied)

Verified 2026-12-19 through GitHub API: `main` is unprotected (`protected: false`), classic protection is off, repository rulesets list is empty, active rules list is empty.

Recommended repository ruleset (free for public repositories), applied by the owner:

- Name: `protect-main`; target: branch; enforcement: active; condition: `refs/heads/main`.
- Rules: `deletion`, `non_fast_forward`, `pull_request`, `required_status_checks`.
- Pull request rule: require a pull request before merging; required approvals **0 while the repository has a single maintainer** (GitHub does not allow self-approval; enforcing 1 approval would block the owner) and **1 when a second maintainer exists**; dismiss stale approvals on new commits; require conversation resolution; require approval of the most recent reviewable push when a second maintainer exists.
- Required status check for all PRs: `validate` (CI) only.
- **Do not make `disposable-postgres` or `local-supabase-http` globally required while their workflow triggers have top-level path filters.** GitHub may not create a check run at all when a PR changes only frontend/docs files, leaving a required context pending. Keep these checks path-scoped, or redesign them as always-triggered workflows with a stable gate that reports success when database files are unchanged.
- Require the branch to be up to date before merging.
- Bypass list: none. The owner can still edit or disable the ruleset in repository settings at any time, so management ability is preserved without a standing bypass.
- Do not enable "restrict who can push" for a single-maintainer repository; PR-only flow plus required checks covers direct unreviewed pushes.

If classic branch protection is preferred instead of a ruleset, require PR, `validate`, an up-to-date branch, no force pushes, no deletions, and do not allow routine bypass. Add SQL/HTTP checks as required contexts only after their workflows are changed to provide a deterministic result for every PR.

For validation before applying the ruleset, use three sample PR types: documentation/frontend-only, migration/SQL-only, and Supabase HTTP integration changes. Verify that `validate` always reports and that SQL/HTTP checks either run or are explicitly skipped with a successful stable gate.

Note: do not require three contexts on all PRs in the current workflow arrangement. The present path filters mean the two database checks are intentionally absent on unrelated changes.

## 8. Detailed F1–F31 findings register

Status glossary: FIXED = fix in PR #16 or named PR with a passing test; VERIFIED = proof exists without a new fix in #16; BLOCKED = needs owner input; evidence source is noted per item.

- **F1 — Currency change allowed after orders existed (Medium).**
  - Fix: `dawqly_private.protect_restaurant` also checks `public.orders`.
  - Location: `db/migrations/202612170003_harden_checkout_and_currency.sql` (also restored by its rollback).
  - Test: negative SQL test expects SQLSTATE 23514.
  - Evidence: GitHub Actions SQL staging on `d63382b` (plus local PG 19). Residual risk: low; direct table updates by non-owners are blocked by RLS/grants.
- **F2 — NULL customer fields skipped range validation (Medium).**
  - Fix: explicit NULL checks in `submit_order`.
  - Location: `db/migrations/202612170003_harden_checkout_and_currency.sql`.
  - Test: negative SQL test expects 22023 for NULL fields.
  - Evidence: GitHub Actions SQL staging. Residual risk: low.
- **F3 — Missing reverse migrations for 0002 (Medium).**
  - Fix: rollback files for 0002, 0003, 0004 (0004 intentional no-op); reverse chain in SQL CI; new empty-state assertion in PR #22.
  - Location: `db/rollback/*.sql`, `.github/workflows/secure-checkout-staging.yml`, `db/tests/secure-checkout-ci-rollback-verify.sql`.
  - Test: CI rollback step + PR #22 residue check; local PG19 full-chain and stray-object runs.
  - Evidence: GitHub Actions SQL staging on `cd32360` (PR #22) and local PG19. Residual risk: rollbacks are destructive by design and must run in strict reverse order; partial reverse out of order leaves mismatched function bodies (documented).
- **F4 — Demo cart allowed quantity 99 vs RPC max 50 (Medium).**
  - Fix: `MAX_CART_QUANTITY = 50`; stored lines filtered.
  - Location: `src/lib/cart.ts`.
  - Test: `src/test/cart.test.ts`.
  - Evidence: GitHub Actions CI on `d63382b`; local tests. Residual risk: low.
- **F5 — `formatPrice` rounded to 0 decimals (Medium).**
  - Fix: up to 2 fraction digits.
  - Location: `src/lib/i18n.ts`.
  - Test: `src/test/dawqly-data.test.ts`.
  - Evidence: GitHub Actions CI. Residual risk: currency display rules per currency are simple; revisit for 3-decimal currencies.
- **F6 — Bad `category`/search caused not-found route (Medium).**
  - Fix: `.catch(undefined)` in route search validation.
  - Location: `src/routes/restaurants.index.tsx`.
  - Test: `src/test/app-routing.test.tsx`.
  - Evidence: GitHub Actions CI. Residual risk: low.
- **F7 — Blocked localStorage could crash LocaleProvider (Medium).**
  - Fix: safe storage helpers.
  - Location: `src/contexts/locale-context.tsx`.
  - Test: `src/test/locale-context.test.tsx`.
  - Evidence: GitHub Actions CI. Residual risk: low.
- **F8 — Customizer copy said no cart was created (Low).**
  - Fix: Arabic/English copy updated.
  - Location: `src/lib/i18n.ts`.
  - Test: `src/test/dawqly-data.test.ts`.
  - Evidence: GitHub Actions CI + local Playwright review. Residual risk: copy only.
- **F9 — Corrupt stored cart closed customizer silently (Low).**
  - Fix: validate stored lines, start fresh, show error alert.
  - Location: `src/routes/restaurants.$slug.tsx`.
  - Test: cart validation tests and code review; browser flow review.
  - Evidence: local checks; no dedicated automated alert-path test. Residual risk: low; manual browser check on the alert path is not automated.
- **F10 — Cart buttons lacked item names (Low).**
  - Fix: Arabic/English `aria-label` on quantity/remove controls.
  - Location: `src/routes/cart.tsx`.
  - Test: code review and local Playwright browser review.
  - Evidence: local, not automated in CI. Residual risk: low.
- **F11 — Prettier failed on 8 files; no format gate (Medium).**
  - Fix: formatted files; `format:check` in CI (PR #17, carried by PR #16).
  - Location: `.github/workflows/ci.yml` and formatted files.
  - Test: CI format step.
  - Evidence: GitHub Actions CI on `d63382b`, `cd32360`, `666fb1b`, `26af54e`. Residual risk: low; `.sql` is not checked by Prettier.
- **F12 — Dependency advisories (High).**
  - Fix: overrides for `ws`, `semver`, `minimatch`; lock refresh.
  - Location: `package.json`, `bun.lock`.
  - Test: `bun audit` clean in CI.
  - Evidence: GitHub Actions CI. Residual risk: new advisories can appear later; re-run audit on future PRs (CI step present).
- **F13 — CI gates incomplete (Low).**
  - Fix: `bun audit`, `format:check`, `permissions: contents: read`, rollback path triggers.
  - Location: `.github/workflows/ci.yml`, `.github/workflows/secure-checkout-staging.yml`.
  - Test: CI runs on the PRs listed above.
  - Evidence: GitHub Actions. Residual risk: SQL staging runs on PostgreSQL 17 container; local proof on PG 19.
- **F14 — Stale docs (Low).**
  - Fix: roadmap and README updated; `/cart` documented.
  - Location: `roadmap.md`, `README.md`.
  - Test: file review; format check.
  - Evidence: through PR #16 review. Residual risk: docs drift later.
- **F15 — PR #11 checkout adapter unmerged (Info).**
  - Fix: clean rebuild as PR #18 (`src/lib/checkout-rpc.ts`) with 8 tests; env unified to `VITE_SUPABASE_PUBLISHABLE_KEY`; feature flag stays off; not imported by UI.
  - Location: `src/lib/checkout-rpc.ts`, `src/lib/checkout-rpc.test.ts` (PR #18).
  - Test: adapter unit tests + CI on PR #18.
  - Evidence: GitHub Actions on `074a69e`; not merged, not wired. Residual risk: wiring needs review, exact Supabase origin in `connect-src`, and live-checkout decision.
- **F16 — Production foundation catalog and migration-history reconciliation (High; catalog parity now automated, migration ledger still blocks Production migration).**
  - Read-only Production extraction ran on 2026-12-19 inside explicit `BEGIN TRANSACTION READ ONLY` / `ROLLBACK` transactions. No Production schema, data, grants, policies, migration records or settings were changed.
  - Production foundation: 16 tables, 125 columns, 72 constraints, 60 RLS policies, 27 non-internal triggers, 52 indexes, 10 application functions, two custom enums (`app_role`, `restaurant_role`), one identity sequence (`audit_events_id_seq`) and two application schemas. Production has RLS enabled on all 16 public tables.
  - PR #27 adds an exact catalog snapshot test. It builds a disposable PostgreSQL 17 database, applies foundation migration 0001 plus index reconciliation 0006, and compares the full `public` / `dawqly_private` application catalog **before** secure-order migration 0002. The comparator no longer filters to only expected object names: extra or missing tables, constraints, policies, triggers, indexes or functions in those schemas cause failure. It compares table/column types and defaults, RLS/force-RLS flags, constraint definitions/validation, policy roles/USING/WITH CHECK expressions, trigger definitions/enabled state, all index definitions, function signatures/owners/language/SECURITY DEFINER/search_path/body, enum/domain type definitions and labels, sequence attributes and table/column dependencies, and schema owners (function bodies normalize comments and whitespace only).
  - **Automated proof PASSED on the complete catalog comparator:** [PR #27 SQL staging run 50524614161](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50524614161). Log: `F16 Production foundation catalog snapshot matched exactly`. The comparator includes all `public`/`dawqly_private` objects, types, sequences and schema owners; the same run completed ACL, checkout/RLS/concurrency and full rollback-residue tests. CI [50524614196](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50524614196) passed. Exact-head local Supabase [50524614176](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50524614176) passed the ACL/default and foundation-index smoke checks plus **85/85 Auth/PostgREST HTTP assertions**.
  - Production migration history remains `20261217130527_dawqly_phase2_initial_schema` and `20261217130942_dawqly_currency_fk_index`; repository migration filenames/IDs do not fully map to these historical versions. Production also lacks `orders`, `order_items`, `submit_order` and `transition_order_status`, which are in the later checkout migrations and are not applied there.
  - **Status: FOUNDATION CATALOG PARITY VERIFIED AUTOMATICALLY; PRODUCTION MIGRATION APPLICATION STILL BLOCKED** until migration-ledger reconciliation, hosted staging, backup/restore rehearsal and a separate approved change window. Do not run `supabase db push`.
- **F17 — Real Supabase Auth/PostgREST verification (High; locally verified, hosted staging pending).**
  - Fix: disposable local Supabase stack (GoTrue + PostgREST + PostgreSQL) with real synthetic JWT users.
  - Location: `.github/workflows/supabase-local-http.yml`, `db/tests/supabase-local-http-integration.mjs`.
  - Latest broader evidence: PR #27 local Supabase workflow [50524533743](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50524533743) passed **85/85 HTTP assertions**, including create_restaurant and set_restaurant_member authorization boundaries, checkout, tenant isolation, idempotency, direct-write denial, order lifecycle and a concurrent catalog-price edit/checkout test.
  - Residual risk: hosted Auth settings, email, quotas and hosted Security Advisor behavior are not tested. **Status: VERIFIED locally; hosted staging NOT VERIFIED.**
- **F18 — Parallel idempotency retry (Medium).**
  - Fix: parallel `psql` retry step with two clients and 4-way parallel HTTP retry.
  - Location: `.github/workflows/secure-checkout-staging.yml`, `db/tests/supabase-local-http-integration.mjs`.
  - Test: exactly one order row and equal order ids.
  - Evidence: GitHub Actions SQL staging + local Supabase HTTP. Residual risk: low.
- **F19 — Pages not browser-reviewed (Low).**
  - Fix/verification: Playwright Chromium run (34/34 checks: RTL/LTR, desktop/mobile, cart, 404) on the integration tree.
  - Location: no committed CI job.
  - Test: local Playwright script run.
  - Evidence: local only; **not automated in CI**. Residual risk: UI regressions are not caught automatically; re-run before release.
- **F20 — No CSP/security headers (Low).**
  - Fix: CSP + baseline headers + production HSTS in `src/lib/security-headers.ts`, `server.ts`, `public/_headers`; 5 tests.
  - Location: `src/lib/security-headers.ts`, `src/server.ts`, `public/_headers`, `src/test/security-headers.test.ts`.
  - Test: unit tests; local HTTP header checks on 200/404/500.
  - Evidence: GitHub Actions CI (unit tests), local header checks. **Hosted response headers NOT VERIFIED.** Residual risk: hosted headers and Cloudflare behavior unproven; `'unsafe-inline'` without nonce remains as an XSS hardening gap.
- **F21 — Cart added prices across currencies (Low).**
  - Fix: per-currency subtotals (`totals`, `hasMixedCurrencies`) and mixed-currency note; `CurrencyCode` matches 14 seeded currencies.
  - Location: `src/lib/cart.ts`, `src/routes/cart.tsx` (PR #16 commit `da52af5`).
  - Test: mixed ILS/USD tests in `src/test/cart.test.ts`.
  - Evidence: GitHub Actions CI on `d63382b`. Residual risk: low.

- **F22 — Broad effective table ACLs and default privileges (High; remediation verified in PR branch, not applied to Production).**
  - Discovery: read-only Production catalog inspection found 16/16 public tables with RLS enabled, while effective table ACLs showed `anon` and `authenticated` holding DML privileges on all 16. All 16 current application tables and `audit_events_id_seq` are owned by `postgres`. Broad default ACL entries exist for `postgres` and Supabase-managed `supabase_admin`. This is a least-privilege defect; it does **not** by itself prove unauthorized writes because RLS still constrains rows and no general anon write policy was identified.
  - Fix: PR #24 adds review-only migration `202612190005_least_privilege_public_acl.sql`. It revokes broad current table/sequence/function ACLs and global/schema defaults for the `postgres` application-migration role, restores the intended client ACL matrix, and explicitly grants future table/sequence/function access to service_role. It deliberately does not alter Supabase-managed `supabase_admin` defaults.
  - Tests: PR #24 head `31fb78c`: CI PASS (542 package audit clean, TypeScript, lint, Prettier, 39 tests, build); SQL staging PASS (F22 ACL checks, tenant isolation, concurrency, full rollback); local Supabase PASS (F22 ACL test and **79/79 HTTP assertions**, including restaurant/member RPC authorization via real JWTs).
  - Evidence: [CI run 50517183380](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50517183380), [SQL run 50517183499](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50517183499), [local Supabase HTTP run 50517183406](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50517183406). **Status: VERIFIED in disposable PostgreSQL and local Supabase; NOT APPLIED to Production.**
  - Residual risk: Supabase-managed `supabase_admin` defaults remain unchanged; do not create DAWQLY application objects under that role. Production ACL remediation still requires F16 reconciliation, hosted staging and separate explicit owner approval.
- **F23 — Currency minor-unit precision mismatch between PostgreSQL and frontend (Medium; fixed in PR #25, CI verified).**
  - Discovery: Production `public.currencies.minor_units` records 0/2/3/4 decimals (JPY=0; ILS/USD/EUR/GBP/AED/SAR/EGP/QAR=2; JOD/KWD/BHD/OMR=3; CLF=4). The integration frontend previously capped formatting and cart rounding at 2 decimals.
  - Fix: PR #25 adds a typed currency precision map matching the 14 database entries; `formatPrice` uses currency precision and cart subtotals round by each currency's minor units.
  - Tests: JPY, 3-decimal currencies, CLF 4-decimal formatting and 3/4-decimal cart totals. CI PASS on PR #25 head `ba9d7da`: 5 files, 41 tests, TypeScript/lint/format/dependency audit/build all pass.
  - Evidence: [PR #25 CI run 50516190579](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50516190579). **Status: VERIFIED on integration branch PR; not merged to main.**
  - Residual risk: the current demo menu uses ILS only; live catalog/checkout integration remains disabled. Server-side currency validation will remain authoritative when enabled.

- **F24 — Arabic search normalization (Low/Medium; fixed and CI verified in PR #26).**
  - Discovery: integration search lowercased and trimmed strings but did not normalize Arabic diacritics/tatweel or common alef/hamza forms; equivalent user spellings could fail to match.
  - Fix: PR #26 applies NFKC, removes optional tashkeel/tatweel, normalizes أ/إ/آ to ا and ى to ي, to both query and searchable restaurant/menu text. Display strings remain unchanged.
  - Tests: plain Arabic, tashkeel, hamza/alef variants, category filtering, and existing English query tests. The Unicode escape regex was corrected and the final head is `dd0f4a8`.
  - Evidence: [PR #26 CI run 50516700855](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50516700855) — PASS: dependency audit (542 packages), TypeScript, ESLint, Prettier, 39 tests and build. **Status: VERIFIED on the integration PR; not merged to main.**
  - Residual risk: normalization intentionally does not collapse every Arabic letter form (for example, ة and ه) to avoid broad false-positive matching.

- **F25 — Checkout adapter could accept a privileged access token in the Authorization header (High potential impact; fixed in PR #18, adapter remains unwired).**
  - Discovery: the adapter rejected Supabase secret/service-role values in `anonKey` but did not apply the same guard to `accessToken`, which is sent as `Authorization: Bearer ...`. Supplying a service-role JWT in that field would bypass RLS if the adapter were used.
  - Fix: PR #18 checks `isPrivilegedKey(config.accessToken)` before any network request and rejects both `sb_secret_*` and JWTs with role `service_role`.
  - Tests: two regression cases assert both privileged token forms are rejected and the fetcher is never called. Latest PR #18 CI PASS with 29 tests; SQL staging PASS.
  - Evidence: [PR #18 CI run 50516771061](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50516771061), [SQL staging run 50516771046](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50516771046). **Status: FIX VERIFIED in adapter tests; adapter NOT wired into frontend.**
  - Residual risk: the adapter must remain unwired and live checkout disabled until hosted staging, frontend integration and release approval. This was a latent integration risk, not an observed Production exploit.

- **F26 — Production currency foreign-key index was not represented in repository migrations (Medium; reconciled in PR #27 and fully verified).**
  - Discovery: read-only Production comparison found 52 public indexes. The foundation migration accounts for 51; the sole additional index is `restaurants_currency_code_lookup` on `public.restaurants(currency_code)`. This aligns with Production history entry `20261217130942_dawqly_currency_fk_index`.
  - Fix: PR #27 adds `202612190006_reconcile_restaurant_currency_fk_index.sql` with `CREATE INDEX IF NOT EXISTS`, an explicit smoke assertion, and an intentionally no-op rollback so a pre-existing Production index is never dropped.
  - Tests: PR #27 CI, PostgreSQL staging with exact F16 snapshot, and local Supabase HTTP all PASS. The smoke assertion passed on both disposable PostgreSQL and local Supabase Postgres; the local Auth/PostgREST suite passed 79/79.
  - Evidence: [CI run 50524614196](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50524614196), [SQL/F16 run 50524614161](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50524614161), [local Supabase run 50524614176](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50524614176) — **85/85 assertions on latest PR #27 head `7103771`**. **Status: VERIFIED in CI/disposable stacks; production index migration NOT applied.**
  - Residual risk: the index is represented and tested, but historical migration IDs still block automated Production migration application. Do not apply repository migrations until the ledger is reconciled.


- **F27 — Header navigation and tablet-width behavior lacked regression coverage (Low; updated in PR #28 and CI verified).**
  - Discovery: mobile menu focus/Escape and locale/location controls were not covered; PR #15 separately identified that desktop controls switched on at `md`, causing the header controls to overlap at tablet widths before the main navigation reached `lg`.
  - Fix: PR #28 adds jsdom/React Testing Library coverage for menu open/close, `aria-expanded`, focus entering the mobile menu, Escape restoring focus, language switching with correct document `lang`/direction and persistence, valid/invalid location handling, and the `md`→`lg` breakpoint contract. It moves the desktop control group to `lg:flex`, and the mobile controls/panel to `lg:hidden`.
  - Evidence: [PR #28 CI run 50525115376](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50525115376) — PASS: 542 packages audited, TypeScript, ESLint, Prettier, **43 tests across 6 files**, production build. **Status: VERIFIED on PR #28; not merged to main.**
  - PR #15 contains the earlier duplicate CSS-only fix and is not required in addition to #28; do not merge both. Leave #15 open until owner approves closing it as superseded.
  - Residual risk: these are jsdom component tests, not full cross-browser/device E2E tests. Keep mobile Safari/Chrome and real-device layout checks in the hosted/staging release gate.

- **F28 — Checkout price consistency under concurrent catalog edits lacked a real HTTP regression test (Medium; test added in PR #27).**
  - Discovery: `submit_order` already uses row locks on the catalog and delivery rows, but the suite had no deterministic Auth/PostgREST test proving a checkout waits while a catalog price edit is in progress.
  - Test added: a second PostgreSQL session takes `FOR UPDATE` on the menu item and holds it inside a transaction; a real customer JWT then submits checkout through PostgREST. The test observes the updater in `pg_stat_activity`, observes the checkout request waiting on a PostgreSQL lock, allows the price update to commit, and verifies the order uses the new price.
  - Result: latest-head local Auth/PostgREST run [50524614176](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50524614176) passed **85/85 assertions**, including observed `pg_stat_activity` evidence that the checkout request was waiting on a PostgreSQL lock, then saved amounts `31.5000 + 6.0000 = 37.5000`; after catalog price was restored, the immutable order-item price snapshot remained `31.5000`.
  - SQL staging [50524614161](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50524614161) and CI [50524614196](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50524614196) passed on latest PR #27 head `7103771`.
  - **Status: VERIFIED on exact PR #27 head.** This verifies one deterministic item-price race, not every possible combination of price, option, branch or delivery-zone changes.

- **F29 — Public catalog client accepted insecure remote HTTP endpoints and originally covered only the restaurant list (Low/Medium; fixed in PR #19).**
  - Discovery: the first read-only PostgREST client accepted remote HTTP and queried only restaurant rows, leaving branch/category/menu/modifier mapping incomplete.
  - Fix: PR #19 now rejects insecure remote HTTP (HTTPS only remotely; HTTP allowed only on `localhost`, `127.0.0.1`, `[::1]`), rejects `sb_secret_*` and `service_role` JWT credentials, and exposes bounded read-only queries for published restaurants, branches, categories, menu items, modifier-group assignments, groups and options. The adapter validates row shapes, parses non-negative numeric prices/deltas, preserves unavailable flags and nested selection limits, uses page-safe related reads and propagates AbortSignal/errors. It deliberately does not invent image URLs or operating hours absent from the schema.
  - Tests: remote HTTP rejected before fetch; local development HTTP allowed; nested menu/modifier mapping, malformed row filtering, invalid UUID rejection, page boundaries, cancellation and HTTP failures covered. Latest PR #19 CI [50526556745](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50526556745) PASS: TypeScript, ESLint, Prettier, **41 tests across 4 files**, production build.
  - **Status: adapter verified in CI; not wired to UI and not merged to main.** The adapter remains read-only.


- **F30 — Cart line key could collide when modifier labels contained separator characters (Low; fixed in PR #16).**
  - Discovery: the old line key concatenated sorted modifier strings with `|` and tuple fields with `::`. Different modifier arrays such as `["a|b","c"]` and `["a","b|c"]` could serialize to the same key and incorrectly merge two cart lines.
  - Fix: `src/lib/cart.ts` now encodes the tuple with `JSON.stringify([restaurantSlug, itemId, sortedModifiers])`, preserving exact array boundaries.
  - Test: PR #16 adds a regression test proving those two selections remain separate cart lines and have different keys.
  - Evidence: latest PR #16 CI [50526750399](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50526750399) — PASS; exact-head TypeScript/lint/format/unit tests/build all pass. PostgreSQL staging [50526750348](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50526750348) and local Supabase [50526750416](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50526750416) also PASS.
  - **Status: VERIFIED on PR #16 head `4631d34`; not merged to main.**

- **F31 — Production public catalog is empty, so live catalog UI cannot yet be activated (High release/data readiness; confirmed read-only).**
  - Discovery: a 2026-12-19 read-only query inside `BEGIN TRANSACTION READ ONLY` / `ROLLBACK` returned zero rows for restaurants, published restaurants, branches, published branches, categories, published categories, menu items, published menu items and available menu items.
  - Public SELECT policies exist for anon on restaurants, branches, categories, menu items and modifier tables, and the local Supabase PostgREST suite now verifies these paths. But a correct read API cannot display businesses that have not been entered and approved.
  - Decision: keep the website's clearly labelled demo data isolated; do not silently replace it with demo fallback when a future live request returns an empty array. Add approved restaurant records, branches, menus, image assets and hours through a reviewed onboarding/data process before wiring the live adapter.
  - Evidence: Production zero-row/count query was read-only; actual anon PostgREST table reads were verified in PR #27 local run [50526788461](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50526788461), 93/93 assertions.
  - **Status: RLS/read path verified locally; Production dataset empty; live catalog launch BLOCKED until approved data exists.**

## 9. Hosted staging blockers and production schema comparison needs

Hosted staging is blocked until: owner approves/creates a dedicated free Supabase staging project; staging secrets are set outside the repo; staging migrations and synthetic seed are loaded; the local-stack integration suite is run against staging; and the Security Advisor list in section 5 is recorded.

F16's foundation catalog output has now been extracted directly from Supabase Production with read-only catalog queries and recorded in PR #27's snapshot test. The remaining Production-side task is migration-ledger reconciliation: Production records `20261217130527_dawqly_phase2_initial_schema` and `20261217130942_dawqly_currency_fk_index`, while repository migration IDs differ. The owner must approve an explicit mapping/new migration history plan before any production migration command is considered. Do not share connection strings or keys.

## 10. Remaining risks and owner decisions

Remaining risks: Production migration IDs still need an approved ledger reconciliation; F22 ACL remediation is verified on disposable/local stacks but not applied to Production; hosted staging and hosted response headers remain unverified (F17, F20); restaurant-creation rate limits/abuse policy still need a product decision; UI has jsdom interaction tests but no automated cross-browser/device E2E (F19/F27); `'unsafe-inline'` remains in CSP; `main` branch protection is not enabled; no `supabase db push` until ledger reconciliation and approval; rollbacks are order-sensitive.

Decisions required from the owner:

1. Approve merge of PR #16 (and each following PR in section 3 order).
2. Approve closing superseded PRs #17, #2, #11, #12, #13, #14 after the relevant merges.
3. Apply the `main` protection ruleset (section 7) and confirm required approvals 0 or 1.
4. Supply F16 production read-only output, or defer.
5. Approve or defer a dedicated free Supabase staging project and staging secrets.
6. Approve rate-limiting limits and the business rule for restaurant creation (section 4); choose hosting/edge provider.
7. Decide iframe/Lovable preview requirement (keep framing denied by default).
8. Decide whether to schedule CSP nonce work.
9. Approve the first preview deployment to verify hosted headers.
10. Approve any future production migration separately; none is approved by this document.
