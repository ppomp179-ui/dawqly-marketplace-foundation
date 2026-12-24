# DAWQLY Preview bundle verification — 24 December 2026

## Verified source and CI artifact

- Repository: `ppomp179-ui/dawqly-marketplace-foundation`.
- Verified `main` commit: `85202a24796647ce3cb10a8a013920ae4923ac74`.
- Main CI: [51646321323](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51646321323) — success.
- CI result: 52 Vitest files / 388 tests passed; build, TypeScript, ESLint, Prettier, dependency audit and generated Worker output verification passed.
- GitHub artifact: `dawqly-cloudflare-preview-bundle`, ID `17792711974`, 817,138 bytes, one-day retention.
- Nitro output: preset `cloudflare-module`; Worker entry `server/index.mjs`; static output `public/`; compatibility date `2026-12-24`; `nodejs_compat` enabled; `ASSETS` binding configured.

## Generated Worker smoke-test evidence

The exact CI artifact was extracted and its generated Worker entry was imported and called in Node with a filesystem-backed mock for the Cloudflare `ASSETS` binding.

- Eight SSR routes returned HTTP 200: `/`, `/restaurants`, `/restaurants/ajeena`, `/cart`, `/orders`, `/restaurant-dashboard`, `/platform-admin`, `/how-it-works`.
- Seventeen JavaScript/CSS asset URLs referenced by the homepage returned HTTP 200.
- `/manifest.webmanifest`, `/sw.js`, `/offline.html`, `/favicon.svg`, `/favicon.ico` and `/pwa-icon.svg` returned HTTP 200.
- An unknown route returned HTTP 404.
- The manifest parsed successfully; Worker entry and service-worker source passed Node syntax checks.
- SSR responses included CSP, HSTS, `nosniff`, frame denial, strict referrer policy and the expected Permissions Policy.
- Result: 31 local HTTP checks passed, zero failed.

This is generated-artifact/runtime smoke verification, not an external public-browser deployment. The exact artifact has not been published to a `workers.dev` URL.

## Security observation

The generic static-assets CSP previously hard-coded the Production Supabase hostname. That permission was unnecessary for static assets and could accidentally widen a demo Preview's network policy. PR #139 removes the host from `public/_headers`; static assets now allow same-origin connections only. Dynamic SSR responses continue to add the validated origin configured through `VITE_SUPABASE_URL`.

CI now imports the generated Worker and checks the same eight routes, referenced assets, PWA files, 404 boundary, security headers and static CSP on every build so this regression is caught automatically.

## Hosting blocker and release boundary

- Cloudflare inventory still contains only the unrelated `bybit-bridge` Worker. No DAWQLY Worker, Pages project, custom domain or public Preview exists.
- A direct Workers Builds GitHub repository-connection request returned HTTP 404 / error 8000008: the Cloudflare project is disconnected from its Git account.
- The connected Cloudflare OAuth session does not include API Tokens Read/Write, so it cannot create a least-privilege deploy token programmatically.
- The owner must connect the GitHub repository in Cloudflare and/or create a least-privilege Workers Scripts token through the Cloudflare dashboard; add it as GitHub Actions secret `CLOUDFLARE_API_TOKEN` and add `CLOUDFLARE_ACCOUNT_ID` as an Actions variable.
- Do not paste credentials into chat or commit them. Deploy only the demo-mode Worker `dawqly-marketplace-preview`, without a Production custom domain, after the secure connection is configured.
- No Supabase Production migration, grant, seed, Auth setting or feature flag was changed. Live Auth/catalogue/checkout/payment flows remain gated pending hosted acceptance.
