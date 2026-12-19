# F22 — Effective ACL and default-privilege hardening (2026-12-19)

## Discovery

A read-only inspection of DAWQLY-Production found 16 tables in `public`, all with RLS enabled. Effective table privileges showed `anon` and `authenticated` holding table-level DML privileges on all 16 tables. The `pg_default_acl` catalog also contained broad table, sequence and function defaults for the `postgres` and `supabase_admin` object-creator roles.

This does **not** by itself prove an unauthorized write path: RLS policies still constrain row access, and the current inspection did not identify a general write policy for `anon`. It does demonstrate ACLs broader than the application needs and a mismatch between the actual Production defaults and the minimal local auth shim used by earlier CI.

Production was queried read-only. No migration, data, grant, policy or setting was changed.

## Change prepared in this PR

Migration `db/migrations/20261217131300_least_privilege_public_acl.sql`:

- Revokes existing table, sequence and function privileges from `PUBLIC`, `anon` and `authenticated` in the application schemas.
- Re-grants the explicit client matrix: public catalog SELECT, authenticated catalog maintenance, profile self-service, read-only memberships/roles/audit events, and read-only order snapshots.
- Keeps order creation and status changes behind their authenticated RPCs.
- Retains full service-role table and sequence access.
- Revokes global and schema-specific default ACL grants for `PUBLIC`, `anon` and `authenticated` from `postgres`, and explicitly preserves future service-role table/sequence/function access.

The rollback file is intentionally a no-op. Restoring the broad ACL defaults would reintroduce the condition this security migration fixes. Rolling back the application schema therefore retains the least-privilege ACL posture.

## Test coverage added

`db/tests/local-auth-bootstrap.sql` now creates synthetic Supabase-style defaults for the two object creators. These settings exist only in the disposable PostgreSQL CI database.

`db/tests/secure-checkout-ci-acl-hardening.sql` runs in both disposable PostgreSQL staging and the actual local Supabase PostgreSQL stack, and asserts:

- Exact effective table privileges for `anon`, `authenticated` and `service_role`.
- No unintended anon DML and no structural privileges for anon/authenticated.
- The intended function EXECUTE boundary, including the catalog helper used by anonymous RLS reads.
- No anon/authenticated CREATE on application schemas.
- Future tables, sequences and functions created by `postgres` do not inherit anon/authenticated privileges and explicitly retain service-role defaults.

The rollback verifier was tightened to inspect application indexes/types and additional auth-shim objects. It tolerates only the expected `auth.users` table, its two bootstrap indexes/constraints, its composite/array types, `auth.uid()`, and service-role-only default ACL entries.

## Role boundary and residual risk

Production catalog inspection shows the current 16 DAWQLY public tables and `audit_events_id_seq` are owned by `postgres`. The migration therefore hardens the default ACLs of the application migration owner only. The `supabase_admin` default ACL entries belong to Supabase-managed administration and were not changed: the local Supabase migration role is not permitted to alter another role's defaults. Do not create DAWQLY application objects as `supabase_admin`; if that becomes a requirement, it needs an approved platform-level privilege path rather than a migration that attempts to bypass managed-role boundaries.

## Release boundary

- This change is a review-only migration and is not applied to Supabase Production.
- F22 is **verified in the PR branch**: GitHub Actions CI, disposable PostgreSQL staging (including effective ACL/default checks and rollback residue), and local Supabase Auth/PostgREST HTTP integration all passed on head `c5ba68a`. This is not Production remediation or approval to apply the migration.
- F16 foundation catalog parity is now proven by read-only Production extraction and the exact PR #27 catalog snapshot test. PR #29 aligns repository migration version names with the two recorded Production baseline versions; its local migration-ledger test and full CI are pending. No Production migration has been applied.
- Hosted Staging has not been created or tested.
- Do not run `supabase db push` or apply migrations to Production based on this PR.
