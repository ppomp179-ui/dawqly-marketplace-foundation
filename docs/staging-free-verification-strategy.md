# DAWQLY Staging-Free Verification Strategy

## Repository inspection (17 Dec 2026)

- The application is Vite + TanStack Start/Router + React + TypeScript; this is not a Next.js project.
- Database source migrations currently live in `db/migrations/`, not Supabase CLI's default `supabase/migrations/`.
- No checked-in `supabase/config.toml` existed on the inspected default branch before this change. This PR adds an explicit local-only CLI config and CI workflow; it does not represent a pre-existing production config.
- Existing database CI uses a disposable PostgreSQL 17 container plus a minimal auth compatibility shim. This validates SQL, RLS, ACL, RPC, idempotency, and concurrency but is not a real Supabase Auth/PostgREST test.
- Production Supabase is a separate project and must remain untouched by these local tests.

## Implemented in this PR

1. Added `supabase/config.toml` explicitly configured for a local disposable project, PostgreSQL 17, local Auth, and disabled Studio/Inbucket. It contains no production URL or secrets.
2. Added `.github/workflows/supabase-local-checkout.yml`: installs Supabase CLI, copies the two reviewed source migrations into the CLI migration folder for the job, starts the Docker local stack, resets only that local stack, and runs the existing SQL smoke/integration tests.
3. The workflow creates a synthetic user through the local Auth signup endpoint, uses its actual JWT to invoke `submit_order` through local PostgREST, verifies anonymous access is rejected, submits a retry with the same key/payload, and asserts one order row plus server-calculated total.
4. Added `db/tests/supabase-local-http-seed.sql` with synthetic restaurant, branch, category, menu item, and delivery zone fixture data only.

## Safety and cost

- No paid Supabase branch or project is created.
- No production database URL, API key, credential, migration, seed, or mutation is used.
- Local Docker/Auth/PostgREST data is disposable CI data.
- The existing PostgreSQL 17 shim workflow remains in place as an independent SQL suite.
- Local Supabase CI does not prove production secrets, project settings, network controls, provider behavior, or final production migration safety.

## Acceptance and next gate

- Run both CI workflows and inspect their exact GitHub Actions results.
- If Supabase CLI stack startup, migration application, Auth signup/JWT, HTTP RPC, authorization, idempotency, and total checks all pass, record that as local integration proof only.
- Then add frontend adapter/contract tests in a feature-gated state; do not enable live checkout or migrate production before frontend checks, security review, rollback plan, and explicit release approval.
