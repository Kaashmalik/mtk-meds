# Restore drill (quarterly)

**Goal:** prove we can rebuild a pharmacy's cloud data from a backup, unchanged. Master plan §5: pre-production and quarterly drills; cloud restore never covers bills that never left a till (those use the till's encrypted recovery export).

## What "passed" means
Every business table in the restored copy has the **same row count and content hash** as the source (`ops.restore_fingerprint()`), the append-only rules still block deletes, and the restored database accepts the next migration.

## Automated rehearsal (every CI run)
`packages/server/test/e2e-ops.test.ts` seeds a pharmacy, syncs a real sale, dumps and restores the database, and compares fingerprints. It also proves a single deleted row is detected.

## Production drill (each quarter, ~1 hour)
1. Pick a quiet hour (after counters close). Tell the on-call channel the drill has started.
2. Create an **empty** scratch database (separate Supabase project or a local `postgres:17` container). Never restore over production.
3. Choose the backup to test — the most recent platform backup and its saved fingerprint file:
   ```bash
   SOURCE_URL=… SCRATCH_URL=… BACKUP_FILE=backup.dump SOURCE_FINGERPRINT=backup.fingerprint.txt \
     bash scripts/restore-drill.sh
   ```
   Without `BACKUP_FILE` the script takes a fresh dump, which rehearses the procedure but does not test the stored backup — use that only for the first drill.
4. The script refuses a non-empty scratch database, restores, compares fingerprints, prints the diff on failure and records the result in `ops.job_runs` (`restore_drill`). The alert `job:restore_drill:overdue` clears on success.
5. Restore a sample of Storage objects (Rx files) from their separate backup and open three of them.
6. Time the whole thing; record restore duration vs. the RTO we publish (pilot: disclose honestly; paid target RTO ≤ 4 h, RPO ≤ 15 min only once measured).
7. Delete the scratch database. Write the drill note below.

The backup job must save `select * from ops.restore_fingerprint()` output (psql `-qAtX -F '|'`) next to each dump, taken in the same quiet window.

## Drill log

| Date | Backup tested | Tables | Result | Restore time | Run by | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
