BEGIN;

DROP TRIGGER IF EXISTS dawqly_payment_evidence_upload_limit ON storage.objects;
DROP FUNCTION IF EXISTS dawqly_private.enforce_payment_evidence_upload_limit();

COMMIT;
