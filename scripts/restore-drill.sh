#!/usr/bin/env bash
# Quarterly restore drill (runbook: docs/runbooks/restore-drill.md).
#
#   SOURCE_URL   connection string of the database the backup came from (read-only use)
#   BACKUP_FILE  the backup to test (pg_dump custom format). If unset, a fresh dump of
#                SOURCE_URL is taken, which tests the procedure but not the stored backup.
#   SCRATCH_URL  an EMPTY throwaway database to restore into. Never production.
#
# Passes only when every business table in the restore has the same row count and
# content hash as the source at backup time. Records the result in ops.job_runs.
set -euo pipefail
: "${SOURCE_URL:?set SOURCE_URL}" "${SCRATCH_URL:?set SCRATCH_URL}"
if [ "$SOURCE_URL" = "$SCRATCH_URL" ]; then echo "SCRATCH_URL must not be the source database" >&2; exit 2; fi

work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
q() { psql "$1" -v ON_ERROR_STOP=1 -qAtX -F '|' -c "$2"; }
started=$(date -u +%Y-%m-%dT%H:%M:%SZ)

existing=$(q "$SCRATCH_URL" "select count(*) from pg_tables where schemaname = 'public'")
if [ "$existing" != "0" ]; then echo "SCRATCH_URL is not empty ($existing public tables); refusing" >&2; exit 2; fi

if [ -z "${BACKUP_FILE:-}" ]; then
  BACKUP_FILE="$work/source.dump"
  echo "taking a fresh dump of the source…"
  # Fingerprint inside the same snapshot as the dump is not possible across tools,
  # so take it immediately before; run the drill when the platform is quiet.
  q "$SOURCE_URL" "select * from ops.restore_fingerprint()" > "$work/source.txt"
  pg_dump "$SOURCE_URL" --format=custom --no-owner --no-privileges --file "$BACKUP_FILE"
else
  : "${SOURCE_FINGERPRINT:?with BACKUP_FILE, set SOURCE_FINGERPRINT to the fingerprint file saved by the backup job}"
  cp "$SOURCE_FINGERPRINT" "$work/source.txt"
fi

echo "restoring into scratch…"
pg_restore --dbname "$SCRATCH_URL" --no-owner --no-privileges --exit-on-error "$BACKUP_FILE"
q "$SCRATCH_URL" "select * from ops.restore_fingerprint()" > "$work/restored.txt"

if diff -u "$work/source.txt" "$work/restored.txt"; then
  tables=$(wc -l < "$work/restored.txt" | tr -d ' ')
  echo "RESTORE DRILL PASSED: $tables tables match"
  q "$SOURCE_URL" "select ops.record_job_run('restore_drill', 'ok', '$started', 'fingerprints match for $tables tables')"
else
  echo "RESTORE DRILL FAILED: fingerprints differ (see diff above)" >&2
  q "$SOURCE_URL" "select ops.record_job_run('restore_drill', 'failed', '$started', 'fingerprint mismatch')"
  exit 1
fi
