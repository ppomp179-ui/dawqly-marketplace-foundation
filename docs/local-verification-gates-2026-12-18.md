# DAWQLY security headers and remaining gates — 2026-12-18

## CSP / security-header review

`main` currently has no explicit CSP or baseline browser security headers; the local response-header check above confirmed this.

For PR #14 only:

- Its five unit tests were executed locally in an isolated temporary directory and passed.
- GitHub CI passed on head `582c36c`.
- The proposed production CSP keeps inline script permission (no nonce) for TanStack Start hydration; it blocks eval in production, but it is not a nonce-based strict script policy.
- `frame-ancestors 'none'` and `X-Frame-Options: DENY` prohibit embedding. Compatibility with Lovable's embedded preview must be tested before approval rather than assumed.
- Unit tests do not prove the final Cloudflare worker response or static `_headers` behavior. A built preview/deployment response check remains necessary when publishing is separately approved.

## Remaining frontend/staging gates

1. Obtain human reviews for PRs #12, #13, #14 and #15; do not infer approval from green CI.
2. Review and merge the approved audit chain in its intended dependency order, then rerun the exact resulting candidate.
3. Run real Supabase Auth JWT/PostgREST tests on the exact merged candidate. PR #13's green workflow is evidence for its head only, not for `main`.
4. Reconcile the repository migration history with a read-only production schema dump before any production plan. No production access was attempted here.
5. Run the hosted Supabase Security Advisor on the exact staged chain and review the existing definer-function warnings explicitly.
6. Verify CSP framing, worker/static responses and all application assets on the actual preview hosting target.
7. Keep frontend checkout disabled until the checkout adapter, customer flow, server validation, retries and end-to-end tenant isolation are reviewed together.
