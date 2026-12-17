# DAWQLY Master Blueprint — Current Execution Register

**Updated:** 2026-12-17  
**Source of product requirements:** `DAWQLY_Project_Master_Blueprint_AR.pdf` supplied by the project owner.  
**Repository:** `ppomp179-ui/dawqly-marketplace-foundation`

This register supplements—not replaces—the master blueprint. The blueprint remains the source of truth for product scope, roles, order rules, tenant isolation, security, acceptance criteria, and the eight-phase delivery plan.

## Honest current state

- The repository contains a customer-facing visual marketplace foundation using React 19, TypeScript, TanStack Start/Router, Vite, and Tailwind CSS v4.
- Current customer experience is a visual prototype with sample/demo content. Restaurant discovery and menu customization are presented, but real ordering, payments, delivery operations, and AI call-center workflows are not active.
- A Supabase project exists and has an initial relational foundation with RLS policies. This does not mean the live UI is integrated or the complete order, event, conversation, subscription, and AI-agent data model is implemented.
- Supabase advisor currently flags two authenticated-callable SECURITY DEFINER functions: `create_restaurant` and `set_restaurant_member`. Treat these as security-review findings; do not silence them without reviewing function logic, intended RPC access, and authorization tests.
- Lovable project status is `needs_attention / out_of_credits`. Its credit-usage endpoint returns HTTP 402 because the workspace plan does not allow that endpoint. No credit balance is confirmed.
- Manus has no credit-balance inspection endpoint available through the connected tools in this session. Do not assume a balance or launch a potentially credit-consuming build without checking the Manus UI.
- No production launch, live order flow, load test, or end-to-end tenant-isolation test is claimed here.

## Recommended next implementation order

1. **Phase 1 — UI and build quality:** inspect current routes/components, add or verify lint/typecheck/build/tests and GitHub Actions; repair existing failures before feature work.
2. **Phase 2 — Database/RLS review:** reconcile schema against the master blueprint; test anon, authenticated customer, restaurant owner/manager/editor/staff, and platform-admin boundaries; verify cross-tenant denial; review SECURITY DEFINER RPCs; document migration rollback.
3. **Phase 3 — Live catalog:** connect public restaurant/menu pages to published Supabase data with pagination, loading/empty/error states, mobile-first rendering, and no exposure of private fields.
4. **Phase 4 — Restaurant onboarding and dashboard:** enforce owner membership and branch-level scope; validate publication, menu, hours, availability, delivery-zone and currency rules.
5. **Phase 5 — Customer customization and order draft:** ingredient/modifier validation and server-side price calculation; create immutable item/price snapshots and clear order summary.
6. **Phase 6 — Order lifecycle:** server-side state transitions, restaurant confirmation, customer confirmation where required, idempotency keys, audit trail, and safe retry handling. Do not trust client-supplied totals or status.
7. **Phase 7 — AI call center:** server-side agent orchestration only; grounded in the restaurant’s current menu/price/policies; explicit customer confirmation before submitting; safe fallback/human escalation; no fabricated availability or price.
8. **Phase 8 — Pilot and release:** start with a controlled small restaurant cohort and real-world test cases; monitor errors, latency, failed orders, and operator feedback; only then expand.

## Release gates

- CI passes: install from lockfile, lint, typecheck, unit/integration tests, production build.
- RLS/tenant isolation verified with automated negative tests.
- No service-role secret or private credential in browser/mobile bundle or Git history.
- Order creation and state changes are server-validated, transactional where appropriate, and idempotent.
- Catalog pages work on narrow screens and slow/unstable connections with clear retry states.
- AI actions have traceable evidence, user confirmation, limits, and fallback.
- Demo data is clearly distinguished from live restaurants and real orders.

## Free-first operating principle

Use the existing stack and Supabase/GitHub free tiers during foundation and pilot where limits permit. Keep paid APIs, SMS, AI usage, app-store publishing, and high-volume infrastructure off until there is a validated need and a funding/revenue plan. Free tier is a starting constraint, not a promise of unlimited scale or uninterrupted service.

## Working protocol

- Work on a feature branch; open a PR; run checks; review the diff; merge only when gates pass.
- Never run destructive database changes against production without a backup/rollback plan and explicit review.
- Report completed, tested, pending, blocked, and unverified work separately.
- The Arabic master blueprint is the authoritative specification. If code, prior notes, or this register conflict with it, flag the conflict and ask/resolve before changing product behavior.
