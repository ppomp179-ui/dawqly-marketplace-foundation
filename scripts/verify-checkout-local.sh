#!/usr/bin/env bash
# Disposable, network-isolated PostgreSQL verification for the review-only checkout SQL.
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
echo "Local server: $("$PG_BIN/postgres" --version); Unix socket only; no TCP listener."
echo "Applying review-only migrations to disposable cluster $CLUSTER_DIR"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/local-auth-bootstrap.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/migrations/202612160001_phase2_foundation.sql" >/dev/null
"${PSQL[@]}" -f "$ROOT_DIR/db/migrations/202612170002_secure_order_storage.sql" >/dev/null

echo "Running schema, RLS and RPC ACL smoke checks"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/secure-checkout-ci-smoke.sql"
echo "Running synthetic tenant isolation and checkout integration checks"
"${PSQL[@]}" -f "$ROOT_DIR/db/tests/secure-checkout-ci-integration.sql"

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
echo "PASS: all main-branch disposable checkout checks completed; cluster will be removed."
