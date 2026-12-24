-- Assert that a clean Supabase reset creates the exact thirty-one migration entries
-- represented by the DAWQLY Production baseline plus the reviewed future migrations.
-- Run only against a disposable local Supabase stack after `supabase db reset`.
-- Never run this as a migration or against Production.
DO $ledger$
DECLARE
  v_missing text;
  v_count integer;
BEGIN
  SELECT string_agg(
    format('%s (%s)', expected.version, expected.name),
    ', ' ORDER BY expected.version
  )
  INTO v_missing
  FROM (VALUES
    ('20261217130527', 'dawqly_phase2_initial_schema'),
    ('20261217130942', 'dawqly_currency_fk_index'),
    ('20261217131000', 'secure_order_storage'),
    ('20261217131100', 'harden_checkout_and_currency'),
    ('20261217131200', 'harden_function_acl'),
    ('20261217131300', 'least_privilege_public_acl'),
    ('202612190007', 'restaurant_creation_rate_limit'),
    ('202612200001', 'create_auth_user_profile_trigger'),
    ('202612200002', 'customer_addresses'),
    ('202612200003', 'restaurant_delivery_lifecycle'),
    ('202612200004', 'order_status_audit'),
    ('20261221142500', 'consolidate_order_read_policies'),
    ('20261221143000', 'order_foreign_key_indexes'),
    ('20261221144500', 'restrict_anonymous_restaurant_admin'),
    ('20261221160000', 'dine_in_order_support'),
    ('20261221170000', 'menu_item_ingredient_customization'),
    ('20261221180000', 'platform_admin_moderation'),
    ('20261221190000', 'restaurant_publication_readiness_guard'),
    ('20261221200000', 'publication_guard_advisory_lock'),
    ('20261221210000', 'platform_admin_publication_readiness_metrics'),
    ('20261221220000', 'align_ingredient_snapshot_contract'),
    ('20261221230000', 'order_submission_rate_limit'),
    ('20261222100000', 'catalog_image_storage'),
    ('20261222120000', 'platform_admin_role_management'),
    ('20261222130000', 'platform_admin_operational_overview'),
    ('20261222140000', 'optimize_platform_role_audit_rls'),
    ('20261223120000', 'manual_transfer_payment_foundation'),
    ('20261223161000', 'payment_rls_and_fk_optimization'),
    ('20261223193000', 'payment_evidence_upload_cap'),
    ('20261224100000', 'branch_service_area'),
    ('20261224154747', 'expand_gaza_service_areas')
  ) AS expected(version, name)
  WHERE NOT EXISTS (
    SELECT 1
    FROM supabase_migrations.schema_migrations AS actual
    WHERE actual.version = expected.version
      AND actual.name = expected.name
  );

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Migration ledger is missing or misnaming expected entries: %', v_missing;
  END IF;

  SELECT count(*) INTO v_count FROM supabase_migrations.schema_migrations;
  IF v_count <> 31 THEN
    RAISE EXCEPTION 'Expected exactly 31 DAWQLY migration entries after reset; found %', v_count;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM supabase_migrations.schema_migrations
    WHERE version IN (
      '202612160001',
      '202612170002',
      '202612170003',
      '202612180004',
      '202612190005',
      '202612190006'
    )
  ) THEN
    RAISE EXCEPTION 'Legacy migration versions must not coexist with the Production-aligned versions';
  END IF;
END
$ledger$;

SELECT version, name
FROM supabase_migrations.schema_migrations
ORDER BY version;
