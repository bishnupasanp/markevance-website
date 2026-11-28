#!/usr/bin/env bash
# Builds a throwaway Postgres database with Supabase stand-ins, applies every
# portal migration in order, then runs the existing and phase 1-2 access tests.
# Needs a local Postgres 16+ server. Set PGHOST/PGPORT/PGUSER as usual.
set -euo pipefail
cd "$(dirname "$0")/.."

db="portal_test_$$"
createdb "$db"
trap 'dropdb --if-exists "$db"' EXIT

run() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }

run -f tests/sql/supabase-stub.sql >/dev/null
migrations=(-f portal/schema.sql -f portal/admin.sql -f portal/phase-1-2.sql -f portal/phase-3-connectors.sql)
run "${migrations[@]}" >/dev/null 2>&1 || { run "${migrations[@]}"; exit 1; }
run -f tests/portal-admin.sql >/dev/null
echo 'Existing admin tests passed.'
run -f tests/sql/portal-phase-1-2.test.sql | grep 'PASSED'
run -f tests/sql/portal-phase-3.test.sql | grep 'PASSED'
