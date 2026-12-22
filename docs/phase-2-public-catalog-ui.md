# Phase 2 — Public catalogue UI and image wiring (verified 2026-12-22)

## Runtime modes

- Default mode is demo: fictional preview records stay isolated from public data.
- Setting VITE_DAWQLY_CATALOG_MODE=live explicitly switches the homepage and restaurant routes to the Supabase public catalogue.
- Missing or unrecognised mode values keep demo mode. Live mode never silently falls back to sample restaurants after an API error.

## Live-mode requirements

Configure these browser-safe variables at build/deploy time:

- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY
- VITE_DAWQLY_CATALOG_MODE=live

Never use a Supabase service-role or secret key in a VITE_* variable. Database RLS is the real security boundary. The public reader selects explicitly published records only.

## Scope and limitations

- Homepage and /restaurants show the real published restaurant directory.
- /restaurants/:slug reads a published restaurant and its published branches, categories, items and modifier options.
- /cart contains a live cart and delivery/dine-in checkout UI behind independent default-off flags. Secure server-side RPCs, price calculation, request idempotency and order lifecycle exist in migrations, but live submission must remain disabled until the required migrations and real Auth/browser acceptance pass on hosted Staging/Production. Payment processing and courier dispatch/tracking are not implemented.
- Restaurant cover and menu-item image paths, Storage policies and workspace upload controls are implemented in the repository. Migration `20261222100000_catalog_image_storage` and bucket configuration are now applied and verified on hosted Staging. Production remains unchanged and does not have these columns or bucket. Staging currently has zero Auth users and zero Storage objects, so a real browser upload under owner/manager/editor JWTs is still outstanding. Business hours and delivery zones are supported by the repository schema.
- Empty production data shows an explicit no-published-restaurants state. API/configuration failures show a distinct error state. Fictional data are never shown as fallback.

## Release gate

Before enabling live mode on a public deployment, complete hosted Auth/JWT/browser acceptance for anonymous catalogue reads and owner/manager/editor Storage upload/delete operations, then seed real, approved restaurant records using an authorised process. Do not enable checkout until order migrations, Auth/JWT, RLS and browser acceptance have passed on hosted Staging and Production release gates. Never place private customer documents in the public catalogue bucket.

## Money representation

- PostgreSQL NUMERIC menu prices and modifier deltas are selected as text through PostgREST casts. They remain decimal strings throughout the browser data contract; JavaScript Number is not used for money.
- Live restaurant detail reads the ISO currency minor-unit count from public.currencies and formats amounts with BigInt-backed exact minor units.
- Significant digits beyond the currency precision are never rounded or truncated. Unexpected excess precision is shown verbatim with the ISO code for investigation.
