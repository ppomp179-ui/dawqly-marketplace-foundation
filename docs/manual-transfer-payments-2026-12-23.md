# DAWQLY manual bank and wallet transfer payments

**Status (verified 24 December 2026):** database foundation, typed API and customer/restaurant/platform-admin UI are merged into `main` via PRs #104–#106; receipt-upload cap hardening is included via PR #108. All three payment migrations are applied to DAWQLY-Staging only. SQL/RLS and local Auth/PostgREST verification passed; hosted authenticated browser, image/file upload and real-merchant acceptance remain pending. All transfer/payment feature flags remain OFF. No DAWQLY public Worker is deployed.  
**Implementation:** merged into `main`; original implementation branch retained as history.  
**Migrations:** `20261223120000_manual_transfer_payment_foundation.sql`, `20261223161000_payment_rls_and_fk_optimization.sql`, and `20261223193000_payment_evidence_upload_cap.sql`.  
**Production:** no payment migration/schema/configuration changes; no real payment was initiated or verified.  
**DAWQLY-Staging:** all three migrations applied and SQL/RLS suites passed; zero merchant payment destinations, submissions or evidence objects remain after tests.

## 1. Product decision

The Gaza-first MVP supports direct bank-to-bank and bank/e-wallet transfers to a payment destination owned by the restaurant.

- Customer funds go directly to the restaurant's verified bank account or wallet.
- DAWQLY does not collect, custody, pool, hold or settle customer money.
- The customer may submit a transfer reference and an optional supporting image/PDF.
- A screenshot, uploaded receipt, customer assertion or client-side success screen is never treated as proof that funds were received.
- A restaurant owner/manager must match the incoming credit in the actual bank/wallet ledger and record the exact amount, currency and bank/wallet reference before the application marks the transfer verified.
- The restaurant's order lifecycle remains separate from the payment lifecycle.

This is a manual verification workflow, not a payment-provider API integration. Any future automated verification requires a written merchant/provider agreement, technical/API access, sandbox tests and explicit approval.

## 2. Customer journey

1. Customer builds a cart and submits the normal secure order request. The server computes all prices, fees, currency and totals.
2. The order is associated with an active, platform-verified restaurant payment destination. Only an active, verified destination for the published restaurant/branch and matching currency is eligible for new orders.
3. Customer transfers the exact order total outside DAWQLY using the displayed bank/wallet details.
4. Customer submits the transfer reference, payer name, transfer time and optionally a receipt file.
5. The payment submission is recorded as `submitted`; the order stays `pending`.
6. The restaurant owner/manager compares the claim with the bank/wallet transaction ledger. The restaurant must not rely on the screenshot alone.
7. Exact reference + exact amount + exact currency match: record the actual statement reference and mark `verified`. No matching incoming credit or mismatch: reject with a concise reason.
8. The restaurant may accept the order only after a verified payment submission exists. Cancellation while payment is unresolved remains possible, subject to the restaurant's published policy.

## 3. State model

Payment submission states:

- `submitted`: customer claim received; money not yet confirmed.
- `verified`: restaurant owner/manager recorded an exact bank/wallet ledger match.
- `rejected`: claim did not match, was duplicated, or could not be found. The reason is retained.

Order states are independent. A submission does not itself change the order to accepted/preparing. A database trigger prevents the restaurant from accepting a transfer-backed pending order without a verified payment submission.

A rejected attempt stays in the audit history. The customer can submit a new attempt with a new transaction reference while the order is still pending, subject to the bounded retry limit.

## 4. Fraud and operational controls

| Risk                                     | Control                                                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fake or edited receipt                   | Receipt is evidence only; verification requires a matching credit in the bank/wallet ledger.                                                                             |
| Reused transfer reference                | Unique reference per destination; verified bank reference also unique per destination.                                                                                   |
| Wrong amount or currency                 | Expected amount/currency are derived from the immutable server order; verification must match both exactly.                                                              |
| Destination/account changed              | Payment destinations require platform verification. Verified account identity fields cannot be edited; a changed account is a new destination requiring re-verification. |
| Owner verifies their own account         | Restaurant owner/manager cannot self-verify a destination.                                                                                                               |
| Editor or other restaurant sees receipts | Payment-submission RLS and private Storage object RLS restrict access to the customer and the same restaurant's owner/manager.                                           |
| Customer declares themselves paid        | Clients cannot change a submission to `verified`; reviewer/status fields are database-managed.                                                                           |
| Missed notification                      | The future UI must keep submitted claims in a persistent pending-review queue and expose a pending count. Notifications are reminders, not settlement evidence.          |
| Duplicate customer submission            | At most one submitted/verified attempt per order; rejected attempts remain recorded; order attempts are bounded.                                                         |
| Staff dispute or mistaken approval       | Store reviewer identity/time, actual ledger reference, amount/currency and rejection reason; provide a platform escalation path in the UI.                               |

## 5. Merchant destination onboarding

1. Owner/manager enters bank/wallet provider, account holder, IBAN/account/registered wallet identifier, currency, optional branch and bilingual transfer instructions.
2. New destination is inactive/unverified for public checkout until reviewed.
3. Platform operator independently checks the merchant's ownership evidence through an approved out-of-band process and marks the destination verified.
4. Owner/manager activates the verified destination.
5. Any change to the bank/wallet identity requires a new destination and a new verification. Deactivate the old destination rather than silently replacing its details.

Do not collect or store bank passwords, wallet PINs, OTPs, card credentials or online-banking login details.

## 6. Private evidence storage

The `dawqly-payment-evidence` bucket is private, capped at 5 MiB and limited to JPEG, PNG, WebP and PDF. Object keys are scoped as:

`<restaurant UUID>/<order UUID>/<customer UUID>/<random UUID>.<extension>`

Anonymous access, public URLs, cross-tenant reads, client object update and client object deletion are not permitted. The customer and same-tenant owner/manager can obtain authenticated access only through Storage RLS.

The future frontend must upload via the authenticated Storage API and obtain short-lived signed URLs for viewing. It must never use a public URL for this bucket. File content validation/anti-malware scanning and retention/cleanup are separate launch tasks; MIME/extension and Storage limits alone do not prove a file is safe.

## 7. Current technical scope

The migration adds:

- Tenant-owned bank/wallet destinations and platform verification fields.
- Optional destination binding to an order without changing existing checkout pricing RPC behavior.
- SECURITY INVOKER checkout wrappers that call the existing secure checkout RPCs and bind the payment destination atomically.
- Transfer submission records with server-derived order amount/currency.
- Duplicate-reference constraints, one active attempt per order and an attempt limit.
- Owner/manager review and exact amount/currency/reference verification.
- An acceptance trigger that blocks transfer-backed orders while payment is unverified.
- A private evidence bucket and tenant/customer-scoped Storage policies.
- Disposable SQL tests for destination verification, spoofed receipt claims, duplicate references, amount mismatch, reviewer boundaries, editor isolation, cross-tenant isolation, Dine-in and rollback.

The migration does not add a payment provider API, bank statement connector, instant transaction status, automatic settlement, email/SMS/WhatsApp notification, refund rail or automatic reconciliation service. The typed browser API and the customer, restaurant and platform-admin interfaces were merged into `main` in the ordered PR chain #104–#106. They are not deployed or accepted in a live merchant browser journey.

## 8. Verification status and remaining launch requirements

### Latest verified integration state (23 December 2026)

Default branch at review: `main = 91abc3c3557e623bd8d6cbc5c1e18ff18b3ebc6a`.

The payment stack is deliberately ordered and each branch includes the latest parent branch:

| PR            | Tested head                                | Base              | Verified checks                                                                                  |
| ------------- | ------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------ |
| #104 database | Code `543ab334…`; docs `36c4a50e…`         | `main`            | CI #51379029216: success; PostgreSQL #51379029164: success; Supabase Local #51379029162: success |
| #105 API      | `5f0eca5eb3d2327cddad7ca76bdeb4470dc4937b` | #104 current head | CI #51379091695: success; Cloudflare dry-run #51379091589: success                               |
| #106 UI       | `933d102798df45e66b653becf8695247773fb20c` | #105 current head | CI #51379148910: success; Cloudflare dry-run #51379148849: success                               |

The #104 SQL workflow applied the complete migration chain to a disposable PostgreSQL database, ran the payment fraud/RLS tests, and successfully reversed the migration chain with no application objects left behind. The #104 Supabase Local workflow completed the disposable stack reset, the 28-entry migration-ledger alignment check, ACL/default privilege checks, SECURITY DEFINER review, Auth JWT, PostgREST, RLS, tenant isolation and payment-specific integration tests. The full manual transfer suite and the index/RLS consolidation suite were also run against hosted DAWQLY-Staging; each test script ended in `ROLLBACK`.

PR #106 also carries the two checkout fixes originally drafted in #102 and #103, with their regression coverage: cart validation now resolves selected menu items beyond the first catalogue page, and the idempotency key survives a same-tab reload without persisting customer names, phone numbers or addresses. PRs #102 and #103 remain separate open drafts for now; they must not be merged independently on top of #106, because their implementation is already included in the #106 branch.

The payment UI includes customer submission and order-history recovery, restaurant destination settings, owner/manager review, and platform-admin ownership verification. The API rechecks the saved destination on order recovery and immediately before uploading/submitting evidence. PostgreSQL enforces active + verified destination state, tenant-scoped private receipt paths, exact bank-ledger amount/currency verification, reviewer identity and payment-before-acceptance. The platform-admin ownership-verification UI now has regression tests proving that the verifier API is not called until an administrator confirms independent ownership review, and that API denial leaves the destination pending.

Historical correction (24 December 2026): this paragraph described the pre-merge draft state and is superseded by the current status at the top of this report. PRs #104–#106 are merged into `main`; merge and successful CI do not mean deployed or accepted by a live merchant.

### Still required before a pilot

- Keep the merged PR chain #104 → #105 → #106 as the code baseline. Review later code changes against the current `main` head and rerun affected checks; the merged UI remains gated pending hosted browser and merchant acceptance.
- Perform a final PR diff/security review on the exact heads in the table above. If any code changes are made after those heads, rerun all affected workflows before merge.
- After explicit approval, apply the migration only to DAWQLY-Staging, then run authenticated browser acceptance using synthetic identities and a test merchant destination.
- Test signed URLs and private file access using authenticated Supabase Storage API, including cross-tenant denial and expiry.
- Configure persistent pending-payment queue, alert escalation, timeout rules and support contact.
- Define late payment, underpayment, overpayment, duplicate transfer, cancellation, refund and order-preparation policies.
- Approve destination-account ownership and business/legal requirements with each pilot restaurant and the relevant payment provider/bank.
- Obtain professional Palestinian legal/accounting advice on merchant recordkeeping, applicable payment/cash rules, privacy, receipt retention and disputes before the live pilot.
- Any iBURAQ, Jawwal Pay, PalPay or bank API integration must be a separate approved integration milestone. Do not assume that public consumer transfer capability provides DAWQLY with API access.

**Environment boundary (verified 23 December 2026):** DAWQLY-Staging now has 29 hosted migration records. The original manual-transfer foundation migration was applied as ledger version `20261223155957`; the FK-index/RLS-policy optimization migration was applied as version `20261223160905`. Post-apply SQL verification confirmed all ten intended payment foreign-key indexes, exactly one authenticated SELECT policy for each of the payment destinations and submissions, one authenticated UPDATE policy for destinations, and a separate anonymous public-verified-destination policy. The optimization test passed on hosted Staging. Supabase Advisor no longer reports payment-related unindexed foreign keys or multiple permissive payment policies. It still reports 11 authenticated-callable SECURITY DEFINER warnings for existing admin, onboarding, checkout and order-transition RPCs; these functions remain subject to explicit authorization review and regression coverage. It also reports 30 unused-index notices, expected for an empty staging database with no operational workload. The two payment-aware checkout wrappers are SECURITY INVOKER with an empty search_path. Column-level checks confirmed anonymous access is limited to approved public destination columns, customers can submit transfer references and attach a method, and authenticated clients cannot update order status or order total. The full `db/tests/manual-transfer-payment.sql` suite passed on Staging within a transaction ending in `ROLLBACK`, as did `db/tests/manual-transfer-payment-indexes.sql`; no synthetic users, restaurants, destination records, submissions or evidence objects were left behind. DAWQLY-Staging still has zero real restaurant rows and no live merchant destinations. DAWQLY-Production is healthy but unchanged, with only its two foundation migration records and 16 public tables with RLS; neither payment migration was applied to Production. The connected Cloudflare account has no DAWQLY Worker/domain, and the connected Vercel account has no Git-linked project for this repository. No real merchant account or payment has been configured, and no public DAWQLY deployment has been performed.

**Release rule:** keep Production unchanged and transfer-backed live checkout disabled until all of the above gates pass and the project owner explicitly approves rollout.


## 9. Current status correction — 24 December 2026

The status block at the top of this report is authoritative. The older statement above that PRs #104–#106 were still drafts describes the pre-merge state and is retained only as historical context. The database foundation, typed transfer API and customer/restaurant/platform-admin UI are merged into main. The three payment migrations are applied to Staging only. The latest Staging inventory reports zero Auth users, restaurants, payment methods, payment submissions and evidence objects. No DAWQLY Worker is deployed and Vercel has no linked project for this repository. Keep every transfer/payment flag OFF until authenticated hosted browser tests, private Storage upload/retrieval and real merchant verification acceptance pass. Production remains unchanged.
