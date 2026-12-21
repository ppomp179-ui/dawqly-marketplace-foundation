# Cloudflare Preview deployment runbook

## Target and current state

DAWQLY uses Cloudflare Workers for hosting. Vercel and Cloudflare Pages are not deployment targets for this repository.

- Cloudflare account ID: `0b49fba7878c77a0c2be8e13983aa13c`.
- Account workers.dev subdomain: `bdh39058`.
- Worker name reserved for the demo Preview: `dawqly-marketplace-preview`.
- Expected address after its first successful deployment: `https://dawqly-marketplace-preview.bdh39058.workers.dev`.
- The expected address is not active: no DAWQLY Worker has been published yet.
- The existing `bybit-bridge` Worker is unrelated and must not be modified.

## Verified build path

Main commit `b37302fa72a6f1bd563c232fa9aaa03f1e787278` passed Cloudflare dry-run workflow [50861900703](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/50861900703).

The build uses Bun 1.4.5, Vite and TanStack Start/Nitro's `cloudflare-module` preset. Nitro generates the deployment config at `.output/server/wrangler.json`; Wrangler 4.176.1 discovered it automatically. The dry run packaged 43 static assets and reported about 1.93 MiB (about 410 KiB gzip). The same dry-run now also validates the explicit Preview Worker name.

## Gated deployment workflow

The workflow was merged into `main` by PR #83 (commit `d3ae54b740a53b2663114f9471e7d9ec6d597c54`). Workflow file: `.github/workflows/cloudflare-preview-deploy.yml`. The post-merge workflow run was skipped by its default safety gate, so no Worker has been deployed.

It runs only on `main`. A deployment requires either a manual workflow dispatch with `deploy_preview=true`, or the repository variable `DAWQLY_CLOUDFLARE_PREVIEW_DEPLOY_ENABLED=true`. The latter enables subsequent main pushes to refresh the same Preview Worker.

Configure these values in the GitHub repository's **Settings → Secrets and variables → Actions**:

| Setting                                    | Type              | Value                                                                                                                 |
| ------------------------------------------ | ----------------- | --------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_ACCOUNT_ID`                    | Variable          | `0b49fba7878c77a0c2be8e13983aa13c`                                                                                    |
| `CLOUDFLARE_API_TOKEN`                     | Secret            | A user-owned Cloudflare API token with the minimum Workers Script deployment permissions, scoped to this account only |
| `DAWQLY_CLOUDFLARE_PREVIEW_DEPLOY_ENABLED` | Optional variable | `true` only after the first manual Preview is accepted                                                                |

Do not paste the API token into ChatGPT, put it in a repository file, or expose it through a `VITE_*` variable. Store it only in GitHub Actions Secrets. The currently connected Cloudflare OAuth integration cannot read or create user API tokens; Cloudflare returned 403 because the OAuth connection does not have API Tokens Read/Write scope. No token was created by this work.

## Preview safety boundary

The workflow deploys a separate demo Worker named `dawqly-marketplace-preview`. The repository's live Auth, catalogue, order-history and checkout flags remain off by default. Do not add Supabase service-role keys, real customer records or private restaurant data to this Preview. Its workers.dev URL is public unless Cloudflare Access is separately configured.

This workflow does not migrate Supabase, create Production records, enable live checkout, or deploy the Production website. A working Preview proves that Cloudflare serves the demo application; it is not a Production launch approval.

## First-deploy acceptance checklist

- [ ] Configure the Actions variable and secret above.
- [ ] Run the workflow manually with `deploy_preview=true`.
- [ ] Verify the Worker name and workers.dev URL in Cloudflare.
- [ ] Open homepage, restaurant directory, detail, cart, orders, restaurant dashboard and platform-admin pages.
- [ ] Confirm the browser theme color, favicon, manifest, service worker and offline fallback.
- [ ] Confirm demo mode is visible and no real checkout or private data is enabled.
- [ ] Inspect Worker logs for SSR/runtime failures.
- [ ] Record the deployed commit SHA and rollback target before enabling automatic Preview refreshes.

Do not switch this Preview into a Production deployment. Production hosting, database migrations and real-order activation require their own release review and separate deployment plan.
