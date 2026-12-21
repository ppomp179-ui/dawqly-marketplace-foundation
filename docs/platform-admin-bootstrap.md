# DAWQLY Platform Administrator Bootstrap

## Security model

- The platform-admin role is stored in `public.user_roles`.
- Authenticated users can read only their own role row through RLS.
- Browser clients have no INSERT, UPDATE, or DELETE permission on `user_roles`.
- The `admin_list_restaurants` and `admin_set_restaurant_publication` RPCs re-check
  `dawqly_private.is_platform_admin()` on every call.
- The browser uses only the Supabase publishable key and the signed-in user's access
  token. Never place a service-role key in browser variables or frontend code.
- Publication changes are recorded by the existing `restaurants_audit` trigger and
  can be reviewed in `public.audit_events`.

## One-time trusted bootstrap

The platform-admin role is intentionally not self-service. To appoint the first
platform administrator:

1. The trusted project owner creates or verifies the intended user through Supabase Auth.
2. Retrieve that exact user's UUID from the Auth user record.
3. In a trusted SQL editor session with owner-level privileges (never from the public
   website), run:

```sql
INSERT INTO public.user_roles (user_id, role)
VALUES ('<AUTH_USER_UUID>', 'admin')
ON CONFLICT DO NOTHING;
```

4. Ask the administrator to sign out and sign in again, then open `/platform-admin`.
5. Confirm that the account can list restaurants and that a normal customer account
   receives a permission denial.

Do not expose this SQL through a frontend RPC, Edge Function callable by ordinary users,
onboarding form, or service-role browser key. Do not insert an admin role until the
account owner has explicitly identified and approved the intended Auth user.

## Publication gate

The moderation RPC refuses to publish a restaurant unless it has:

- At least one published branch.
- At least one published menu category.
- At least one published, available menu item belonging to a published category.

The admin can unpublish a restaurant at any time. This operation updates only the
publication flag; it does not delete restaurant, menu, or order data.

## Publication readiness shown in the control center

Migration `20261221210000_platform_admin_publication_readiness_metrics.sql` extends the
admin-only `admin_list_restaurants` RPC with database-derived counts for:

- Published branches.
- Published menu categories.
- Published and available menu items that belong to a published category.

The response also includes `can_publish`, which is true only when all three counts
are greater than zero. The control center displays the counts and blocks the Publish
button in the UI when the restaurant is incomplete. The browser validates the shape
and consistency of the metrics before rendering them.

This is a usability aid, not an authorization boundary. The publication RPC and the
deferred database readiness triggers still perform the authoritative checks during
the write transaction. Direct PostgREST table updates and concurrent child-record
changes cannot bypass the database guard.

The disposable PostgreSQL workflow applies migration 21, tests complete and
incomplete restaurant metrics, publication permissions and audit behavior, then
rolls migration 21 back before the lower-level publication guard migrations. The
local Supabase HTTP workflow includes the migration in its clean reset and verifies
the admin RPC through a real authenticated session.


## Current rollout state

This migration and its automated tests are applied to the Staging validation workflow
only. Production must remain unchanged until the complete product passes the release
checklist and the owner explicitly approves a production migration.
