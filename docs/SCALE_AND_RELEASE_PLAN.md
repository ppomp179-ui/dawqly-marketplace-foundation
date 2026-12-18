# DAWQLY Scale, Reliability & Free-First Release Plan

**Date:** 2026-12-17  
**Status:** engineering plan; does not claim live app/database integration or production readiness.

## Product targets

DAWQLY (ذوقلي) launches as a Gaza-first multi-restaurant marketplace and should provide:

- fast, accessible mobile-first web UX and desktop support;
- Arabic RTL by default and English LTR;
- browse-first customer experience without forcing account creation;
- restaurant-specific staff access with strict tenant isolation;
- progressive delivery: web first, installable PWA next, Android/iOS store apps after pilot validation;
- free-first development and pilot operations, with paid tiers/providers introduced only when measured usage or business requirements justify them.

No architecture can promise zero defects, unlimited free traffic, or uninterrupted service. Launch should be gated by realistic tests and a recovery plan.

## Architecture decisions

### Frontend

- Preserve the current React 19 + TypeScript + TanStack Start/Router + Vite + Tailwind v4 stack. Do not migrate frameworks without measurable benefit.
- Keep routes and components modular; lazy-load large route sections and optional dashboards.
- Build an installable PWA: manifest, proper icon set, service worker, offline fallback, install UX, and versioned cache strategy.
- Cache only public static assets and safe public catalog data. Never cache private orders, customer data, dashboard payloads, auth responses, or tenant-specific content in a shared cache.
- Optimize images (responsive dimensions, modern formats, lazy loading), avoid unnecessary realtime subscriptions, and use pagination rather than loading whole catalogs.
- Later use Capacitor to package the same web app for Android/iOS, adding native plugins only for proven needs. Native app builds/store release are a later stage, not a claim of current availability.

### Backend and data

- Supabase Postgres + Auth + RLS + Storage for the first operational backend.
- Use a generated typed database contract and one centralized client configuration.
- Public queries return only approved published restaurant, branch, category, and available menu data.
- Tenant ownership is derived from authenticated membership in server/database policies, never from a client-provided restaurant ID or role.
- Privileged service-role credentials remain server-side only. Never put them in VITE_ variables, browser bundles, mobile bundles, source control, or client logs.
- Use server functions/RPCs for privileged and multi-step writes; validate every input and state transition server-side.
- Add order schema only after catalog/auth onboarding passes tenant security tests. Orders need immutable item/price/currency snapshots, server-recomputed totals, transaction-safe writes, idempotency keys, and audited status transitions.
- Add background jobs/queues only when notification, reconciliation, or AI workloads require them; avoid premature microservices.

### Performance and resilience

- Index real filter/sort/join fields, confirm query plans with representative data, and avoid unbounded select-all queries.
- Use cursor or page-based pagination and predictable query limits.
- Cache public catalog responses with bounded TTL and controlled invalidation.
- Serve frontend assets and images through a CDN/edge cache where hosting includes it.
- Measure Core Web Vitals, p95 API latency, request error rate, database load/connections, storage, and egress.
- Provide clear loading, empty, error, retry, and offline states. Do not silently show demo data as live content when the database fails.
- Define backup/export and recovery procedures before live customer orders. The free Supabase plan may pause inactive projects and has limited backup/recovery guarantees.
- Establish an upgrade trigger based on actual quota, latency, uptime, backup, and support needs—not vanity traffic counts.

## Free-first operating plan

- Start with free tiers for development, controlled pilot, static hosting, and basic database/storage, subject to provider quotas and terms.
- Keep a provider-cost register: database compute, storage, egress, image processing, domain, email/SMS, AI, maps, telephony, payment fees, and app store enrollment.
- Do not activate paid SMS/WhatsApp API, voice AI, payment gateway, maps API, or AI model calls until pricing, local eligibility, consent, and business value are confirmed.
- Use platform subdomains initially; custom domain is optional later.
- Configure usage alerts and budget controls wherever available.
- Review free-tier limitations regularly; quotas and terms may change.
- App store fees are separate from coding/hosting: Google Play registration is typically a one-time USD 25 fee; Apple Developer Program is typically USD 99/year. Verify current terms at enrollment.

## Release stages

### Stage 0 — prototype (current)

- Visual pages and sample data only.
- No real checkout, live availability, payment, order tracking, or AI calls.
- Never present sample restaurants as signed partners.

### Stage 1 — live public catalog

- Connect only published restaurants/categories/menu items.
- Loading/error/empty/offline states and search/filter pagination.
- Test desktop, Android browser, iOS browser, slow network, RTL/LTR, accessibility, and route handling.
- Deploy as website and PWA; keep customer order flow disabled until Stage 2.

### Stage 2 — restaurant onboarding and secure dashboards

- Auth, email/phone verification policy, restaurant ownership, staff roles, moderation and audit logs.
- Cross-tenant RLS tests for read/write/delete and RPC paths.
- Owner/admin role escalation tests; staff permission boundaries.
- Safe onboarding and support/recovery procedures.

### Stage 3 — order lifecycle

- Approved order schema, server-authoritative pricing, customization validation, transaction-safe/idempotent order creation, cancellation rules, restaurant-managed delivery status.
- Pilot with a small group of real restaurants before wider marketing.
- Payment provider is optional; start with a clearly documented manual/cash flow if legally and operationally appropriate.

### Stage 4 — scale and app stores

- Representative seed data and controlled load test.
- P95 response-time, error-rate, duplicate-order, DB saturation, and quota tests.
- Android/iOS Capacitor packaging, accessibility review, privacy disclosures, store assets, account deletion/privacy flows as required.
- Store submission only after stable pilot and developer-account enrollment.

## Launch acceptance gates

### Security

- Anonymous user can read only published public catalog records.
- Restaurant A cannot access Restaurant B's private data via direct query, URL tampering, RPC, or dashboard route.
- Staff cannot grant roles or use owner-only functions.
- Client cannot self-assign platform admin/owner.
- Secrets never appear in frontend bundle, Git history, logs, or screenshots.
- Security-definer functions have fixed safe search paths, explicit grants, and negative tests for unauthorized calls.

### Reliability

- All route loading, empty, error, retry and offline states are tested.
- No unbounded query or uncontrolled realtime stream.
- Order creation is idempotent and total is recomputed server-side.
- A failed network retry cannot create duplicate orders.
- Rollback and recovery are documented and tested.

### Performance

- Agree pilot load target and test with representative records, not empty tables.
- Measure p50/p95 latency, errors, database utilization, egress and image load.
- Mobile experience remains usable on slower connections and lower-end devices.
- No public launch claim of "supports unlimited users" without evidence.

## Known current status (verified 2026-12-17)

- GitHub repository: ppomp179-ui/dawqly-marketplace-foundation, default branch main.
- Lovable project remains a visual prototype with demo data; latest project status reports needs_attention / out_of_credits.
- Lovable workspace plan is free; workspace credit-usage API requires Business/Enterprise, so exact remaining credits cannot be read through that API.
- A separate Supabase project DAWQLY-Production exists and is healthy with the Phase 2 foundation schema deployed (16 tables, RLS enabled on all 16, 60 policies, 14 currencies). It is not yet connected to the frontend.
- Database foundation does not yet include complete order/checkout/payment schema.
- Two security-advisor warnings remain for authenticated execution of SECURITY DEFINER RPCs; definitions include identity/tenant/owner checks, but dedicated live negative/positive authorization tests are still required.
- GitHub connector currently reports full repo metadata permission for the owner account; a branch creation test succeeded. Actual commits and CI results must be recorded only after they occur.
- Manus credit/balance is not exposed by the available connector tools. Previous Manus website task failed with a credit-limit error; check Manus UI before starting a new build task.
- No production deployment or store release has been completed.

## Next engineering sequence

1. Create a review branch and add this release/scale plan (documentation-only initial change).
2. Confirm CI on the branch before touching runtime code.
3. Inspect actual routes, sample data, env handling, server functions, and dependency lock.
4. Add Supabase JS client, public environment template, typed database file, and safe server/client boundary in a small reviewable commit.
5. Connect only public catalog queries; keep order actions disabled until server-side order architecture is complete.
6. Add RLS integration tests and tenant-isolation cases.
7. Add PWA manifest/service-worker/cache rules and mobile install tests.
8. Add restaurant onboarding and orders in separately tested migrations/PRs.
9. Run controlled pilot, collect measured performance and failure reports, then scale/upgrade only when needed.
