# DAWQLY verified project state — 24 December 2026 after PR #134

## Executive decision

**The current codebase has a broad, continuously tested marketplace UI and backend foundation, but DAWQLY is not publicly deployed and is not ready for real customer orders or Production.** The current main build is green; the remaining blockers are hosted browser acceptance, real merchant/customer onboarding, a working Preview deployment connection, human security sign-off and the Production schema/ACL release plan.

Repository: ppomp179-ui/dawqly-marketplace-foundation  
Verified main commit: 92e782a18dc6bbd416b59baacd71de04966a7ed4  
Latest merged PR: #134.

## Latest merged implementation and test work

PRs #104–#106 previously merged the secure marketplace database foundation, typed browser APIs, and customer/restaurant/platform-admin UI. PR #108 receipt-upload hardening is included in that foundation chain. PRs #109/#110 cover the eight declared routes and 404 fallback; PR #112 verifies footer links and section anchors.

The latest interaction-hardening work is merged:

- PR #120 and #121: SSR render checks for all eight routes; rendered links must have usable href values and same-origin paths must resolve to declared routes.
- PR #122: refreshed the verified-state documentation and corrected historical merge-state wording.
- PR #123 and #124: all rendered buttons, links and visible form controls are checked for accessible names; initial route output must not expose disabled buttons.
- PR #125: SearchForm interaction tests verify search text is trimmed and submitted by the visible button.
- PR #126: menu customizer interaction tests open the dialog, toggle a real sample modifier, save the selection and verify the correct local cart draft.
- PR #127: cart interaction tests verify quantity increase/decrease, line removal and clear-cart update both the UI and localStorage.
- PR #129: restaurant order-queue tests cover Delivery acceptance, Dine-in served/completed transition, refresh after success, and safe handling of rejected transitions.
- PR #130: platform-admin publication tests cover successful publication/refresh and rejected publication without changing the prior state.
- PR #131: restaurant service-settings tests cover business-hours editing, delivery-zone publication, canceling a pending deletion, and confirming a deletion with workspace refresh.
- PR #132: restaurant-workspace tests cover branch creation with a supported Gaza governorate, branch-service-area validation, category creation, menu-item creation and availability toggle. The tests exposed and the implementation fixed an HTML required-validation conflict that previously prevented the custom branch-service-area error from rendering.
- PR #133: workspace tests cover editing and publishing branches, categories and menu items, and verify that an item cannot be published while its restaurant or category remains unpublished.
- PR #134: account-dialog tests cover sign-in, sign-up/email-confirmation messaging, safe authentication errors and sign-out.

### Latest CI evidence

Post-merge main CI: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501112  
Post-merge Cloudflare compatibility dry-run: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501053  
Preview workflow after PR #134: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501108

Main CI passed **51 test files and 377 tests**. Dependency audit reported no known vulnerabilities across 517 packages. TypeScript, lint, formatting, build and Vitest all passed. Cloudflare compatibility dry-run passed. The Preview deployment job was **skipped**, so this is not evidence of a deployed website.

These are a mix of component-level tests with mocked APIs, SSR checks and disposable/rollback-only SQL tests. They prove important UI and application behavior, but do not replace click-by-click acceptance in a real browser against hosted Auth, Storage and a deployed Preview.

## Current application behavior

### Implemented in code and covered by automated tests

- Arabic-first bilingual customer discovery and restaurant-detail routes.
- Demo-only sample catalogue and local cart draft, clearly separate from submitted orders.
- Live catalogue adapter and explicit loading, error, empty and not-found states behind environment gates.
- Menu customization and modifier selection.
- Cart quantity changes, removal and clearing.
- Secure server-authoritative Delivery and Dine-in order RPC foundation, idempotency and order lifecycle.
- Customer Auth client integration for email sign-in, sign-up, session restoration/refresh and sign-out behind Auth configuration.
- Restaurant workspace foundations for branch, category, menu-item, availability, business-hours and delivery-zone operations.
- Restaurant order queue with separate Delivery/Dine-in transitions and protected status-audit behavior.
- Platform-admin restaurant publication and role-management foundations.
- Tenant-scoped catalogue-image upload/rendering foundation.
- Manual bank/e-wallet transfer foundation and review UI, independently feature-gated.
- PWA app-shell/offline fallback.

### Not yet accepted as live operations

- Hosted Auth/JWT browser acceptance with separate synthetic customer, restaurant owner/manager/editor and platform-admin identities.
- Verified real restaurant onboarding, ownership, branch, menu, prices, hours, service area and delivery zones.
- Real browser/mobile testing of all customer, restaurant and admin interactions on a deployed Preview.
- Authenticated catalogue-image upload, replacement, deletion, retrieval, signed URL expiry and cross-tenant browser/Storage rejection.
- End-to-end live checkout, customer order history, restaurant order processing, payment destination review and transfer reconciliation.
- Production schema reconciliation and least-privilege ACL rollout, backup/restore rehearsal and release approval.

### Not delivered as operational services

- 3D/AR menu viewer.
- AI phone/WhatsApp call center or voice-ordering agent.
- Payment gateway authorization, capture, refund or automatic settlement.
- Subscription billing.
- Courier dispatch, GPS tracking or live delivery map.
- Table/seat QR and waiter/session management.
- Automated customer/restaurant notifications.
- Offline order placement and order synchronization.

## Hosted DAWQLY-Staging

Project ref: mpgutfjcfuaudzddkuhw  
Status: ACTIVE_HEALTHY, PostgreSQL 17.12.

- 32 hosted migration-ledger entries.
- 22 of 22 public application tables have RLS enabled.
- Branch service-area check supports North Gaza, Gaza, Deir al-Balah, Khan Yunis and Rafah. The published-branch guard remains in place.
- Catalogue image schema/bucket foundation and the three manual-transfer migrations are installed on Staging only.
- Latest verified inventory: 14 currency reference rows; zero Auth users, restaurants, memberships, branches, categories, menu items, orders, restaurant payment methods, payment submissions and catalogue/payment evidence objects.
- No real merchant/customer data or approved payment destination exists.
- Supabase Advisor reports 11 authenticated-callable SECURITY DEFINER warnings for documented RPC entrypoints. The 20-routine function-by-function review SQL passed directly on Staging in a transaction ending with ROLLBACK, including negative authorization/tenant-boundary cases. The warnings remain visible for human exception/security sign-off; they are not suppressed. The latest critical-severity issue query returned no critical findings.

## Hosted DAWQLY-Production

Project ref: ryilcsjaeykbtkcdmncr  
Status: ACTIVE_HEALTHY, PostgreSQL 17.12.

- Production remains unchanged on its original two migration entries.
- The original 16 public tables have RLS enabled.
- Production does not have the orders/order-items schema, the five-governorate service-area column, payment tables or catalogue image storage.
- Business-data inventory remains empty.
- Historical client-role grants are broader than the intended least-privilege matrix, including TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN. RLS does not protect against TRUNCATE. This remains a release blocker.
- No Production migrations, grants, seed data, Auth settings, feature flags or secrets were changed.

## Hosting and deployment verification

- Cloudflare is the intended hosting target. The connected account lists only the unrelated `bybit-bridge` Worker; no DAWQLY Worker, Preview Worker, Pages project or custom domain is deployed.
- The GitHub Actions Cloudflare Preview workflow is present and gated, but its deploy job was skipped after PR #134. No public site was published.
- A direct attempt to create/update the Cloudflare Workers Builds GitHub repository connection returned HTTP 404 indicating the Cloudflare account is not connected to the GitHub provider repository.
- The connected Vercel Hobby team has other linked projects, but its Git integration did not recognize this repository; creating a linked DAWQLY project was rejected with a repository-not-found response. No Vercel project or deployment was created.
- Cloudflare API-token creation is not available through the connected OAuth scopes. A least-privilege token must be created through the Cloudflare account UI and stored only as the GitHub Actions repository secret `CLOUDFLARE_API_TOKEN`; `CLOUDFLARE_ACCOUNT_ID` must be stored as a repository variable. Then run the guarded Preview workflow manually with `deploy_preview=true`.
- Never paste deployment tokens into chat, source code, browser variables or committed files.

## Release sequence

1. Resolve the Cloudflare/GitHub repository connection and securely configure the least-privilege Preview credentials. Publish only the demo-mode Preview Worker.
2. Run browser/mobile acceptance against Preview and hosted Staging using synthetic identities and a synthetic test restaurant.
3. Test all route interactions, Auth sign-in/sign-up/sign-out/session refresh, tenant-scoped menu editing/publication, image Storage upload/download/delete, signed URL expiry, cart revalidation, Delivery/Dine-in checkout, price-tampering rejection, idempotency and order lifecycle.
4. Complete human exception/security sign-off for the 11 Advisor warnings and verify the intended production ACL matrix.
5. Reconcile the entire Production migration history and historical ACL baseline as one ordered plan; rehearse backup/restore/rollback and obtain explicit release approval.
6. Load real restaurant data only after the restaurant owner confirms ownership, branch, menu, prices, hours, service area and delivery zones.
7. Keep 3D/AR, AI call center, payment provider, subscriptions, courier dispatch and notification services as separate product phases.

## Strict release boundary

Do not call DAWQLY live, publicly deployed or ready for real customer orders. Do not enable checkout, guest checkout or transfer-payment flags simply because their code or database schema exists. Do not apply migrations or permissions changes to Production as part of routine development. Real restaurant data must be supplied and approved by each restaurant owner. Demo content must remain clearly fictional.

This report supersedes the historical after-PR-121 snapshot for the repository state verified on 24 December 2026.
