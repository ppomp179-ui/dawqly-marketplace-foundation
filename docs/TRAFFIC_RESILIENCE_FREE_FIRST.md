# DAWQLY — Traffic Resilience & Free-First Scale Plan

Status: engineering plan for the current prototype. This is not a claim that the app has been load-tested or is production-ready.

## Non-negotiable principles
- Never promise zero downtime. Design for graceful degradation, measurable capacity, and quick recovery.
- Keep the launch footprint free/low-cost while traffic is small; upgrade only when measured usage, limits, or business revenue justify it.
- Never expose Supabase service-role credentials in browser/mobile code.
- Do not accept client-submitted prices, totals, restaurant IDs, delivery fees, or permissions as trusted. Recalculate and validate on the server.
- Keep checkout disabled until server-side order creation, tenant isolation, idempotency, and order state transitions are implemented and tested.

## Current prototype limits
- The current repository has demo restaurant/menu data and a typed client-side cart draft.
- A local cart is not an order, reservation, payment, or delivery dispatch.
- No load test, uptime SLA, production checkout, or capacity guarantee has been established.
- Supabase schema/migrations need to be added to the repository and reviewed before applying production changes.

## Free-first architecture
1. **Static/client delivery:** serve hashed JS/CSS and public catalog imagery from a CDN/static host. Prefer responsive WebP/AVIF, lazy loading below the fold, explicit image dimensions, and small thumbnails.
2. **Catalog reads:** keep demo catalog static initially. When connected to Supabase, use indexed public read queries, pagination, category/branch filters, and narrow column selection. Avoid fetching every restaurant/menu for every page.
3. **Search:** perform small catalog search client-side for initial launch; move to indexed server search only when catalog/traffic requires it. Arabic normalization is already being developed.
4. **Database:** use Supabase free tier for pilot only; apply RLS on every tenant-owned table. Add indexes based on query plans, not guesswork. Avoid N+1 reads and unbounded list queries.
5. **Write path:** submit orders through a server/Edge Function boundary. Validate restaurant is active, item IDs and options exist, prices are current, quantities are bounded, delivery zone and fee are valid, and user can access the operation.
6. **Reliability:** idempotency key for order submit; transaction or safe server workflow for order + items; explicit status lifecycle; timeouts; retry only safe/idempotent operations; clear error and retry UI.
7. **Abuse/cost controls:** server-side rate limits for auth, order create, search endpoints and messaging; CAPTCHA only when abuse is observed or signup risk justifies it; max request size; input validation; avoid unauthenticated expensive AI calls.
8. **Graceful degradation:** if order service is down, continue browsing cached/public catalog and clearly disable checkout with a status message. Never show a false “order placed” confirmation.
9. **Observability:** start with provider logs, GitHub CI, error tracking free tier if appropriate, and basic metrics: requests, latency, error rate, DB query duration, checkout failure rate, active users, and resource quotas. Avoid storing sensitive customer data in logs.
10. **Backup/recovery:** document Supabase backup/export options and restore procedure. Free-tier limitations must be understood; do not rely on a free plan as a guaranteed backup/SLA.

## Load and release gates
Before public launch:
- CI: install lockfile, typecheck, lint, unit tests, production build.
- Functional: mobile/desktop browsing, Arabic RTL, restaurant page, cart draft, empty/error/loading states.
- Security: RLS tests across two restaurants; anonymous vs customer vs restaurant manager vs admin; no cross-tenant read/write; secrets scan.
- Checkout: price tampering, duplicate submits, stale menu, inactive restaurant, invalid modifiers, invalid delivery zone, concurrent order submissions, and failure recovery.
- Performance: run controlled load tests against staging only; ramp traffic gradually and record p50/p95 latency, error rate, DB utilization, and provider quota behavior.
- Accessibility: keyboard navigation, focus, readable contrast, labels, and reduced-motion support.
- Operations: incident steps, rollback, restore, and who can disable checkout.

## Scale-up triggers
Upgrade hosting/database or introduce caching/queueing only when one or more measured triggers occur:
- Provider free quota or CPU/connection limits are repeatedly approached.
- p95 latency or error rate exceeds the agreed launch target under representative traffic.
- Database query load, image bandwidth, or concurrent writes exceed safe free-tier capacity.
- Restaurants need reliable order notifications, reporting, or integrations that justify paid services.
- Revenue/usage justifies the next operational cost.

## Practical rollout
- **Stage 0 — Prototype:** demo data, client cart draft, no real order claims.
- **Stage 1 — Private pilot:** a small number of restaurants/users, managed free-tier services, server-side order flow, monitoring, manual support.
- **Stage 2 — Public Gaza launch:** staged traffic, real menu ownership, order operations, tested tenant security, documented outage behavior.
- **Stage 3 — Growth:** cache popular catalog reads, tune indexes, move notifications to background jobs, add paid capacity based on metrics.
- **Stage 4 — Multi-region / high scale:** only after evidence of demand; architect for this without paying for it prematurely.

## Decision
Do not spend on Kubernetes, Kafka, microservices, or multi-region infrastructure at the prototype stage. A well-structured monolith/serverless app, CDN, indexed Postgres, bounded queries, and reliable order workflow are more appropriate and cost-effective until real usage proves otherwise.
