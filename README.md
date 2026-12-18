# DAWQLY Marketplace Foundation

DAWQLY (ذوقلي) is an Arabic-first, bilingual multi-restaurant marketplace prototype for Gaza, Palestine. The application uses React 19, TypeScript, TanStack Start, TanStack Router, TanStack Query, Vite and Tailwind CSS v4.

## Current `main` scope

- Fictional restaurant and menu data only; Arabic RTL is the default and English LTR is supported.
- Demo routes: `/`, `/restaurants`, `/restaurants/:slug`, `/how-it-works` and `/cart`.
- The cart is stored only in browser-local storage. It does not submit an order, contact a restaurant or collect payment.
- Review-only PostgreSQL/Supabase-compatible SQL lives under `db/`; the frontend is not connected to it.
- No live checkout, payment, delivery tracking, AI calling or WhatsApp integration is enabled.

The original Phase 0/1 product brief remains represented in `ARCHITECTURE.md`. The current execution state and release gates are tracked in `roadmap.md`.

## Local development

Use Bun 1.4.5 or a compatible Bun release:

```sh
bun install --frozen-lockfile
bun run dev
```

Useful checks:

```sh
bun run lint
bun run test --maxWorkers=2
oj typecheck -b --noEmit
bun run build
```

Do not edit `src/routeTree.gen.ts`; TanStack Router generates it.

## Disposable checkout SQL verification

`scripts/verify-checkout-local.sh` verifies the checkout SQL that is actually present on `main`. It requires local PostgreSQL server binaries (`postgres`, `initdb`, `pg_ctl`) and `psql`; Docker and Supabase credentials are not required.

```sh
bash scripts/verify-checkout-local.sh
```

The script:

1. Creates a temporary PostgreSQL cluster under `/tmp` with a private Unix socket and no TCP listener.
2. Loads the synthetic auth-role shim, the Phase 2 foundation and the secure checkout migration.
3. Runs the schema/RLS/RPC ACL smoke test, the synthetic tenant/checkout integration test and two parallel idempotent submissions.
4. Stops and deletes the temporary cluster, including when a check fails.

It accepts no database connection argument and does not read `DATABASE_URL`. Never substitute a production connection or run the files in `db/migrations/` against a live system. These tests use mock Supabase roles and synthetic UUIDs; they are not a substitute for real Supabase Auth JWT/PostgREST staging verification.

## Verification and release boundaries

- `docs/secure-order-ci-verification.md` records the earlier PostgreSQL 17 CI evidence for PR #9.
- `docs/local-verification-2026-12-18.md` records the latest local rerun and the distinction between executed and blocked checks.
- Open pull requests are reviewed independently; their changes are not part of `main` until explicitly reviewed and merged by the owner.
- No production schema comparison, hosted staging check, production migration, deployment or publish is implied by a passing local test.

See `ARCHITECTURE.md`, `roadmap.md` and `AGENTS.md` before changing backend boundaries or operational scope.
