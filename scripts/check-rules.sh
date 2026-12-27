#!/bin/bash
# Runs the access checks on a throwaway database of a local Postgres. Usage: PSQL="psql -U postgres" scripts/check-rules.sh
set -e; cd "$(dirname "$0")/.."; P=${PSQL:-psql}; DB=blue_gate_check
$P -qc "drop database if exists $DB" -c "create database $DB" postgres
ALL=$(mktemp); chmod 644 "$ALL"; cat migrations/*.sql > "$ALL"
trap 'rm -f "$ALL"; $P -qc "drop database if exists $DB" -c "drop role if exists anon" -c "drop role if exists authenticated" postgres' EXIT
$P -qtA -v ON_ERROR_STOP=1 -v migration="$ALL" -f "$PWD/scripts/check-rules.sql" $DB 2>&1 | grep -E 'ok  |FAILED|ERROR' ; [ "${PIPESTATUS[0]}" = 0 ]
