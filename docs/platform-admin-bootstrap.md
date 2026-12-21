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

## Current rollout state

This migration and its automated tests are applied to the Staging validation workflow
only. Production must remain unchanged until the complete product passes the release
checklist and the owner explicitly approves a production migration.
