# DAWQLY Staging-Free Verification Strategy

## Repository inspection (17 Dec 2026)

- The application is Vite + TanStack Start/Router + React + TypeScript; this is not a Next.js project.
- Database source migrations currently live in `db/migrations/`, not Supabase CLI's default `supabase/migrations/`.
- Existing database CI uses a disposable PostgreSQL 17 container plus a minimal auth compatibility shim. This validates SQL, RLS, ACL, RPC, idempotency, and concurrency but is not a real Supabase Auth/PostgREST test.
- Production Supabase is a separate project and must remain untouched by these local tests.

## Local Supabase CI ownership after cleanup

The duplicate local Supabase files that were first added on this branch now live, in a fuller form, on the PR #13 follow-up branch. They are removed from this PR so there is one owner and no add/add conflict:

1. `supabase/config.toml` — local-only CLI config for PostgreSQL 17, local Auth, disabled Studio and local SMTP. No production URL or secret.
2. `.github/workflows/supabase-local-http.yml` — pinned Supabase CLI 3.7.0, copies all three reviewed migrations into the job workspace, starts the disposable local stack, resets it, and runs the real HTTP integration suite.
3. `db/tests/supabase-local-http-seed.sql` — synthetic 7-user, 3-tenant fixture only.
4. `db/tests/supabase-local-http-integration.mjs` — real GoTrue JWTs and PostgREST RPC/REST checks: happy path, price tampering, cross-tenant denial, RLS isolation, idempotency, concurrency and order status transitions.

The duplicate `frontend-checkout-contract.yml`, `full-repository-quality-audit.yml` and `supabase-local-checkout.yml` workflows were also removed. `.github/workflows/ci.yml` already runs frozen Bun install, dependency audit, typecheck, lint, format check, all Vitest tests and the production build on every pull request.

## Safety and cost

- No paid Supabase branch or project is created.
- No production database URL, API key, credential, migration, seed, or mutation is used.
- Local Docker/Auth/PostgREST data is disposable CI data.
- The existing PostgreSQL 17 SQL staging workflow remains in place as an independent SQL suite.
- Local Supabase CI does not prove production secrets, project settings, network controls, provider behavior, or final production migration safety.

## Acceptance and next gate

- The local Supabase Auth and PostgREST HTTP workflow on PR #13 passed with CLI 3.7.0.
- A hosted Supabase staging branch is still outstanding; the Supabase Free plan blocked creating a separate branch without cost approval.
- Do not enable live checkout or migrate production before hosted staging (or an approved equivalent), frontend checks, security review, rollback plan and explicit release approval.
