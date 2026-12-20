# Customer accounts, profiles and addresses

**Status:** implemented in application code and disposable/local tests; feature remains opt-in and is not enabled on Production.

## Runtime gate

Customer account UI is enabled only when all of these are true:

- `VITE_DAWQLY_AUTH_MODE=live`
- `VITE_SUPABASE_URL` points to the project's HTTPS `*.supabase.co` origin (loopback HTTP is accepted in development only).
- `VITE_SUPABASE_PUBLISHABLE_KEY` is a Supabase publishable key or a legacy anon JWT.

The browser rejects service-role JWTs and `sb_secret_` keys. Never set a privileged credential in a `VITE_*` variable.

## Session handling

- Access and refresh tokens are stored in `sessionStorage`, scoped to the current browser tab; credentials are not persisted across browser restarts.
- Refresh occurs when an active tab regains focus/visibility and the access token is near expiry.
- Logout clears local session state even when the remote logout request cannot be reached.
- The account panel receives only the current access token and public project configuration; the refresh token is not passed to address/profile request functions.
- No order, restaurant or admin permissions are inferred from the client-side session. Protected writes remain subject to database RLS or server-side RPCs.

## Profiles

Supabase email/password Auth handles registration and login. When email confirmation is required, the UI explicitly asks the customer to confirm before signing in. A database trigger creates the default `public.profiles` row for each new `auth.users` identity and backfills existing identities. It does not assign a platform or restaurant role.

The customer can update only their own display name and preferred locale through PostgREST; the `user_id` is not sent in the update body, and RLS enforces ownership.

## Delivery addresses

The `public.customer_addresses` table is private to its owner:

- RLS predicates bind SELECT/INSERT/UPDATE/DELETE to `auth.uid()`.
- `anon` receives no table privileges; `authenticated` receives only CRUD privileges without structural rights.
- The database validates field lengths and phone shape, and makes address id/owner immutable on updates.
- A partial unique index guarantees at most one default address per customer.
- `set_default_customer_address(uuid)` is a SECURITY INVOKER RPC that locks the customer's profile row and switches/clears the default in one transaction. The client cannot send a different owner id to that function.

The account dialog supports profile editing and address create/read/update/delete, setting a default address, and automatically selecting the first saved address as default. Address data is not cached by the service worker.

## Verification and rollout

- Unit tests cover the Auth HTTP client and the customer account PostgREST adapter.
- Disposable PostgreSQL tests cover address RLS, cross-customer access denial, immutable ownership, default uniqueness and the RPC.
- Local Supabase HTTP integration tests use real GoTrue-created users/JWTs and PostgREST to verify address CRUD and cross-customer denial.
- CI applies and rolls back the address migration in the full disposable migration chain.
- These tests are not hosted staging verification or Production activation. The Auth and address migrations remain unapplied to Production until the exact Production ledger/schema is reconciled and a hosted staging/backup/rollback plan is approved.


## Read-only order history

Customer order history is separately disabled by default and requires `VITE_DAWQLY_ORDER_HISTORY_MODE=live`. When enabled with a signed-in customer, the account panel reads only orders where `customer_id` matches the current Auth identity, then reads the corresponding immutable item snapshots and currency precision. Numeric values are kept as decimal strings and formatted using the currency's declared minor units. Returned records are validated again in the client before rendering.

This feature only reads existing orders. It does not create, cancel or modify orders, and it does not enable checkout. The connected Production database currently has no `orders` or `order_items` tables; keep this flag disabled until the secure order migration chain is applied and verified on hosted Staging. The demo cart remains a browser-local draft.
