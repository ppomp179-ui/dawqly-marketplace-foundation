-- Reconcile the currency foreign-key lookup index discovered in DAWQLY Production.
-- The existing production migration history names this operation dawqly_currency_fk_index.
-- IF NOT EXISTS makes the migration safe when a managed environment already has the index.
-- This migration is additive: it changes no table rows, columns, constraints, RLS or policies.
BEGIN;

CREATE INDEX IF NOT EXISTS restaurants_currency_code_lookup
  ON public.restaurants(currency_code);

COMMIT;
