# Phase 2 — Public catalogue UI wiring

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
- /cart is deliberately unavailable in live mode: live cart writes, order submission, payment and delivery integration do not exist yet.
- The current schema has no restaurant/menu image or opening-hours fields; the live UI does not invent them.
- Empty production data shows an explicit no-published-restaurants state. API/configuration failures show a distinct error state. Fictional data are never shown as fallback.

## Release gate

Before enabling live mode on a public deployment, verify anonymous public RLS policies and seed real, approved restaurant records using an authorised process. This PR does not seed or mutate Production and does not enable checkout.


## Money representation

- PostgreSQL NUMERIC menu prices and modifier deltas are selected as text through PostgREST casts. They remain decimal strings throughout the browser data contract; JavaScript Number is not used for money.
- Live restaurant detail reads the ISO currency minor-unit count from public.currencies and formats amounts with BigInt-backed exact minor units.
- Significant digits beyond the currency precision are never rounded or truncated. Unexpected excess precision is shown verbatim with the ISO code for investigation.
