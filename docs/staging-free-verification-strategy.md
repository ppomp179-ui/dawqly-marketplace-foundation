# DAWQLY Staging-Free Verification Strategy

## Goal
Advance checkout integration verification without creating a paid Supabase branch/project and without touching production schema or data.

## Candidate replacement verification stack
1. Keep the existing disposable PostgreSQL 17 GitHub Actions job as the authoritative database migration/RLS/RPC integration and concurrency suite.
2. Add a second CI job using Supabase CLI local stack (Docker) to exercise the actual local Auth + PostgREST + database RPC boundary, rather than relying only on a PostgreSQL auth shim.
3. Apply the foundation and secure checkout migrations only to the disposable local stack; seed synthetic tenant/customer/restaurant data only.
4. Obtain local test JWTs through the local Auth service and call the exposed submit_order RPC over HTTP with anon and authenticated contexts.
5. Verify expected HTTP behavior: anonymous denied, authenticated customer accepted, malformed/cross-tenant payload rejected, idempotent retry, status RPC role restriction, and server-calculated totals.
6. Add frontend contract tests using a mocked RPC adapter, covering form validation, payload UUID mapping, request-key retry behavior, error states, and confirmation only after server response.
7. Retain production as read-only until the local Supabase stack and frontend tests pass. Record that local CI cannot fully validate production configuration, secrets, network policies, or live provider behavior.

## Cost and safety
- No Supabase paid branch/project creation.
- No production migration, seed, or mutation.
- Docker-based CI uses ephemeral test data and must clean up on completion.
- Do not add production secrets to GitHub Actions. Local Supabase test keys are generated for the disposable stack only.

## Acceptance criteria
- CI provisions and starts the local Supabase stack successfully.
- Migration applies cleanly from repository files.
- Local Auth issues a test customer token.
- PostgREST RPC requests produce the expected authorization and validation results.
- Existing PostgreSQL 17 suite remains green.
- Frontend build/typecheck/lint/unit tests pass.
- PR report clearly distinguishes local integration proof from final production-environment verification.

## Implementation sequence
A. Prototype the Supabase CLI local-stack workflow in a feature branch.
B. Confirm CLI configuration and migrations match the repository's actual schema; do not guess config files or modify production.
C. Add HTTP-level RPC tests and run CI.
D. Only after passing, proceed with the typed frontend checkout adapter behind a disabled-by-default feature flag.
