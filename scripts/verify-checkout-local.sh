#!/usr/bin/env bash
# Full disposable PostgreSQL verification for the current DAWQLY migration chain.
# This script accepts no connection string and never uses DATABASE_URL or production credentials.
set -euo pipefail

ROOT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
PORT=55432
POSTGRES_BIN=$(command -v postgres || true)
INITDB_BIN=$(command -v initdb || true)
PG_CTL_BIN=$(command -v pg_ctl || true)

if [[ -z "$POSTGRES_BIN" || -z "$INITDB_BIN" || -z "$PG_CTL_BIN" ]]; then
  echo "PostgreSQL server binaries are required: postgres, initdb and pg_ctl." >&2
  exit 1
fi

PG_BIN=$(dirname "$(readlink -f "$POSTGRES_BIN")")
WORK_DIR=$(mktemp -d /tmp/dawqly-checkout-pg.XXXXXX)
CLUSTER_DIR="$WORK_DIR/cluster"
SOCKET_DIR="$WORK_DIR/socket"
SERVER_LOG="$WORK_DIR/postgres.log"
STARTED=0

run_server_command() {
  if [[ $(id -u) -eq 0 ]]; then
    runuser -u nobody -- "$@"
  else
    "$@"
  fi
}

cleanup() {
  if [[ "$STARTED" -eq 1 ]]; then
    run_server_command "$PG_BIN/pg_ctl" -D "$CLUSTER_DIR" -m fast -w stop >/dev/null 2>&1 || true
  fi
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT INT TERM

mkdir -p "$CLUSTER_DIR" "$SOCKET_DIR"
if [[ $(id -u) -eq 0 ]]; then
  chown -R nobody:nogroup "$WORK_DIR"
fi

run_server_command "$PG_BIN/initdb" \
  -D "$CLUSTER_DIR" \
  --username=postgres \
  --auth=trust \
  --encoding=UTF8 \
  --no-locale \
  --no-instructions >/dev/null

run_server_command "$PG_BIN/pg_ctl" \
  -D "$CLUSTER_DIR" \
  -l "$SERVER_LOG" \
  -o "-k $SOCKET_DIR -c listen_addresses='' -p $PORT" \
  -w start >/dev/null
STARTED=1

for _attempt in $(seq 1 30); do
  if "$PG_BIN/pg_isready" -h "$SOCKET_DIR" -p "$PORT" -U postgres -d postgres >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
"$PG_BIN/pg_isready" -h "$SOCKET_DIR" -p "$PORT" -U postgres -d postgres >/dev/null

PSQL=(psql -X -v ON_ERROR_STOP=1 -h "$SOCKET_DIR" -p "$PORT" -U postgres -d postgres)
DB_URL="postgresql://postgres@/postgres?host=$SOCKET_DIR&port=$PORT"
echo "Local server: $("$PG_BIN/postgres" --version); Unix socket only; no TCP listener."
echo "Applying the current reviewed migration chain to disposable cluster $CLUSTER_DIR"

"${PSQL[@]}" -f "$ROOT_DIR/db/tests/local-auth-bootstrap.sql" >/dev/null
for migration in \
  20261217130527_dawqly_phase2_initial_schema.sql \
  20261217130942_dawqly_currency_fk_index.sql \
  20261217131000_secure_order_storage.sql \
  20261217131100_harden_checkout_and_currency.sql \
  20261217131200_harden_function_acl.sql \
  20261217131300_least_privilege_public_acl.sql \
  202612190007_restaurant_creation_rate_limit.sql \
  202612200001_create_auth_user_profile_trigger.sql \
  202612200002_customer_addresses.sql \
  202612200003_restaurant_delivery_lifecycle.sql \
  202612200004_order_status_audit.sql \
  20261221142500_consolidate_order_read_policies.sql \
  20261221143000_order_foreign_key_indexes.sql \
  20261221144500_restrict_anonymous_restaurant_admin.sql \
  20261221160000_dine_in_order_support.sql \
  20261221170000_menu_item_ingredient_customization.sql \
  20261221180000_platform_admin_moderation.sql \
  20261221190000_restaurant_publication_readiness_guard.sql \
  20261221200000_publication_guard_advisory_lock.sql \
  20261221210000_platform_admin_publication_readiness_metrics.sql \
  20261221220000_align_ingredient_snapshot_contract.sql \
  20261221230000_order_submission_rate_limit.sql \
  20261222100000_catalog_image_storage.sql \
  20261222120000_platform_admin_role_management.sql \
  20261222130000_platform_admin_operational_overview.sql \
  20261222140000_optimize_platform_role_audit_rls.sql \
  20261223120000_manual_transfer_payment_foundation.sql; do
  echo "  -> $migration"
  "${PSQL[@]}" -f "$ROOT_DIR/db/migrations/$migration" >/dev/null
done

echo "Running Auth profile and customer address tests"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/auth-profile-trigger.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/customer-addresses-rls.sql"

echo "Running ACL, schema, tenant, checkout, lifecycle and function-boundary tests"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/secure-checkout-ci-acl-hardening.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/secure-checkout-ci-smoke.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/secure-checkout-ci-function-acl.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/security-definer-rpc-review.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/secure-checkout-ci-integration.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/secure-checkout-ci-negative.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/secure-checkout-ci-definer-rpc.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/anonymous-auth-privilege-boundary.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/dine-in-order-support.sql"

"${PSQL[@]}" -f "$ROOT_DIR/db/tests/restaurant-modifier-rls.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/menu-item-ingredient-checkout.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/platform-admin-moderation.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/restaurant-publication-readiness.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/order-submission-rate-limit.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/catalog-image-storage.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/platform-admin-role-management.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/platform-admin-operational-overview.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/platform-role-audit-rls-performance.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/manual-transfer-payment.sql"

echo "Running two parallel retry submissions with one request key"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/secure-checkout-ci-concurrency-seed.sql" >/dev/null
checkout_call() {
  "${PSQL[@]}" -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',false); SELECT public.submit_order('92000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000001','Concurrent Customer','0500000000','CI Test Address','Concurrent retry','[{\"menu_item_id\":\"95000000-0000-4000-8000-000000000001\",\"quantity\":1}]'::jsonb,'97000000-0000-4000-8000-000000000001');" | tail -n 1
}
checkout_call >"$WORK_DIR/result-a" &
PID_A=$!
checkout_call >"$WORK_DIR/result-b" &
PID_B=$!
wait "$PID_A"
wait "$PID_B"
ORDER_A=$(cat "$WORK_DIR/result-a")
ORDER_B=$(cat "$WORK_DIR/result-b")
[[ -n "$ORDER_A" ]]
[[ "$ORDER_A" == "$ORDER_B" ]]
ORDER_COUNT=$("${PSQL[@]}" -qAt -c "SELECT count(*) FROM public.orders WHERE customer_id='91000000-0000-4000-8000-000000000001' AND request_key='97000000-0000-4000-8000-000000000001';")
[[ "$ORDER_COUNT" == "1" ]]
echo "PASS: parallel retries returned order $ORDER_A and created exactly one order row."

echo "Verifying reverse migration chain on the disposable cluster"
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261223120000_manual_transfer_payment_foundation.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261222140000_optimize_platform_role_audit_rls.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261222130000_platform_admin_operational_overview.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261222120000_platform_admin_role_management.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261222100000_catalog_image_storage.sql" >/dev/null
# The ingredient snapshot contract repair and per-account order rate limit are
# intentionally forward-only. This disposable rollback follows the same reviewed
# sequence as CI and removes their dependent objects with the base schema.
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261221210000_platform_admin_publication_readiness_metrics.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261221200000_publication_guard_advisory_lock.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261221190000_restaurant_publication_readiness_guard.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261221180000_platform_admin_moderation.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261221170000_menu_item_ingredient_customization.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261221160000_dine_in_order_support.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261221144500_restrict_anonymous_restaurant_admin.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261221143000_order_foreign_key_indexes.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261221142500_consolidate_order_read_policies.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/202612200004_order_status_audit.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/202612200003_restaurant_delivery_lifecycle.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/202612200002_customer_addresses.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/202612200001_create_auth_user_profile_trigger.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/202612190007_restaurant_creation_rate_limit.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/restaurant-creation-rate-limit-rollback.sql"
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261217131300_least_privilege_public_acl.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261217131200_harden_function_acl.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261217131100_harden_checkout_and_currency.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261217131000_secure_order_storage.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261217130942_dawqly_currency_fk_index.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/rollback/20261217130527_dawqly_phase2_initial_schema.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/secure-checkout-ci-rollback-verify.sql"

echo "PASS: full current migration chain, SQL/RLS/ACL/checkout/readiness/rate-limit/concurrency tests and supported rollback checks completed."
echo "Disposable PostgreSQL cluster will now be removed."
