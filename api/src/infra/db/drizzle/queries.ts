// src/infra/db/drizzle/queries.ts
// Raw SQL for the atomic queue claim (handoff.md §3): a single conditional
// UPDATE, not an advisory lock — safe under a transaction-mode pooler.
// $1 = sweep_id, $2 = batch limit.
export const CLAIM_SWEEP_QUEUE_BATCH_SQL = `
  UPDATE sweep_queue
  SET status = 'running', claimed_at = now(), updated_at = now()
  WHERE id IN (
    SELECT id FROM sweep_queue
    WHERE status = 'pending' AND sweep_id = $1
    ORDER BY id
    LIMIT $2
    FOR UPDATE SKIP LOCKED
  )
  RETURNING *;
`;

// Atomic jsonb increment for sweep_runs.totals (handoff.md §3 pattern): a single
// UPDATE, not a SELECT+UPDATE in JS — avoids losing increments if two processes
// ever touched the same sweep_run (shouldn't happen under "one sweep per tick",
// but costs nothing to do right). $1 = sweep_id, $2..$5 = auto/pending/skip/failed
// deltas.
export const INCREMENT_SWEEP_RUN_TOTALS_SQL = `
  UPDATE sweep_runs
  SET totals = jsonb_build_object(
    'auto', COALESCE((totals->>'auto')::int, 0) + $2,
    'pending', COALESCE((totals->>'pending')::int, 0) + $3,
    'skip', COALESCE((totals->>'skip')::int, 0) + $4,
    'failed', COALESCE((totals->>'failed')::int, 0) + $5
  )
  WHERE id = $1;
`;
