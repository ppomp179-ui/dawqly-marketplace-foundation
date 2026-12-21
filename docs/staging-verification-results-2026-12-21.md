# DAWQLY Staging Verification Results — 2026-12-21

## Scope and safety

- Baseline: `main` at `712c890f55134ca8300d37484da32ec63cbdd167` when inspected.
- Staging Supabase project: `mpgutfjcfuaudzddkuhw` (`DAWQLY-Staging`).
- Production Supabase project was queried read-only only. No Production DDL, data writes, migration application, or deploy occurred.
- The SQL verification scripts below contain synthetic test records and end in `ROLLBACK` where applicable. They were executed against Staging only.

## Staging inventory

Read-only catalog queries confirmed:

- 19 public base tables; RLS enabled on all 19.
- 15 migration ledger entries, through `20261221160000_dine_in_order_support`.
- `orders` and `order_items` exist.
- Delivery and dine-in RPCs exist: `submit_order`, `submit_dine_in_order`; order status transition RPC exists.
- `restaurants`, `branches`, `menu_items`, and `auth.users` had zero rows at inspection time.
- No Edge Functions are registered in this project.

## SQL checks executed against Staging

All seven of these scripts returned their explicit PASS result:

1. `db/tests/secure-checkout-ci-smoke.sql`
2. `db/tests/secure-checkout-ci-integration.sql`
3. `db/tests/secure-checkout-ci-negative.sql`
4. `db/tests/secure-checkout-ci-acl-hardening.sql`
5. `db/tests/anonymous-auth-privilege-boundary.sql`
6. `db/tests/customer-addresses-rls.sql`
7. `db/tests/dine-in-order-support.sql`

Additional existing checks executed and passed:

8. `db/tests/secure-checkout-ci-definer-rpc.sql`
9. `db/tests/secure-checkout-ci-function-acl.sql`
10. `db/tests/secure-checkout-ci-order-indexes.sql`
11. `db/tests/secure-checkout-ci-policy-consolidation.sql`

These exercise schema/RPC metadata, multi-tenant RLS, checkout validation and rejection paths, direct-write restrictions, SECURITY DEFINER boundaries, fixed search_path, anonymous Auth privilege boundary, customer-address ownership, dine-in eligibility and lifecycle, and order FK indexes/read policies.

## Security Advisor observations

The live Staging Security Advisor currently reports five warnings for authenticated EXECUTE on SECURITY DEFINER functions:

- `create_restaurant`
- `set_restaurant_member`
- `submit_order`
- `submit_dine_in_order`
- `transition_order_status`

This warning is not proof of a vulnerability. Each function has an empty fixed search_path and validates caller identity/tenant role or checkout inputs. The existing disposable-DB RPC boundary tests passed on Staging. Do not suppress these warnings without documenting the deliberate RPC exposure and verifying the negative tests. The Advisor warning itself remains present.

## Deployment verification

- Vercel deployment lookup for this Git repository on `main` returned: no linked Vercel project / no deployment.
- Cloudflare account inventory returned no Pages projects and no DAWQLY Worker. One unrelated Worker (`bybit-bridge`) exists; do not repurpose it for this marketplace.
- Lovable status in the project blueprint was `is_published=false`, agent `needs_attention` due to exhausted credits; its preview URL is not a public production release.

## Remaining release gates

1. Run browser/client build and automated frontend tests on the exact commit intended for release; review any CI failures and dependency/security audit.
2. Verify Supabase Auth using real disposable test identities and JWT/PostgREST requests, not only SQL role simulation. Include email/phone verification behavior, anonymous session upgrade, logout/session expiry, and customer-owned order/address reads.
3. Test hosted concurrent idempotent checkout against Staging with multiple actual HTTP/RPC requests; CI local concurrency alone does not establish hosted behavior.
4. Populate Staging with approved synthetic restaurant, branch, category, menu, modifier, delivery-zone and dine-in fixture data, then validate the UI catalog, cart, checkout, restaurant dashboard, and order views end-to-end.
5. Verify CAPTCHA/Turnstile and public signup/rate limits in the browser and server.
6. Choose one deployment target (Cloudflare Pages/Workers, Vercel, or Lovable), connect the repo, set safe environment variables, deploy preview, and verify HTTPS/mobile/PWA and runtime logs.
7. Build the missing platform-admin onboarding/moderation, notification integration, payments, AI call-center/agent and 3D/AR features as separately scoped milestones. These are not proven implemented or production-ready.
8. Production remains read-only until Staging acceptance, backup/restore rehearsal, migration parity, owner approval, and a rollback plan are documented.

## Conclusion

Staging has a substantial, migrated Supabase foundation and the selected SQL security/integration scripts passed on the hosted test database. This is not a launch-ready marketplace yet: Staging has no restaurant/auth fixture data, live Auth/browser E2E and hosted concurrency remain unverified, and no public DAWQLY deployment was found. Production has not been modified.
