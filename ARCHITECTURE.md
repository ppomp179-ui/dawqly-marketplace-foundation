# DAWQLY — Phase 0 architecture note

## 1. Supported application stack

DAWQLY uses the stack native to this Lovable project: **React 19, TypeScript, TanStack Start v1 / TanStack Router, TanStack Query, Vite, and Tailwind CSS v4**. It is not Next.js. The current phase is a client-renderable visual prototype with server-side rendering supplied by TanStack Start. All restaurant, menu, category, location, and preparation-time content is fictional sample data held in typed local modules. There is no database connection, checkout, order submission, live availability, payment, AI request, or delivery tracking.

The design system lives in `src/styles.css`. Reusable layout and commerce components live in `src/components/`; translations and sample content are centralized in `src/lib/` and `src/data/`.

## 2. Component and route structure

```text
src/
  components/
    layout/       site header, footer, language/location controls
    marketplace/  restaurant cards, category cards, demo notices
    ui/           shared primitives
  contexts/       locale and direction provider
  data/           fictional restaurants, dishes, and categories
  lib/            translations and shared types/helpers
  routes/
    index.tsx                  /
    restaurants.index.tsx      /restaurants
    restaurants.$slug.tsx      /restaurants/:slug
    cart.tsx                   /cart (browser-local demo draft only)
    how-it-works.tsx           /how-it-works
    __root.tsx                 shared document shell and metadata defaults
```

The locale provider owns Arabic/English copy and sets both `lang` and `dir`; navigation uses TanStack `Link`. Restaurant slugs select local demo records, with unknown slugs rendering a safe not-found state.

## 3. Future backend integration (not connected)

Enable **Lovable Cloud**, which provides Supabase-backed Postgres, authentication, storage, and server-side capabilities, only after the decisions below are approved. Browser reads will use the generated publishable client; privileged operations will run in TanStack Start server functions. Secrets will remain in Lovable Secrets, never in client code or the repository.

Proposed bounded modules:

- **Catalog:** restaurants, branches, menus, categories, items, modifier groups, modifier options, opening hours.
- **Ordering:** carts, orders, order items, item modifiers, status history, delivery/dine-in details.
- **Communication:** conversations, messages, notification preferences.
- **Operations:** restaurant memberships, admin roles, restaurant-owned delivery zones and drivers.
- **Integrations:** encrypted provider configuration references, webhook receipts, idempotency keys, audit logs.

No schema or migration was created during Phase 0. Later review-only SQL now lives in `db/migrations/` with local disposable tests; it is not connected to the frontend and must not be applied to production without the staging and approval gates in `roadmap.md`.

## 4. Multi-tenant ownership and RLS principles

- Every tenant-owned row carries an immutable `restaurant_id`; ownership is derived server-side, never trusted from client input.
- Public catalog policies permit only explicitly published restaurants and catalog content. Published items/options remain readable when temporarily unavailable; `is_available` is exposed separately and checkout must reject unavailable selections. Draft menus and operational data stay private.
- Customers can read and mutate only their own carts, orders, conversations, and profile rows.
- Restaurant staff access is authorized through a membership table mapping `user_id` to `restaurant_id` and an approved role; JWT role claims alone are not sufficient.
- Platform administration uses a separately audited role model and narrowly scoped server functions. Service-role access is never exposed to the browser.
- Cross-tenant tests must prove that Restaurant A cannot read or change Restaurant B's menus, orders, customers, messages, or delivery records.
- Order status transitions, price snapshots, totals, and restaurant ownership are validated server-side. Database RLS remains the final authorization boundary.

## 5. Future phone + WhatsApp AI call-center boundary

A separate integration adapter will sit behind server-only routes and a queued conversation workflow. Provider webhooks will be signature-verified, timestamp-checked, and idempotent. A normalized internal event model will isolate DAWQLY from any single telephony or WhatsApp provider.

AI may transcribe, classify, draft responses, and collect structured order intent only after provider eligibility, credentials, consent language, data retention, human handoff, and recording rules are approved. It must not confirm price, availability, payment, or delivery promises without authoritative server validation. Payment credentials will never be handled by the AI layer. No AI gateway, telephony, or WhatsApp calls are made in this prototype.

## 6. Phased roadmap

- **Phase 0 — foundation (this build):** stack decision, tokens, localization contract, sample-data model, integration boundaries, approval checklist.
- **Phase 1 — visual prototype (this build):** responsive Arabic-first homepage, restaurant discovery, sample menu detail, language and location interactions, demonstrable navigation.
- **Phase 2 — catalog backend:** approved schema, seed strategy, authentication, restaurant onboarding, public catalog queries, RLS and tenant-isolation tests.
- **Phase 3 — ordering operations:** validated carts, customization pricing, checkout and payment decision, order lifecycle, restaurant dashboard, direct-delivery tools, customer tracking.
- **Phase 4 — platform administration and communications:** admin controls, moderation, messaging, notifications, observability and audit trails.
- **Phase 5 — communications automation:** provider-approved phone/WhatsApp integration, consented AI assistance, human escalation and measured rollout.

## 7. Acceptance test plan

Current prototype gates:

1. `/`, `/restaurants`, `/restaurants/:slug`, and `/how-it-works` resolve and navigate without full-page errors.
2. Arabic is RTL by default; English switches visible navigation, headings, actions, and direction to LTR without mixed-direction layout.
3. Location selection visibly updates Gaza-area demo choices; account and unavailable ordering features are explicitly demo-only.
4. Restaurant and category actions lead to meaningful filtered or detail demo views; unknown slugs fail safely.
5. Desktop and mobile inspections show no horizontal overflow, broken images, clipped controls, or inaccessible contrast.
6. Route metadata is route-specific. Tests cover route matching and sample-data lookup behavior.

Future backend gates add migration review, RLS cross-tenant tests, server-side total verification, idempotent order creation, authorization tests for every role, webhook signature tests, and failure/recovery drills.

## 8. Decisions required before backend implementation

1. Final launch geography, supported Gaza delivery zones, currency, tax, and price-display rules.
2. Restaurant onboarding, verification, ownership, staff roles, and platform-admin permissions.
3. Dine-in versus delivery ordering rules, scheduling, cancellation, refunds, and restaurant-managed delivery statuses.
4. Payment method and provider policy, including whether cash on delivery is the initial option.
5. Customer identity model: guest checkout, required verification, account creation, and data-retention policy.
6. Menu modifier rules, pricing authority, availability overrides, and preparation-time calculation.
7. Contact channels and approved public business contact details.
8. Lovable Cloud enablement approval, schema approval, and initial seed-data source.
9. Phone/WhatsApp provider eligibility, credentials, consent/recording rules, approved AI use cases, and human handoff policy.
10. Production launch approval; this phase is not published or deployed.
