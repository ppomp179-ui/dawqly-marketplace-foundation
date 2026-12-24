# DAWQLY verified project state — 24 December 2026 after PR #121

## Executive decision

**The codebase is substantially implemented and CI-tested, but DAWQLY is not production-ready and is not publicly deployed.** Do not enable live checkout, guest checkout, transfer payment or real restaurant operations yet.

Repository: ppomp179-ui/dawqly-marketplace-foundation  
Verified main commit: ff81199c4071a929a2e05df97fda730dd02ceac4  
Previous application baseline: PR #118 at 307af8c43f9e6ee12441f877280bfe04762e40f3.

## Work merged and verified

- PR #116: all five official Gaza Strip governorates are supported for branch-level discovery: North Gaza, Gaza, Deir al-Balah, Khan Yunis and Rafah. The migration is installed on Staging only.
- PR #117: corrected the synthetic checkout/catalogue-price concurrency test so its lock wait stays below the authenticated PostgREST statement timeout.
- PR #118: replaced an unavailable restaurant-partner onboarding button with an accessible status message and added regression coverage.
- PR #120: added server-rendered route smoke tests for all eight declared routes through the actual root route and layout.
- PR #121: expanded SSR route tests to inspect rendered anchors, reject missing/empty href values and ensure every same-origin internal link resolves to a declared route instead of the 404 boundary.

PR #120 post-merge main CI: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51628052450  
PR #120 post-merge Cloudflare dry-run: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51628052495  
PR #121 CI before merge: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51630158333  
PR #121 Cloudflare dry-run before merge: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51630158309

The verified CI run after PR #120 passed 45 test files and 343 tests, including dependency audit, build, TypeScript, lint and formatting. PR #121 also passed the full 45-file / 343-test suite after the rendered-link assertions were added. These tests validate SSR rendering and route targets; they do not replace real browser clicks, mobile testing or hosted Auth acceptance.

Pull requests #120 and #121 are merged into main. PR #121 merge commit: ff81199c4071a929a2e05df97fda730dd02ceac4.

## Hosted DAWQLY-Staging

Project: mpgutfjcfuaudzddkuhw  
Status: ACTIVE_HEALTHY, PostgreSQL 17.12.

- 32 hosted migration-ledger entries.
- 22 of 22 public application tables have RLS enabled.
- Branch service-area constraint accepts the five official governorates.
- Three manual-transfer migrations and catalogue-image schema/storage foundation are installed on Staging only.
- Latest read-only inventory: zero Auth users, restaurants, restaurant memberships, branches, categories, menu items, orders, restaurant payment methods, payment submissions and stored catalogue/payment evidence objects. The 14 currency reference rows remain.
- No approved restaurant, branch, menu, customer or merchant payment destination is present.

### Hosted SECURITY DEFINER review

The file db/tests/security-definer-rpc-review.sql was executed directly against Staging on 24 December in one transaction ending with ROLLBACK. It returned:

SECURITY DEFINER function-by-function review checks passed

The review asserts invariants for 20 application SECURITY DEFINER routines, including an empty search_path, non-client ownership, no PUBLIC or anon execution, and the documented authenticated-callable allowlist. Negative cases cover missing JWT subject, anonymous Auth identity, customer/editor/owner access and cross-tenant access. The test leaves no synthetic data behind.

Supabase Advisor still reports 11 authenticated-callable SECURITY DEFINER warnings. These are documented API entrypoints and the dedicated authorization suite passed, but the warnings remain visible and require final human exception/security sign-off. They were not suppressed. The latest critical-severity Advisor query returned no critical findings.

## Hosted DAWQLY-Production

Project: ryilcsjaeykbtkcdmncr  
Status: ACTIVE_HEALTHY, PostgreSQL 17.12.

- Production remains unchanged on its original two migration entries.
- Sixteen public tables were previously verified with RLS enabled.
- Latest read-only inventory shows zero Auth users, restaurants, memberships and branches.
- The public orders table and restaurant_payment_methods table do not exist in Production.
- Production still requires ordered schema reconciliation and least-privilege ACL rollout. Its historical client-role table grants remain a release blocker; RLS does not protect TRUNCATE.
- No Production migrations, data, grants, Auth settings, secrets or feature flags were changed.

## Hosting and deployment

- Cloudflare is still the intended hosting target. The connected Cloudflare account lists only the unrelated bybit-bridge Worker. No DAWQLY Worker, Preview Worker, Pages project or DAWQLY custom domain is deployed.
- Cloudflare dry-run proves bundle compatibility only; it is not a deployment.
- The Preview workflow requires a least-privilege CLOUDFLARE_API_TOKEN GitHub Actions secret, CLOUDFLARE_ACCOUNT_ID repository variable and explicit deployment opt-in. The connected Cloudflare OAuth session cannot create API tokens. Do not paste tokens into chat or commit them.
- Read-only Vercel lookups returned zero projects and zero deployment records for this repository.
- No public DAWQLY deployment has been performed.

## Implemented foundations versus live operation

Implemented in the repository, with independent safety gates:

- Arabic-first bilingual marketplace pages and restaurant discovery.
- Fictional demo restaurants and a browser-local cart that never creates real orders.
- Supabase public catalogue adapter.
- Customer account and profile foundation.
- Restaurant workspace for branches, categories, menu, modifiers/ingredients, hours and delivery zones.
- Secure Delivery and Dine-in order RPCs, server-side pricing checks, idempotency and order lifecycle.
- Customer order history and restaurant order queue.
- Platform-admin moderation and role-management foundation.
- Catalogue image storage and manual bank/e-wallet transfer foundation.

Still gated or unaccepted:

- Hosted Auth and JWT browser flows with separate real test identities.
- Actual merchant onboarding and verified restaurant-owned catalogue content.
- Authenticated catalogue-image upload, deletion, signed URL, expiry and cross-tenant browser tests.
- End-to-end customer checkout, restaurant status updates and transfer review in a deployed Preview.
- Live checkout, guest checkout, order history, restaurant operations and payment flags.
- Production migration/ACL reconciliation, backup/restore rehearsal and release approval.

Not delivered as operational services:

- 3D/AR menu viewer.
- AI phone/WhatsApp call center or voice-ordering agent.
- Payment gateway authorization, capture, refund or automatic settlement.
- Subscription billing.
- Courier dispatch, GPS tracking or live delivery map.
- Table/seat QR and waiter/session management.
- Automated customer/restaurant notifications.
- Offline order queue and synchronization.

## Remaining release sequence

1. Configure the least-privilege Cloudflare Worker deployment token securely in GitHub Actions and manually deploy only the demo Preview.
2. Run browser and mobile acceptance against Preview and hosted Staging with synthetic identities and a synthetic test restaurant.
3. Test all route interactions, login/logout/refresh, tenant-scoped menu edits, image upload/download, signed URL expiry, cart revalidation, Delivery/Dine-in, price-tampering rejection, idempotency and order state transitions.
4. Complete human security sign-off for the 11 Advisor warnings and verify the intended production ACL matrix.
5. Reconcile the entire Production migration history, rehearse backup/restore and rollback, and obtain explicit Production release approval.
6. Load only verified merchant data after restaurant ownership, branch, menu, prices, hours, service area and delivery zones are approved.
7. Keep future 3D/AR, AI call-center, payment-provider, dispatch and notification work as separate milestones after the core marketplace pilot is stable.

## Strict safety boundary

Do not claim DAWQLY is live, publicly deployed or ready for real customer orders. Do not enable feature flags or apply migrations to Production as part of routine development. Never expose Supabase service-role secrets in browser variables or chat. Demo content must remain clearly fictional; real restaurant data must be supplied and approved by the restaurant owner.
