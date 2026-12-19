# DAWQLY Free Local Staging — Checkout Validation

This is a no-Supabase-Branching-cost route for testing PR #9. It uses a disposable local Supabase stack backed by Docker. It does not change or connect to the production database.

## Requirements

- Docker Desktop installed and running.
- Supabase CLI installed.
- A clean checkout of this repository on `feat/secure-order-submission-schema`.

## Safety first

- Do not run `supabase link` against the production project for this test.
- Do not use production credentials or copy real customer data.
- Use synthetic test users, restaurants, branches, zones, menu items and modifier options only.
- Local DB reset commands are destructive to the local stack; confirm the target is local before running.

## Local setup

1. From the repository root, check whether the project has a Supabase CLI config and migrations folder. If the CLI config is absent, initialize a local Supabase config in a separate working copy or add it through a reviewed PR; do not overwrite unrelated project configuration.
2. Start the local stack with `supabase start`.
3. Confirm the CLI reports local API/DB URLs and keys. Use only the local DB connection string.
4. Apply repository migrations in order with `supabase db reset` if the repository is configured for Supabase migrations. If the app's current schema is maintained elsewhere, first load a sanitized schema-only baseline into the local database; do not improvise missing schema objects.
5. Apply the checkout migration locally:
   `psql "$LOCAL_DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/20261217131000_secure_order_storage.sql`
6. Seed synthetic tenants and test identities. Run the RPC, RLS, ACL, invalid-input, idempotency and concurrency scenarios from `secure-order-staging-test-plan.md`.
7. Save test output and findings in a dated local report. Do not mark a test as passed without recorded execution evidence.

## Concurrency checks

Run identical submissions from two independent database sessions using the same customer UUID and request key. Verify one order ID and one set of item snapshots. Repeat with a changed payload and confirm it is rejected. For catalog races, coordinate a checkout session and a second session changing a menu price/availability, then verify the stored snapshot is consistent with the accepted locking behavior.

## Exit gate

The PR remains unmergeable until the full staging matrix is executed, RLS is tested under authenticated JWT identities (not service-role bypass), ACL/security-definer checks are reviewed, and CI passes on the exact PR head.
