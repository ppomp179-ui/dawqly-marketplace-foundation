# DAWQLY Production release gates — read-only audit

**Audit date:** 2026-12-21 (status refreshed after PR #69)  
**Scope:** GitHub main and connected Supabase DAWQLY-Production project  
**Database changes made during this audit:** none  
**Data changes made during this audit:** none

This report separates repository implementation from the live Production database. Passing GitHub CI or disposable PostgreSQL tests does not mean the corresponding migration has been applied to Production.

## 1. Verified Production state

Read-only inspection found:

| Item                                   | Observed state   |
| -------------------------------------- | ---------------- |
| Project health                         | Healthy / active |
| Plan                                   | Free             |
| Public tables                          | 16               |
| Tables with RLS enabled                | 16               |
| Seeded currencies                      | 14               |
| Auth users                             | 0                |
| Restaurants                            | 0                |
| Restaurant memberships                 | 0                |
| Branches                               | 0                |
| Categories                             | 0                |
| Menu items                             | 0                |
| orders / order_items                   | Not present      |
| submit_order / transition_order_status | Not present      |

The Production migration ledger contains only:

- 20261217130527_dawqly_phase2_initial_schema
- 20261217130942_dawqly_currency_fk_index

The repository now contains thirteen later migrations after that baseline:

1. 20261217131000_secure_order_storage
2. 20261217131100_harden_checkout_and_currency
3. 20261217131200_harden_function_acl
4. 20261217131300_least_privilege_public_acl
5. 202612190007_restaurant_creation_rate_limit
6. 202612200001_create_auth_user_profile_trigger
7. 202612200002_customer_addresses

These are **not recorded as applied in Production**.

## 2. High-priority table ACL finding

Direct PostgreSQL catalog inspection checked effective privileges with has_table_privilege and the underlying pg_class.relacl values for every public table. The observed ACLs grant both anon and authenticated broad table-level rights, including:

- SELECT, INSERT, UPDATE and DELETE
- TRUNCATE
- REFERENCES and TRIGGER

The role ACLs are explicit on each inspected table. The public schema does not grant CREATE to either client role.

RLS is enabled on all 16 public tables and the existing row policies constrain which rows client roles can read or mutate. However, **RLS is not a replacement for least-privilege table ACLs, and row-level policies do not govern TRUNCATE**. The effective client-role structural privileges are therefore broader than the repository's intended security model.

Do not treat the statement “RLS is enabled on every table” as sufficient evidence of a safe Production ACL configuration.

### Reviewed remediation in the repository

db/migrations/20261217131300_least_privilege_public_acl.sql (F22) revokes broad table, sequence and function grants from PUBLIC, anon and authenticated, then restores only the explicitly intended grants. It also changes future default privileges for the application migration owner.

db/tests/secure-checkout-ci-acl-hardening.sql asserts the effective grant matrix, including that anon and authenticated do not have TRUNCATE, REFERENCES or TRIGGER on application tables and do not inherit broad access to future objects.

This migration depends on the order tables and RPCs existing, so **do not apply it alone to the current Production schema**. Run the full, ordered migration chain only in staging first.

## 3. Restaurant creation quota is not live

The live public.create_restaurant function was inspected directly. Its current definition authenticates the caller and assigns the caller as owner, but does not contain the repository's rolling quota check.

The repository migration db/migrations/202612190007_restaurant_creation_rate_limit.sql adds a maximum of three self-service restaurant creations per authenticated account during a rolling 24-hour period, serialized by a transaction-level advisory lock. It also has disposable tests for the fourth attempt, concurrency boundary and rollback.

Because the migration is not applied, the Production function does **not** yet enforce that limit. Do not enable public restaurant onboarding until the migration has been applied and verified.

## 4. Security Advisor functions

Production Security Advisor currently reports two warnings for:

- public.create_restaurant(text,text,text,text)
- public.set_restaurant_member(uuid,uuid,public.restaurant_role)

The actual live definitions were inspected. Both are SECURITY DEFINER with an empty search_path; anon does not have EXECUTE, while authenticated does.

The function bodies contain:

- create_restaurant: derives the caller from auth.uid(), rejects an unauthenticated call and assigns ownership to that caller.
- set_restaurant_member: locks the restaurant row, checks owner membership, and rejects assigning or changing an owner role.

These controls were verified from the live function definitions, but the Advisor warnings remain open and should be re-evaluated after the complete staged migration chain. They are not marked as resolved.

## 5. Application state and feature gates

- Demo mode is the default.
- Live public catalogue mode requires VITE_DAWQLY_CATALOG_MODE=live plus the public Supabase URL and publishable key. Production currently has no published restaurant rows.
- Delivery and dine-in checkout adapters are typed and wired into /cart behind default-off live flags. Dine-in has its own secure RPC and omits delivery fields; it is not active in Production.
- Live checkout must remain disabled. Production lacks its order tables/RPCs and required least-privilege ACL migrations.
- Customer Auth, guest Auth (Turnstile-gated), profile editing, private address CRUD and order history are implemented behind opt-in flags. Guest Auth is protected by database-side anonymous privilege guards. The order workspace supports delivery and dine-in workflows, including manager opt-in per branch (default off). All fifteen migrations and SQL/RLS/ACL/tenant/dine-in checks are verified on DAWQLY-Staging; none of the later migrations are applied to Production. Hosted Staging Auth/PostgREST settings still need final real-session end-to-end verification. Platform admin dashboard, table/seat management, payment provider, courier tracking, notifications, AI phone/WhatsApp and 3D menu are not operational.
- A public deployment/publish was not verified. The connected Vercel account did not return a project associated with this repository; no public deployment has been verified.

## 6. Safe rollout order

1. Keep the dedicated DAWQLY-Staging Supabase project separate from Production. A local disposable PostgreSQL stack is valuable for CI, but does not fully substitute for hosted Auth/PostgREST.
2. Re-read the exact live migration ledger and schema snapshot immediately before staging.
3. The thirteen post-baseline migrations are now applied and SQL-tested in DAWQLY-Staging in order. Production remains at its original two-entry baseline.
4. Run the complete SQL suite, local/hosted Auth JWT + PostgREST calls, cross-tenant tests, concurrent idempotency/quota tests and rollback checks.
5. Verify the least-privilege effective grant matrix directly with has_table_privilege and inspect default privileges for new objects. This passed on Staging; it has not been applied to Production.
6. Re-run Supabase Security Advisor; review all remaining warnings rather than suppressing them.
7. Only after staging passes, obtain approval for a Production maintenance window, confirm a current backup/export and a tested rollback plan, then apply the exact reviewed migration chain.
8. Verify the Production migration ledger, tables, functions, grants, RLS policies and read-only catalogue behavior after migration.
9. Only then seed approved restaurant data and configure a public deployment. Do not enable live checkout until Auth/session and customer-facing order flows are implemented and tested.

## 7. Evidence boundary

This audit used read-only SQL queries against Production for object counts, migration history, RLS/policies, effective grants and function definitions. No SQL DDL/DML, migration, data seed, secret retrieval, deployment, publish or paid resource action was performed.

GitHub main was green at commit 43c46feb1ba2a7ef75800e9a108600c7473e0228 (Actions run 50534220459: typecheck, lint, format check, unit tests and build all passed). These checks demonstrate repository/build correctness; they do not apply or verify Production migrations.
