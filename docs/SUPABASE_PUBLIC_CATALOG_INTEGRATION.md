# Supabase public catalog adapter — integration notes

## What this commit adds

- `src/lib/supabase-public.ts`: read-only, dependency-free PostgREST client for published restaurant rows.
- `.env.example`: public URL + publishable/anon key template; warns against exposing service-role keys.
- Bounded pagination (20 by default, max 50), stable name ordering, explicit column selection, abort signal support, response shape validation, and clear errors.

## What it does not do

- It does not connect or replace the current demo data in homepage/list/detail routes.
- It does not create restaurants, edit menus, or perform any privileged action.
- It does not use service-role credentials.
- It does not implement auth, order creation, checkout, payment, or delivery.
- It does not prove RLS isolation or production security by itself.

## Database field mapping

The current foundation schema exposes public restaurant fields:
`id`, `slug`, `name_ar`, `name_en`, `description_ar`, `description_en`, `currency_code`, `is_published`.
Published catalog reads are constrained by the database's anonymous SELECT policy and `is_published=eq.true` filter. The RLS policy—not this client-side filter—is the real security boundary.

## Required next steps before wiring UI

1. Install/use a supported Supabase SDK or retain this minimal REST client after review; check project conventions and lockfile first.
2. Add public categories and menu-item read methods with explicit fields, bounded pagination, and publication/availability filters.
3. Add route loader/query integration, cancellation, retry/backoff, and localized loading/error/empty/offline UI.
4. Keep sample data behind an explicit preview/demo mode. Never silently fall back to demo restaurants when a live request fails.
5. Unit tests in `src/lib/supabase-public.test.ts` cover missing configuration, privilege-key rejection (legacy `service_role` JWTs and `sb_secret_` keys), HTTP errors, malformed payloads, pagination bounds, URL handling and abort signals. RLS behavior still needs a disposable test database.
6. Confirm published restaurant/category/menu records are seeded and have no private fields in public responses.
7. Generate and commit Supabase database types from the deployed schema, then replace manual DTO types where appropriate.

## Configuration

Copy `.env.example` to `.env.local` and fill only the project's Supabase URL and publishable/anon key. Do not commit `.env.local`. A publishable key is not a substitute for RLS: the database must enforce public and tenant access policies.
