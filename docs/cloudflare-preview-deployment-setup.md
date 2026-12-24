# Cloudflare Preview deployment — operator checklist

## Purpose and safety boundary

This workflow publishes a **demo-only Preview Worker**, not the DAWQLY Production application. It deploys as `dawqly-marketplace-preview` and must not be attached to a custom production domain. The application defaults to demo mode; Supabase Auth, live catalogue, live checkout, guest checkout and manual transfers remain disabled unless explicitly configured.

Workflow: `.github/workflows/cloudflare-preview-deploy.yml`.

## Required one-time account configuration

1. In Cloudflare, create a dedicated API token scoped to the DAWQLY account with the minimum permission Wrangler needs to edit Workers Scripts. Do not use the Global API Key or an account-wide administrator token.
2. In GitHub, open **Settings → Secrets and variables → Actions** for this repository.
3. Add the token as the repository Actions **secret** `CLOUDFLARE_API_TOKEN`. Never add it to a committed file, `.env.example`, a `VITE_*` value, or a workflow YAML literal.
4. Add the Cloudflare account ID as the Actions **variable** `CLOUDFLARE_ACCOUNT_ID`.
5. Leave the automatic-deploy variable `DAWQLY_CLOUDFLARE_PREVIEW_DEPLOY_ENABLED` unset during initial testing.

The connected Cloudflare OAuth session used for API inspection does not include `API Tokens Read` or `API Tokens Write`, so it cannot create this credential programmatically. No Cloudflare API token has been created or exposed by this work.

## First Preview deployment

1. Open GitHub **Actions → Cloudflare Workers preview deployment → Run workflow**.
2. Select branch `main` and set `deploy_preview` to `true`.
3. Confirm the run builds with `bun install --frozen-lockfile` and `bun run build`, then deploys only the Worker named `dawqly-marketplace-preview`.
4. Confirm the resulting `workers.dev` URL serves the bilingual demo UI and that the deployment has no custom production domain.
5. Exercise all public routes, the unknown-route 404 recovery link, responsive navigation, demo cart, language selection, and offline shell. Verify that no demo action creates a real order or collects payment.

## Do not enable live operations yet

- Keep live catalogue, customer Auth, guest checkout, order history, restaurant onboarding, restaurant order operations, and payment flags disabled for this Preview.
- Do not add the automatic-deploy variable until a manual Preview has passed the browser acceptance matrix.
- Do not apply Staging migrations to Production as part of this Preview workflow.
- A real merchant pilot still requires approved merchant records, authenticated customer/restaurant/admin browser tests, Storage tests, operational procedures, and a separate Production migration/backup/rollback review.

## Current verification snapshot — 24 December 2026

- Main route smoke coverage includes `/`, `/restaurants`, `/restaurants/$slug`, `/cart`, `/orders`, `/restaurant-dashboard`, `/platform-admin`, and `/how-it-works`, plus the root fallback for unknown URLs.
- PR #120 post-merge main CI passed 45 test files / 343 tests; its Cloudflare Worker compatibility dry-run passed. PR #121's rendered-link assertions also passed CI and Cloudflare compatibility dry-run before merge. Hosted Staging's 20-routine SECURITY DEFINER review passed inside a rollback-only transaction.
- Cloudflare has no DAWQLY Worker or Pages project yet; the only existing Worker is unrelated (bybit-bridge). Deployment has not been performed. A separate read-only Vercel lookup returned zero projects and zero deployment records for this repository.


Latest source state: main at ff81199c4071a929a2e05df97fda730dd02ceac4 after PR #121. The exact route/link, hosted Staging security and deployment findings are consolidated in [the verified project state report](verified-project-state-2026-12-24-after-pr121.md).
