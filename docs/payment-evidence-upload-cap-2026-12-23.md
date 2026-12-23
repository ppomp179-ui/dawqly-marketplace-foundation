# Payment evidence upload cap — 23 December 2026

## Change

The private payment-evidence bucket now has a database-side BEFORE INSERT trigger that:

- Validates the expected restaurant/order/customer/UUID-v4 path shape.
- Requires the authenticated actor to be the customer and the owner of a pending order with a
  selected transfer destination.
- Serializes uploads with payment submissions using the same per-order advisory transaction lock.
- Rejects uploads after a submitted or verified transfer, after five payment attempts, or after
  five stored evidence objects for the order.
- Uses SECURITY INVOKER, an empty search_path, and no client EXECUTE grant.

The bucket remains private, limited to 5 MiB, and restricted to JPEG, PNG, WebP, and PDF. Existing
Storage RLS policies remain independent checks.

## Regression coverage

`db/tests/manual-transfer-payment.sql` verifies one upload before submission, denial after
submission, acceptance of five files, denial of a sixth file, and denial of direct execution of the
internal trigger function. The test ends in ROLLBACK.

## Release boundary

Apply this migration to DAWQLY-Staging first. Do not apply it to Production until application
acceptance and production migration reconciliation are complete.
