# DAWQLY — Free-First Scale Checklist

This is an execution checklist, not a claim that the app is production-ready.

## Verified current state (2026-12-17)

- GitHub repo: `ppomp179-ui/dawqly-marketplace-foundation`, default branch `main`.
- Lovable prototype uses React 19 + TypeScript + TanStack Start/Router + Vite + Tailwind v4 and demo data. It is not connected to the Supabase project.
- Lovable workspace plan: Free. Latest DAWQLY project status: `needs_attention / out_of_credits`. The workspace credit usage endpoint requires Business/Enterprise, so exact remaining credits cannot be queried from this connector.
- Manus credit/balance cannot be queried with the available connector. Previous task failed with a credit-limit error; verify the Manus dashboard before launching another build.
- Supabase `DAWQLY-Production` is healthy; foundation migration applied: 16 public tables, RLS enabled on all 16, 60 policies, 14 seeded currencies. Frontend integration and full order schema are not done.
- Supabase security advisor has two warnings about authenticated execution of SECURITY DEFINER RPCs. Their definitions include auth and tenant/owner checks, but dedicated live authorization tests remain a release gate.
- A documentation branch was created and this checklist is on it. No frontend code changes, app deployment, or store submission are included.

## Architecture direction

1. Keep the current frontend framework; avoid costly migration.
2. Website + PWA first, then Capacitor Android/iOS packaging from the same app after pilot stability.
3. Supabase Postgres/Auth/RLS/Storage as initial backend, with typed client and generated database types.
4. Public catalog queries must expose only approved published restaurants and menus.
5. Private tenant data must be protected by RLS and server-side authorization. Never trust client-provided tenant IDs/roles.
6. Never expose Supabase service-role credentials in browser/mobile code, VITE variables, source control, or logs.
7. Add order creation only after server-authoritative price validation, immutable order-line snapshots, transaction safety, idempotency, cancellation rules, and tenant security tests.
8. Use pagination, bounded query limits, indexes for real filter/join paths, image optimization, CDN/edge caching, and lazy loading.
9. Cache only safe public catalog/assets; never shared-cache personal orders, auth, dashboards, or private restaurant data.
10. Avoid premature microservices, queues, AI voice, paid SMS/WhatsApp, maps, and payment gateways until there is a tested need and clear cost/eligibility.

## Free-first rules

- Free tiers are limited and change; do not promise unlimited traffic or zero downtime.
- Track database size, storage, egress, API latency/errors, uptime, image delivery, and provider usage.
- Use provider subdomains initially; custom domain is optional later.
- Confirm every paid add-on and app store fee before activation.
- Supabase free projects can pause after inactivity and have limited backup guarantees; establish export/recovery before real orders.
- Typical store enrollment fees: Google Play one-time USD 25; Apple Developer USD 99/year. Verify current conditions before applying.

## Release gates

### Catalog MVP

- Connect frontend to live public catalog; remove/clearly label demo content.
- Loading, empty, error, retry, and offline states.
- Search/filter pagination; mobile, desktop, slow-network, Arabic RTL and English LTR checks.

### Tenant security

- Restaurant A cannot read/change/delete Restaurant B data through direct queries, routes, or RPCs.
- Staff cannot assign owner/admin roles or use owner-only actions.
- Anonymous access is restricted to public published catalog.
- Explicit positive and negative tests for SECURITY DEFINER functions.

### Orders

- Server recomputes total and availability.
- Transaction-safe, idempotent order submission; retries cannot create duplicates.
- Historical order snapshots survive menu edits.
- Restaurant delivery responsibility and status transitions are explicit.

### Load/reliability

- Test with realistic records and agreed concurrent pilot target, not empty database.
- Measure p95 latency, errors, DB utilization/connections, egress, image loading, duplicate order risk.
- Document rollback, data export, backup/recovery, and support plan.

## Next sequence

1. Verify branch CI and inspect the actual source.
2. Add Supabase client/env/types as a small reviewable change.
3. Connect public catalog only; keep checkout disabled.
4. Run RLS tenant-isolation tests.
5. Add restaurant onboarding/dashboard.
6. Design and implement orders with transaction/idempotency tests.
7. Add PWA and mobile install tests.
8. Run controlled pilot; upgrade only when measured limits justify it.
9. Package Android/iOS and submit to stores after stability, privacy and developer enrollment.
