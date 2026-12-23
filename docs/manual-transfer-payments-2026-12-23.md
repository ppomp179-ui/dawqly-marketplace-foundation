# DAWQLY manual bank and wallet transfer payments

**Status:** database, local Supabase, typed API and UI verification passed on the recorded draft PR heads; not merged or deployed  
**Implementation branch:** `feature/manual-transfer-payment-foundation`  
**Migration:** `20261223120000_manual_transfer_payment_foundation.sql`  
**Production:** not applied; no real payment was initiated or verified  
**DAWQLY-Staging:** migration applied successfully on 23 December 2026; authenticated browser acceptance remains pending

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

The migration does not add a payment provider API, bank statement connector, instant transaction status, automatic settlement, email/SMS/WhatsApp notification, refund rail or automatic reconciliation service. The typed browser API and the customer, restaurant and platform-admin interfaces are implemented in stacked draft PRs #105 and #106; they are not yet merged into `main` or deployed.

## 8. Verification status and remaining launch requirements

### Latest verified integration state (23 December 2026)

Default branch at review: `main = 91abc3c3557e623bd8d6cbc5c1e18ff18b3ebc6a`.

The payment stack is deliberately ordered and each branch includes the latest parent branch:

| PR   | Tested head                                | Base             | Verified checks                                                                                  |
| ---- | ------------------------------------------ | ---------------- | ------------------------------------------------------------------------------------------------ |
| #104 | `629e5e1a0dd916ade49f05fb9ed4026bcfce94f8` | `main`           | CI #51371546025: success; PostgreSQL #51371546155: success; Supabase Local #51371546012: success |
| #105 | `7f82c4477f0618dd11d18550cd0b2a3b73e2abe4` | #104 tested head | CI #51371623404: success; Cloudflare dry-run #51371623302: success                               |
| #106 | `d33d5e4c1c23ea8287f26f58732fcc44be086201` | #105 tested head | CI #51372348674: success; Cloudflare dry-run #51372348677: success                               |

The #104 SQL workflow applied the complete migration chain to a disposable PostgreSQL database, ran the payment fraud/RLS tests (including cross-tenant and anonymous receipt-upload denial), reversed the migration chain, and asserted that no application objects remained. The #104 Supabase Local workflow reset a disposable Supabase stack and passed its migration-ledger, ACL, SECURITY DEFINER, Auth JWT, PostgREST, RPC, RLS, tenant-isolation and payment-specific integration steps.

PR #106 also carries the two checkout fixes originally drafted in #102 and #103, with their regression coverage: cart validation now resolves selected menu items beyond the first catalogue page, and the idempotency key survives a same-tab reload without persisting customer names, phone numbers or addresses. PRs #102 and #103 remain separate open drafts for now; they must not be merged independently on top of #106, because their implementation is already included in the #106 branch.

The payment UI includes customer submission and order-history recovery, restaurant destination settings, owner/manager review, and platform-admin ownership verification. The API rechecks the saved destination on order recovery and immediately before uploading/submitting evidence. PostgreSQL enforces active + verified destination state, tenant-scoped private receipt paths, exact bank-ledger amount/currency verification, reviewer identity and payment-before-acceptance. The platform-admin ownership-verification UI now has regression tests proving that the verifier API is not called until an administrator confirms independent ownership review, and that API denial leaves the destination pending.

All of #104/#105/#106 are still open Draft PRs. Their code is not in `main`; successful CI does not mean merged, deployed or accepted by a live merchant. Any subsequent change to these branches requires another affected workflow run.

### Still required before a pilot

- Review the exact tested source heads and the full PR chain in order: #104 → #105 → #106. All three are draft and unmerged; no feature from this stack is in `main`.
- Perform a final PR diff/security review on the exact heads in the table above. If any code changes are made after those heads, rerun all affected workflows before merge.
- After explicit approval, apply the migration only to DAWQLY-Staging, then run authenticated browser acceptance using synthetic identities and a test merchant destination.
- Test signed URLs and private file access using authenticated Supabase Storage API, including cross-tenant denial and expiry.
- Configure persistent pending-payment queue, alert escalation, timeout rules and support contact.
- Define late payment, underpayment, overpayment, duplicate transfer, cancellation, refund and order-preparation policies.
- Approve destination-account ownership and business/legal requirements with each pilot restaurant and the relevant payment provider/bank.
- Obtain professional Palestinian legal/accounting advice on merchant recordkeeping, applicable payment/cash rules, privacy, receipt retention and disputes before the live pilot.
- Any iBURAQ, Jawwal Pay, PalPay or bank API integration must be a separate approved integration milestone. Do not assume that public consumer transfer capability provides DAWQLY with API access.

**Environment boundary (updated 23 December 2026):** DAWQLY-Staging was healthy before the payment migration, with 27 existing migration records and 20 public tables with RLS enabled. Following the project owner's authorization to proceed with Staging work, migration `manual_transfer_payment_foundation_20261223120000` was applied successfully to DAWQLY-Staging; the hosted ledger records version `20261223155957`. A read-only post-apply check confirmed both `restaurant_payment_methods` and `payment_submissions` exist with RLS enabled, `orders.payment_method_id` exists, all 12 expected payment/order policies are present, seven related triggers exist, and the private 5 MiB `dawqly-payment-evidence` bucket exists. The two checkout wrappers are SECURITY INVOKER with an empty search_path. Column-level checks confirmed anonymous public-destination reads are granted only for the intended public columns, customers can submit transfer references and attach a payment method, and authenticated clients cannot update order status or total columns. No test merchant, payment destination, evidence object, or submission has been created; authenticated multi-tenant browser/Storage acceptance remains pending. DAWQLY-Production is healthy but unchanged: it still has only the two foundation migration records and 16 public tables with RLS enabled; no payment migration has been applied there. Both hosted environments still have zero restaurant rows. The connected Cloudflare account has no DAWQLY Worker/domain, and the connected Vercel account has no Git-linked project for this repository. No real merchant account or payment has been configured, and no public DAWQLY deployment has been performed.

**Release rule:** keep Production unchanged and transfer-backed live checkout disabled until all of the above gates pass and the project owner explicitly approves rollout.
