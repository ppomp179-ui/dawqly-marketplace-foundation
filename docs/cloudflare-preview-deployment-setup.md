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

## Current verification snapshot — 24 December 2026 after PR #134

- Main is at `92e782a18dc6bbd416b59baacd71de04966a7ed4`.
- Post-merge main CI [51642501112](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501112) passed 51 test files / 377 tests; the dependency audit found no known vulnerabilities across 517 packages.
- Main Cloudflare Workers compatibility dry-run [51642501053](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501053) passed. Preview workflow [51642501108](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51642501108) was skipped; no Worker was published.
- PRs #123/#124 check button, link and form-control accessible names and initial disabled states. PRs #125–#127 test search, customization and cart actions. PRs #129–#134 cover order transitions, admin publication, restaurant settings/workspace editing and account actions.
- Cloudflare has no DAWQLY Worker/Pages project; only the unrelated `bybit-bridge` Worker exists. A direct Workers Builds GitHub repository connection attempt returned HTTP 404 because the Git provider/repository connection is missing.
- The connected Vercel integration could not access this repository, so no Vercel project or deployment was created.
- No DAWQLY public Preview or Production deployment has occurred. Hosted browser/mobile Auth, Storage, merchant and customer-order acceptance remains open.

The account owner must first connect the GitHub repository to Cloudflare Workers Builds, then create a least-privilege Worker deployment token in the Cloudflare dashboard and store it as the GitHub Actions secret `CLOUDFLARE_API_TOKEN`; store `CLOUDFLARE_ACCOUNT_ID` as a repository variable. Run the workflow manually with `deploy_preview=true` to publish the demo-only Preview. Do not paste credentials into chat or commit them.

Current detailed snapshot: [verified project state after PR #134](verified-project-state-2026-12-24-after-pr134.md).
