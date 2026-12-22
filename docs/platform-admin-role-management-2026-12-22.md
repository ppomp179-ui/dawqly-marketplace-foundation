# DAWQLY platform-admin user and role management (2026-12-22)

This feature adds the central user/role administration required by the DAWQLY blueprint: a platform administrator can review registered accounts, grant or revoke the central platform-admin role, and inspect the immutable audit trail. It does not add restaurant-level membership management, payments or any hosted deployment.

## Database contract

Migration: `db/migrations/20261222120000_platform_admin_role_management.sql` (24th ordered migration).

- `public.platform_role_audit`: append-only record of each real role change (`GRANT_ADMIN`, `REVOKE_ADMIN`) with actor, target and timestamp. RLS allows SELECT only for permanent authenticated platform administrators. Clients have no INSERT/UPDATE/DELETE grant.
- `public.admin_list_users(p_search, p_limit, p_offset)`: bounded account listing (email, display name, locale, guest flag, admin flag, creation time) for permanent platform administrators only. Search is a literal, case-insensitive substring match, not a LIKE pattern, and is capped at 80 characters.
- `public.admin_grant_platform_admin(p_user_id)`: grants the central `admin` role to an existing permanent account. Rejects missing accounts, guest (anonymous) accounts and anonymous callers. Repeated grants return `false` and write no duplicate audit row.
- `public.admin_revoke_platform_admin(p_user_id)`: revokes the central `admin` role. Refuses self-revocation and refuses to remove the final platform administrator. Repeated revocations return `false` and write no duplicate audit row.
- All three RPCs are `SECURITY DEFINER`, set an empty `search_path`, revoke execution from `PUBLIC` and `anon`, and grant execution to `authenticated`. Callers must hold the platform-admin role and must not be anonymous Auth identities. Role changes take a transaction advisory lock so concurrent requests cannot bypass the audit trail or leave zero administrators.
- Direct writes to `public.user_roles` remain unavailable to all client roles. The first platform administrator is still a trusted operator bootstrap action.

Rollback: `db/rollback/20261222120000_platform_admin_role_management.sql` removes the RPCs and the audit table.

## Browser client and UI

- `src/lib/platform-admin.ts` adds validated, bounded wrappers: `fetchPlatformAdminUsers`, `setPlatformAdminRole` and `fetchPlatformRoleAudit`. Responses with malformed identifiers, unknown actions or an inconsistent guest-admin row are rejected instead of displayed.
- The platform-admin page now renders a bilingual "Users and platform roles" card: search and pagination, account badges, grant/revoke buttons (disabled for guest accounts, the current account and while saving) and the 20 most recent role-audit rows.

## Verification

- Disposable PostgreSQL 17.12: full 24-migration chain, `db/tests/platform-admin-role-management.sql` (listing/search/pagination, grant/revoke idempotency, guest and missing-account rejection, self-revoke refusal, audit rows, direct-write denial, RLS isolation for ordinary/guest/anon callers), updated `security-definer-rpc-review.sql` (19 reviewed functions), updated F22 ACL test including `platform_role_audit`, and full reverse-migration cleanup.
- Local Supabase Auth/PostgREST CI also runs `migration-ledger-alignment.sql` (24 entries) and the new SQL suite.
- Unit tests: `src/lib/platform-admin.test.ts` covers the new client calls and response validation.

## Release gates

This migration has not been applied to hosted Staging or Production. Before enabling it on a hosted project:

1. Apply the migration to Staging through the approved migration mechanism after the preceding 23 migrations.
2. Re-run the new SQL suite and the SECURITY DEFINER review against the hosted project.
3. Verify with real Auth identities that a permanent admin can list users and change roles, while a customer, guest session and non-member are denied.
4. Confirm the audit table returns rows to platform admins only and no client can write to it directly.
5. Production stays on its two-migration baseline until the separate release approval, backup and reconciliation gates are satisfied.
