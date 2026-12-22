# DAWQLY execution roadmap — verified 2026-12-22 after PR #98

## Release decision

**Not ready for public production launch or live customer orders.** The code and Staging schema are materially advanced, but there are no hosted Auth identities, restaurant/catalogue records or accepted browser journeys. Production remains on its original two-migration baseline.

Current main at this verification: 20eefb2792edbb84a2e5d9d428c22f5c27617bc0. PRs #89, #90, #92, #94, #95, #96 and #98 are merged. Main contains 26 ordered migration files. DAWQLY-Staging has 27 hosted migration-ledger entries because its historical ingredient-customisation split was preserved.

## Verified baseline

### Repository and CI

- React 19, TypeScript, TanStack Start/Router, TanStack Query, Vite and Tailwind CSS v4.
- Marketplace, customer account foundation, restaurant workspace, order flows, admin moderation, role management and operational overview are implemented in code.
- Main CI after PR #98, run 51162096984: success.
- Main local Supabase Auth/PostgREST integration after PR #98 (run 51162096787): success on retry after a transient runner port collision.
- Main Cloudflare Worker compatibility dry run 51148225758: success.
- Preview deployment run 51148225903: skipped by the safety guard; no deployment occurred.

### DAWQLY-Staging

- Project ref mpgutfjcfuaudzddkuhw; ACTIVE_HEALTHY; PostgreSQL 17.12.
- 27 migration-ledger entries, including platform_admin_role_management, platform_admin_operational_overview and optimize_platform_role_audit_rls.
- 20 public application tables; RLS enabled on 20/20.
- The dawqly-public-catalog bucket exists with public object URLs, a 5 MiB cap and JPEG/PNG/WebP/AVIF types.
- Zero Auth users, profiles, restaurants, memberships, branches, categories, menu items, orders, order items, role-audit rows and Storage objects.
- PR #95 role-management SQL suite passed on hosted Staging and rolled back all synthetic records.
- PR #96 operational-overview SQL suite passed on hosted Staging and rolled back all synthetic records.
- PR #98 RLS init-plan optimization regression test passed on hosted Staging; the migration was applied as hosted ledger version 20261222202920.
- No critical Supabase issues. The current Advisor scan reports 11 authenticated-callable SECURITY DEFINER warnings covered by the function-level authorization design and SQL review, The RLS init-plan performance warning on platform_role_audit was resolved by PR #98 and its hosted regression test passed. Sixteen unused-index notices are informational until a representative workload exists.

### DAWQLY-Production

- Project ref ryilcsjaeykbtkcdmncr; ACTIVE_HEALTHY; PostgreSQL 17.12.
- Original two migration-ledger entries only.
- No orders/order_items schema or checkout RPCs; no restaurant/customer business data; no catalogue-image or platform-admin role/overview migrations.
- Production was not modified. Do not apply schema, seed, grants, auth settings or feature flags without the separate release approval.

NEXORA remains untouched.

## Phase status

### Phase 0 — product decisions and architecture

**Status: baseline defined.**

- [x] DAWQLY / ذوقلي identity and Arabic-first RTL with English LTR.
- [x] Multi-restaurant marketplace and tenant separation.
- [x] Gaza-first pilot direction.
- [x] Restaurant-managed delivery for the first release.
- [ ] Finalize commercial model, payment policy, hosting domain, support and data-retention policies.

### Phase 1 — marketplace UI and experience

**Status: core code implemented; device acceptance open.**

- [x] Home page, restaurant directory, search, restaurant detail and bilingual routes.
- [x] Loading, error, empty and not-found states for live catalogue reads.
- [x] Ingredient removal and modifier selection UI.
- [x] Cart and delivery/dine-in path UI.
- [x] Responsive foundation and PWA shell.
- [ ] Visual QA on actual Android phones, tablet and desktop; RTL/LTR and weak-network checks.
- [ ] Ensure all production catalogue content and imagery are approved by restaurant owners.

### Phase 2 — Supabase schema, data integrity and security

**Status: repository and Staging migration gates passed; Production remains unreconciled.**

- [x] Core tenant, restaurant, branch, catalogue, modifier, ingredient and currency schema.
- [x] Customer profile and private-address schema.
- [x] Delivery/dine-in orders, order snapshots, status history and idempotency.
- [x] Publication-readiness guard and per-account order rate limit.
- [x] Least-privilege Staging ACL and RLS on every exposed application table.
- [x] Catalogue image Storage bucket and tenant-scoped upload/delete policies in Staging.
- [x] Platform-admin role audit, grant/revoke/list RPCs and aggregate operational overview in Staging.
- [x] SQL tests for PR #95 and #96, the full SECURITY DEFINER function-by-function review, and the PR #98 RLS init-plan regression passed on hosted Staging; synthetic rows rolled back.
- [x] Correct the RLS init-plan performance warning with a forward-only migration and regression test (PR #98; applied and rechecked on Staging).
- [ ] Complete real hosted Auth/JWT/PostgREST acceptance for all roles.
- [ ] Reconcile Production's two-entry baseline, historical grants and migration mapping; run no Production DDL without approval.
- [ ] Complete backup/restore and rollback rehearsal.

### Phase 3 — live catalogue and imagery

**Status: code and Staging schema present; no catalogue data or authenticated upload acceptance.**

- [x] Read-only public catalogue adapter, publication filtering and pagination.
- [x] Tenant-validated restaurant cover and menu-item image paths.
- [x] Staging bucket configured for public catalogue images only.
- [ ] Test hosted Storage API upload, replacement and delete using separate owner, manager, editor and non-member JWTs.
- [ ] Verify public object retrieval while object listing remains denied.
- [ ] Import an approved Staging pilot restaurant with accurate branch, menu, options, prices, hours and delivery zones.
- [ ] Test Arabic search, publication visibility and image rendering in real browser sessions.
- [ ] Obtain owner approval before importing any real production catalogue.

### Phase 4 — Auth, restaurant workspace and platform administration

**Status: code and database foundations implemented; live identity acceptance open.**

- [x] Customer sign-up/sign-in, session handling and profile/address code.
- [x] Guest Auth foundation behind CAPTCHA and default-off feature flags.
- [x] Restaurant Owner/Manager/Editor workspace and role boundaries.
- [x] Platform-admin moderation and publication readiness.
- [x] Platform-admin user listing, role grant/revoke, audit and operations metrics.
- [ ] Trusted owner bootstrap of the first permanent platform administrator in Staging.
- [ ] Verify owner, manager, editor, customer, anonymous guest and non-member permissions with separate hosted Auth identities.
- [ ] Complete browser workflows for restaurant onboarding, staff assignment, catalogue editing and order management.
- [ ] Add operational support and account recovery procedures.

### Phase 5 — cart, checkout and order operations

**Status: SQL and local integration coverage exists; real-user Staging journey open.**

- [x] Restaurant-specific cart, modifier and ingredient-removal snapshots.
- [x] Server-authoritative delivery and dine-in checkout RPCs.
- [x] Price, branch, item, option, delivery-zone and eligibility validation.
- [x] Idempotency, order rate limits and status-transition audit.
- [x] Customer order-history and restaurant order-queue code.
- [ ] Exercise delivery and dine-in checkout using real test Auth sessions on hosted Staging.
- [ ] Verify duplicate/replayed submissions, concurrency, price tampering, refresh/reconnect and cancellation/rejection scenarios.
- [ ] Run the full customer-to-restaurant workflow on a physical Android device and weak connection.
- [ ] Keep production live checkout disabled.

### Phase 6 — platform administration and commercial operations

**Status: core administration foundation implemented; commercial services pending.**

- [x] Restaurant approval/moderation and publication readiness.
- [x] User and central role management with role-change audit trail.
- [x] Aggregate-only operational overview for users, restaurants and orders.
- [ ] Complete real admin browser acceptance after the trusted first-admin bootstrap.
- [ ] Define subscription plans, entitlements, billing and usage metering.
- [ ] Select payment provider and implement authorization, capture, refunds, reconciliation and reporting.
- [ ] Implement notification channels with retries, delivery logs and user consent.
- [ ] Add support tooling, alerting, incident response and backup monitoring.

### Phase 7 — AI assistant and call center

**Status: not implemented as an operational service.**

- [ ] Select phone and WhatsApp providers and define consent, privacy, retention and cost controls.
- [ ] Build restaurant-scoped agent orchestration and retrieval over approved catalogues/policies.
- [ ] Validate price, availability, branch and delivery facts from live database sources.
- [ ] Require explicit customer confirmation before order submission.
- [ ] Add webhook authentication, replay protection, rate limits and human escalation.
- [ ] Run safety, privacy, hallucination and operational handoff tests.

### Phase 8 — 3D/AR, pilot and scale

**Status: not started.**

- [ ] Define the 3D/AR viewer, asset format, device support and fallback experience.
- [ ] Produce approved 3D assets for a small set of pilot items.
- [ ] Build a lightweight mobile-first viewer without slowing normal catalogue/checkout.
- [ ] Deploy a demo-only Cloudflare Preview after configuring secure GitHub credentials and deliberate opt-in.
- [ ] Complete security, accessibility, performance and weak-network QA.
- [ ] Recruit a small Gaza pilot with participating restaurants' written approval.
- [ ] Measure order completion, rejection/cancellation, catalogue accuracy, support load and uptime before scale-up.
- [ ] Consider native Android/iOS apps only after a successful pilot demonstrates need.

## Hosting state

- Cloudflare account inventory shows no DAWQLY Pages project and no DAWQLY Worker. The only listed Worker, bybit-bridge, is unrelated and was not touched.
- Vercel has no project linked to this repository.
- Lovable is synced to the current main commit but is unpublished and currently needs attention because the workspace is out of credits.
- The main Preview deployment workflow remains gated and was skipped. A successful Worker dry run is not a deployment.

## Immediate next sequence

1. Complete Staging Auth setup and trusted first-admin bootstrap.
2. Create separate Staging identities for owner, manager, editor, customer and non-member; complete real JWT/PostgREST/Storage/browser permission tests.
3. Complete hosted catalogue image upload/replace/delete and cross-tenant isolation acceptance with those identities.
4. Complete the end-to-end Delivery/Dine-in browser journey with one owner-approved pilot restaurant.
5. Deploy guarded Cloudflare Preview only after the token/account ID are stored in GitHub secure settings.
6. Complete Production mapping, privilege reconciliation and backup/restore rehearsal; request explicit owner approval before any Production change.
7. Run a limited pilot; only then plan advanced AI, payments, notifications, 3D/AR and native applications.

**PWA limitation:** the service worker caches the static shell and offline fallback only. It does not store private records or support offline ordering/synchronization.

**Safety rule:** never expose service-role credentials or privileged secrets in VITE_* variables, source code, logs or chat. Never treat Demo mode as live data.
