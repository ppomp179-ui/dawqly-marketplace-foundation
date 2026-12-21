# DAWQLY production-readiness audit — 2026-12-21

**Repository:** ppomp179-ui/dawqly-marketplace-foundation  
**Main commit reviewed:** 6adccdab7cdcf9500b41c2b232027bd1eb4e8ac1 (includes PRs #53–#64)  
**Supabase project:** DAWQLY-Production / ryilcsjaeykbtkcdmncr  
**Database changes made during this audit:** none  
**Data changes made during this audit:** none  
**Deployments or feature flags changed:** none

This report distinguishes code present in GitHub from functionality available in the connected Production backend. All Production checks below were read-only.

## 1. Production database facts

The Supabase project reports ACTIVE_HEALTHY, PostgreSQL 17.12, region eu-west-1, Free plan.

Read-only table and migration inspection returned:

- **Public tables:** 16.
- **Public tables with RLS:** 16 of 16.
- **Currency rows:** 14.
- **Auth users:** 0.
- **Restaurants / memberships:** 0.
- **Branches / categories / menu items:** 0.
- **Orders / order_items:** not present.
- **submit_order / transition_order_status:** not present.
- **Migration ledger:** 2 entries.

The only migration entries are:

- 20261217130527_dawqly_phase2_initial_schema
- 20261217130942_dawqly_currency_fk_index

The audited main commit contains nine subsequent migrations that are not present in the Production migration ledger:

1. 20261217131000_secure_order_storage
1. 20261217131100_harden_checkout_and_currency
1. 20261217131200_harden_function_acl
1. 20261217131300_least_privilege_public_acl
1. 202612190007_restaurant_creation_rate_limit
1. 202612200001_create_auth_user_profile_trigger
1. 202612200002_customer_addresses
1. 202612200003_restaurant_delivery_lifecycle
1. 202612200004_order_status_audit

The project has only its default Supabase branch; no separate hosted Staging branch was returned by the branch-list operation.

## 2. Critical least-privilege ACL blocker

I queried both effective permissions using has_table_privilege and the explicit ACL strings in pg_class.relacl for all 16 public tables.

Every inspected public table had this explicit ACL pattern:

    postgres=arwdDxtm/postgres,
    anon=arwdDxtm/postgres,
    authenticated=arwdDxtm/postgres,
    service_role=arwdDxtm/postgres

For anon and authenticated, the direct privileges include SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN. This is broader than the intended repository permission matrix.

RLS being enabled does not make these grants least-privilege. PostgreSQL does not apply row-level security to TRUNCATE; it is a table-level operation. This is a database-level release blocker and must be corrected before enabling customer or restaurant live operations.

### Repository remediation

db/migrations/20261217131300_least_privilege_public_acl.sql revokes inherited/broad table, sequence and function grants from PUBLIC, anon and authenticated, then restores a deliberately limited permission matrix. It also sets safer future default privileges for the application migration owner.

db/tests/secure-checkout-ci-acl-hardening.sql checks the effective ACL matrix, denies TRUNCATE, REFERENCES, TRIGGER and MAINTAIN to client roles on existing tables and future table defaults, verifies service_role retains its expected table/sequence privileges, verifies restricted RPC grants, and probes defaults for future tables, sequences and functions.

The reverse migration for this ACL hardening is intentionally a no-op: restoring broad client-role ACLs would weaken security. This is a deliberate security posture, not a missing rollback implementation.

**Do not apply only migration 31300 to Production.** It is part of the post-baseline migration chain and its expected tables/functions depend on earlier order migrations. Reconcile the complete chain on a separate staging database first.

## 3. Security Advisor findings

The live Security Advisor returned two warnings for authenticated execution of SECURITY DEFINER functions:

- public.create_restaurant(text,text,text,text)
- public.set_restaurant_member(uuid,uuid,public.restaurant_role)

Direct inspection of both Production definitions confirmed:

- Both use SET search_path TO ''.
- Neither is executable by anon; authenticated has EXECUTE.
- create_restaurant requires auth.uid() and inserts the caller as owner.
- set_restaurant_member locks the restaurant row, checks that the caller is an owner, and prevents owner assignment/removal through this function.

These findings require continued review, but the current evidence does not establish an anonymous path or an immediate privilege-escalation flaw. The warning remains open and must be re-evaluated after staged migrations and negative authorization tests.

The repository includes 202612190007_restaurant_creation_rate_limit, which adds a serialized rolling 24-hour cap of three self-service restaurant creations per account. Production currently has the earlier function body and does not enforce this quota.

## 4. Application feature inventory

### Implemented in the repository, still gated or data-dependent

- Arabic-first / English UI, demo marketplace, public catalogue adapter and explicit loading/error/empty states.
- Customer Auth UI, session restore/refresh, logout, profile management and private saved-address CRUD.
- Customer order-history UI and read-only data adapter.
- Live cart and checkout form on /cart when live catalogue mode is selected. It submits IDs and quantities to the secure RPC adapter; it does not send client-calculated prices or totals.
- Server-side submit_order SQL function in repository migrations: authenticated customer, catalog/branch/zone validation, server-side pricing, immutable item snapshots and idempotency.
- Restaurant workspace code for branches, categories, menu items, business hours and delivery zones.
- Restaurant order queue and role-gated status-transition client/RPC, including a restaurant-managed out_for_delivery handoff before completion (repository migration only).
- Installable PWA shell and offline fallback.

The audited main commit now includes the migration that records successful order-status transitions in audit_events with actor, previous and next states. It is not applied to Production.

These are implementation facts, not proof that Production can run them. In the connected Production project, required post-baseline migrations are absent, catalog rows are empty, and broad ACL privileges remain. Keep Auth/onboarding, order history, checkout submission and restaurant order operations disabled in Production until the release gates are met.

### Not implemented as operational features

- Payment gateway integration, payment authorization/capture/refund or settlement.
- Courier assignment, courier application/workflow, GPS tracking or customer live delivery map. The out_for_delivery status is a manual handoff state, not courier dispatch or tracking. The restaurant-managed out_for_delivery status is only a manual lifecycle state, not a courier-tracking system.
- Automated restaurant/customer notifications (push, SMS, WhatsApp or email workflow).
- AI telephone/WhatsApp call center.
- 3D/AR menu viewer.
- An operational platform-admin dashboard.
- Offline order queue or synchronization.
- Verified public deployment/publication.

Do not represent these as completed features in demonstrations or investor materials.

## 5. Current verification boundary

The main commit reviewed here passed the repository CI workflow and Cloudflare Workers compatibility dry run. CI included dependency audit, build, TypeScript, lint, formatting and Vitest.

The repository also contains:

- Disposable PostgreSQL SQL/RLS/ACL/idempotency/concurrency tests.
- A local Supabase CLI workflow for disposable Auth and PostgREST HTTP integration.
- Migration rollback and residue checks.

These checks are valuable but do not prove hosted Staging or Production. The Supabase project has no separate Staging branch at this audit time. The Security Advisor findings have not been cleared.

## 6. Release sequence — mandatory gates

1. Create/obtain a separate Staging database without unapproved spending. Do not use Production as the test database.
1. Capture and compare the exact Production schema, migration ledger, table ACLs, function definitions, and default privileges against the repository migration baseline.
1. Apply the complete nine-migration chain in its recorded order to Staging.
1. Run local and hosted Auth/PostgREST tests using real JWTs, including owner/manager/editor boundaries and cross-tenant attempts.
1. Verify all client-role table, sequence, schema, function and future default privileges against the intended matrix. Specifically assert that anon/authenticated cannot TRUNCATE, REFERENCES or TRIGGER application tables.
1. Test checkout pricing, modifiers, delivery-zone ownership, currency precision, minimum order, idempotency, concurrent retries, and every order-status transition.
1. Review all Security Advisor findings after migrations; do not suppress warnings without evidence.
1. Test rollback/recovery on Staging, including the intentional no-op rollback for least-privilege ACLs.
1. Obtain an approved Production maintenance window and a verified backup/export. Only then consider applying the exact, staged migration set to Production.
1. Re-query Production migration history, table/function inventory, effective ACLs, RLS, defaults and advisor findings after the change.
1. Seed only approved restaurant data; then run end-to-end acceptance tests before enabling live flags or claiming launch readiness.

## 7. Scope and limitations

No database DDL/DML, migration, seed, role grant, project/branch creation, deployment, or production setting was changed during this audit. The audit was read-only. A hosted staging environment, production-grade payment and delivery providers, operational notification infrastructure, and live restaurant data are still required for a complete marketplace launch.
