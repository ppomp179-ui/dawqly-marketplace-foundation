-- Revert customer-owned delivery addresses.
BEGIN;

DROP FUNCTION IF EXISTS public.set_default_customer_address(uuid);
DROP TRIGGER IF EXISTS customer_addresses_protect_identity_and_timestamp
  ON public.customer_addresses;
DROP FUNCTION IF EXISTS dawqly_private.touch_customer_address();
DROP TABLE IF EXISTS public.customer_addresses;

COMMIT;
