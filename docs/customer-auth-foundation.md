# Customer Auth foundation

**Status:** implemented in application code; feature remains opt-in and is not enabled on Production.

## Runtime gate

Customer account UI is enabled only when all of these are true:

- `VITE_DAWQLY_AUTH_MODE=live`
- `VITE_SUPABASE_URL` points to the project's HTTPS `*.supabase.co` origin (loopback HTTP is accepted in development only).
- `VITE_SUPABASE_PUBLISHABLE_KEY` is a Supabase publishable key or a legacy anon JWT.

The browser rejects service-role JWTs and `sb_secret_` keys. Never set a privileged credential in a `VITE_*` variable.

## Session handling

- Access and refresh tokens are stored in `sessionStorage`, scoped to the current browser tab; the app does not persist credentials across browser restarts.
- Refresh occurs when an active tab regains focus/visibility and the access token is near expiry.
- Logout clears local session state even when the remote logout request cannot be reached.
- No order, restaurant, admin, payment or delivery permissions are inferred from the client-side session. All future protected data/actions must still be authorized by RLS or server-side RPCs.

## Registration and profiles

Supabase email/password Auth handles registration and login. When email confirmation is required, the UI explicitly asks the customer to confirm before signing in. A database trigger creates the default `public.profiles` row for each new `auth.users` identity. It does not assign a platform or restaurant role.

The trigger migration is included in repository staging workflows, but is not applied to Production. The migration ledger still requires reconciliation before any Production migration.

## Verification

- Unit tests mock the Auth HTTP API and browser storage.
- Disposable PostgreSQL staging verifies the profile trigger.
- Local Supabase Auth/PostgREST HTTP integration verifies that a real GoTrue signup automatically receives a profile.
- This is not hosted staging verification or Production activation.
