# DAWQLY Marketplace

> **Verified 2026-12-22 after PR #98 and hosted Staging rollout.** Current main at this update: 91abc3c3557e623bd8d6cbc5c1e18ff18b3ebc6a. PRs #89, #90, #92, #94, #95, #96, #98 and #101 are merged. The repository contains 26 ordered migration files. DAWQLY-Staging now has 27 migration-ledger entries (the additional historical entry is preserved) and all 26 repository migrations are represented. Platform-admin role/operations and RLS init-plan optimization migrations were applied to Staging and their SQL regression tests passed. Production remains on its original two migration entries and was not changed. The application is **not ready for public launch or live customer orders**.

DAWQLY (ذوقلي) is an Arabic-first, bilingual, multi-restaurant marketplace foundation for Gaza, Palestine. It uses React 19, TypeScript, TanStack Start/Router, TanStack Query, Vite and Tailwind CSS v4, with Supabase PostgreSQL/Auth/Storage for hosted data and identity.

## Product model

A customer can discover restaurants, browse menus, customize ingredients and modifiers, add items to a restaurant-specific cart, and choose delivery or dine-in where the branch supports it. Each restaurant is a separate tenant with its own branches, menu, staff and order operations. Restaurants remain responsible for delivery in the initial release. The platform administers onboarding and marketplace-wide operations.

## Current application implementation

Demo mode remains the default and must not be mistaken for live data. Implemented code includes:

- Demo marketplace with fictional sample restaurants/menu fixtures and a browser-local cart draft; it does not create real orders.
- Public live catalogue reader for published restaurant and menu records, with pagination, response validation, and explicit loading/error/empty/not-found states. A failed live query does not silently fall back to demo fixtures.
- Customer sign-up/sign-in, email confirmation handling, tab-scoped session restore/refresh and logout, gated by environment configuration.
- CAPTCHA-protected Supabase Anonymous Auth foundation for guest checkout, gated by default-off flags and a public Turnstile site key.
- Customer profile and private saved-address CRUD with ownership policies.
- Read-only customer order history and order/item snapshots.
- Live cart UI with separate delivery and dine-in secure RPC paths. The server derives prices and totals; the client does not set the authoritative amount. Client-side phone validation accepts spaced international formats and is covered by PR #101. Live order submission remains disabled until every release gate is accepted.
- Restaurant workspace for branches, menu categories/items, ingredients, modifier groups/options, business hours, delivery zones, dine-in settings, role-gated order queue and status audit.
- Platform-admin restaurant moderation, publication-readiness metrics, user/role management with an audit trail, and an aggregate-only operations overview.
- Tenant-scoped restaurant cover and menu-item image upload/rendering. The public catalogue bucket is only for deliberately public food/catalogue imagery.

The presence of code or a route does not prove a hosted account can use it. Authenticated browser acceptance and owner-approved data are still required. Treat this status as a dated verification snapshot; re-check live release gates before operational use. Repository Markdown formatting is checked by Prettier in CI.

## Verified hosted state — 2026-12-22

### DAWQLY-Staging

Project ref: mpgutfjcfuaudzddkuhw. Region eu-west-1. PostgreSQL 17.12. Status ACTIVE_HEALTHY.

- Hosted migration ledger: 27 entries. The original historical ingredient-customisation split was preserved. The five recent forward migrations are order-submission rate limit, catalogue image Storage, platform-admin role management, platform-admin operational overview, and platform-role audit RLS init-plan optimization.
- Public application tables: 20; RLS enabled on 20/20; no public application table without RLS.
- The catalogue Storage bucket is dawqly-public-catalog, public object URLs enabled, 5 MiB maximum, JPEG/PNG/WebP/AVIF only. The bucket contains no objects.
- Auth users, profiles, restaurants, memberships, branches, categories, menu items, orders, order items and platform-role audit rows are all zero. No real restaurant content has been imported.
- SQL tests for platform-admin user listing, role grants/revocations, audit logging, ACLs and the operational overview passed. The full security-definer-rpc-review.sql function-by-function authorization/ACL suite also passed after the migrations were applied. All three suites use explicit transactions and ROLLBACK; post-test counts remained zero.
- The four new platform-admin RPCs use SECURITY DEFINER with an empty fixed search_path; anon cannot execute them; authenticated execution is rechecked against a permanent Platform Admin inside each function.
- Latest Supabase issue scan: no critical issues. It reports 11 authenticated-callable SECURITY DEFINER warnings, which are retained in the security register because these are intended API entry points protected by function-level authorization and SQL review. The RLS init-plan performance warning on the platform-role audit read policy was resolved by PR #98 and its hosted regression test passed. Sixteen unused-index notices are informational while Staging has no representative workload.

### DAWQLY-Production

Project ref: ryilcsjaeykbtkcdmncr. Region eu-west-1. PostgreSQL 17.12. Status ACTIVE_HEALTHY.

- Only the original two migration-ledger entries are present.
- The orders/order_items schema and checkout RPCs are absent. Catalogue-image and platform-admin role/operations migrations are not applied.
- There are no Auth users, profiles, restaurants, branches, categories, menu items or other business records.
- No Production DDL, migration, seed, grant, Auth setting or feature flag was changed during this work.
- The current Product release must remain disabled until Production schema/ACL reconciliation, approved backup/restore rehearsal, Staging browser acceptance and explicit owner release approval.

NEXORA was not modified.

## CI and GitHub evidence

Main HEAD at the verified merge: 20eefb2792edbb84a2e5d9d428c22f5c27617bc0.

- PR #95: platform-admin user/role management and audited role changes, merged.
- PR #96: aggregate platform-admin operational overview and dashboard UI, merged.
- PR #101: corrected checkout phone validation for international numbers containing spaces, merged with a component regression test.
- PR #98: platform-role audit RLS init-plan optimization with a forward migration, rollback, and regression test, merged and applied to Staging.
- Main CI: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51148225983 — success.
- Main local Supabase Auth/PostgREST integration: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51148225731 — success.
- Main Cloudflare Worker compatibility dry run: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51148225758 — success.
- Cloudflare Preview workflow: https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51148225903 — skipped by the safety gate; this is not a deployment.

PR #98 passed all three PR workflows: general CI, disposable PostgreSQL migration/rollback verification, and local Supabase Auth/PostgREST integration. After merge, main CI run 51162096984 passed. Main local Supabase HTTP run 51162096787 initially hit a transient host-port collision (56432) while starting Docker; its retry then passed the complete migration-ledger, ACL, RLS, Auth/JWT, PostgREST, Storage, Delivery/Dine-in, concurrency, and cleanup sequence.

## Hosting and publication

- Cloudflare account inventory contains one unrelated Worker named bybit-bridge and no DAWQLY Pages project or DAWQLY Worker.
- Vercel has no project linked to this repository.
- The connected Lovable project is synchronized to the current main commit, but it is unpublished. Its agent is stopped in needs_attention because the workspace is out of credits.
- Preview/editor access is not a public production deployment. The Cloudflare workflow intentionally remains gated and skipped until its secure credentials and explicit opt-in are configured.

## Not implemented as operational services

The following remain future work: AI assistant and phone/WhatsApp call center; 3D/AR menu viewer; payment authorization/capture/refunds; restaurant subscriptions/billing; automated customer/restaurant notifications; courier dispatch/GPS tracking; table/seat and QR session workflows; full offline ordering/synchronization; native Android/iOS apps.

## Release gates still open

1. Create separately controlled Staging Auth identities for a permanent platform admin, restaurant owner, manager, editor, customer and non-member. The first platform-admin appointment is a trusted owner-only bootstrap action documented in docs/platform-admin-bootstrap.md.
2. Complete hosted JWT/PostgREST/Storage/browser acceptance for all roles, catalogue image upload/delete and cross-tenant isolation.
3. Add one genuinely approved pilot restaurant and its branches, hours, delivery zones, menu, modifiers, ingredients, prices and photos. Do not substitute fake sample data for real restaurant content.
4. Keep the RLS init-plan regression test in CI; the warning was resolved by PR #98 and the forward migration is installed on Staging.
5. Complete Production schema and ACL reconciliation, verify backups and rehearse restore/rollback. Do not run Production migrations as part of this work.
6. Configure the Cloudflare Preview secret/variable in GitHub secure settings, then deliberately run the guarded Preview deployment and verify public routes, HTTPS, logs and rollback.
7. Perform Android/mobile, weak-network, accessibility and end-to-end order QA on Staging. Keep live checkout and public launch disabled until owner approval.

## Local development

Use Bun 1.4.5 or a compatible Bun release:

    bun install --frozen-lockfile
    bun run dev
    bun run typecheck
    bun run lint
    bun run format:check
    bun run test
    bun run build

Do not edit src/routeTree.gen.ts; TanStack Router generates it. Never place service-role or other privileged secrets in browser-visible VITE_* variables.

## Project references

- ARCHITECTURE.md — architecture and integration boundaries.
- roadmap.md — current phase status and release sequence.
- docs/staging-acceptance-2026-12-22.md — hosted Staging evidence, including the post-PR #95/#96/#98/#101 update.
- docs/verified-project-state-2026-12-22-after-pr98.md — detailed current-state audit.
- docs/catalog-image-storage.md — catalogue image contract and Staging/browser acceptance.
- docs/platform-admin-bootstrap.md — trusted first-admin bootstrap procedure.
- docs/production-readiness-audit-2026-12-20.md — historical Production findings.
