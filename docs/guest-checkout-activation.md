# DAWQLY Guest Checkout Activation

Guest checkout uses Supabase Anonymous Auth. It does not use the public `anon` database role for order creation; Supabase creates a temporary Auth user whose JWT has `is_anonymous: true` and uses the `authenticated` Postgres role.

## Application environment

Keep these defaults in every environment until the Supabase project has been configured and verified:

```dotenv
VITE_DAWQLY_AUTH_MODE=live
VITE_DAWQLY_LIVE_CHECKOUT=false
VITE_DAWQLY_GUEST_CHECKOUT=false
VITE_DAWQLY_TURNSTILE_SITE_KEY=
```

The Turnstile site key is public and may be exposed in the browser. The Turnstile secret key must only be entered into Supabase Auth's CAPTCHA settings and must never be placed in a `VITE_*` environment variable, repository secret exposed to the frontend, or browser code.

## Supabase Auth prerequisites

For the hosted project that will serve the website:

1. Enable Anonymous Sign-Ins in Authentication > Providers.
2. Enable CAPTCHA protection in Authentication > Protection and select Cloudflare Turnstile.
3. Enter the Turnstile secret key in Supabase Auth settings.
4. Use the matching public Turnstile site key in the website environment.
5. Restrict the Turnstile widget to the actual site hostnames.
6. Keep sign-in rate limits and abuse protection enabled.

Do not enable the application guest flag until both Supabase settings and the Turnstile widget have been tested against the same environment. The current Staging UI will not create anonymous accounts until its own Auth project settings are configured.

## Authorization model

- Anonymous users can submit an order through the same server-side `submit_order` RPC used by signed-in customers.
- Customer order reads remain scoped to `auth.uid()`.
- Anonymous users cannot create restaurants, add/remove/change restaurant memberships, or transition restaurant order status.
- A permanent restaurant owner cannot add an anonymous Auth user as a restaurant member.
- Browser code never calculates or submits trusted prices, totals, delivery fees, or permissions.

## Guest-session limitations

A guest session is temporary and stored in tab-scoped browser session storage. A guest may lose access to their order history after signing out, clearing browser data, closing the browser session, or switching devices. There is not yet a verified guest-to-permanent-account conversion or order-transfer flow. Do not promise that guest orders can be recovered after the guest session is lost.

## Current state

The feature code and SQL authorization regression tests are present. Staging and disposable CI tests verify the guest permission boundary and secure guest order submission. Guest Auth remains default-off until CAPTCHA and Anonymous Sign-In settings are configured on the hosted Staging Supabase project. Production remains untouched and must not have live checkout enabled until its migration history and ACLs are reconciled and reviewed.
