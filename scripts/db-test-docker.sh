#!/usr/bin/env bash
# Run all migrations + database tests in a throwaway PostgreSQL 17 container.
set -euo pipefail
cd "$(dirname "$0")/.."
NAME=mtk-db-test
docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=test postgres:17-alpine >/dev/null
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
for _ in $(seq 1 60); do docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 1
run() { docker exec -i "$NAME" psql -v ON_ERROR_STOP=1 -q -U postgres -d postgres; }
run < supabase/tests/00_supabase_shim.sql
for f in supabase/migrations/*.sql; do echo "migrate: $f"; run < "$f"; done
for f in supabase/tests/1*.sql; do echo "test: $f"; run < "$f"; done
