import { and, eq, inArray, lt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import type {
    EnqueueItem,
    QueueItem,
    QueueRepository,
} from "../../../core/ports/queue-repository.js";
import { CLAIM_SWEEP_QUEUE_BATCH_SQL } from "../drizzle/queries.js";
import { sweepQueue } from "../drizzle/schema.js";

interface ClaimRow {
    id: number;
    user_id: string;
    sweep_id: string;
    scenario_id: string;
    mlb: string;
    status: QueueItem["status"];
    attempts: number;
    last_error: string | null;
    claimed_at: Date | null;
}

export class DrizzleQueueRepository implements QueueRepository {
    constructor(
        private readonly db: NodePgDatabase,
        private readonly pool: Pool,
    ) {}

    async enqueue(items: EnqueueItem[]): Promise<void> {
        if (items.length === 0) {
            return;
        }
        await this.db.insert(sweepQueue).values(
            items.map((item) => ({
                userId: item.userId,
                sweepId: item.sweepId,
                scenarioId: item.scenarioId,
                mlb: item.mlb,
            })),
        );
    }

    async claimBatch(sweepId: string, limit: number): Promise<QueueItem[]> {
        const result = await this.pool.query<ClaimRow>(
            CLAIM_SWEEP_QUEUE_BATCH_SQL,
            [sweepId, limit],
        );
        return result.rows.map((row) => ({
            id: row.id,
            userId: row.user_id,
            sweepId: row.sweep_id,
            scenarioId: row.scenario_id,
            mlb: row.mlb,
            status: row.status,
            attempts: row.attempts,
            lastError: row.last_error,
            claimedAt: row.claimed_at,
        }));
    }

    async markDone(id: number): Promise<void> {
        await this.db
            .update(sweepQueue)
            .set({ status: "done", updatedAt: new Date() })
            .where(eq(sweepQueue.id, id));
    }

    async markFailed(id: number, error: string): Promise<void> {
        await this.db
            .update(sweepQueue)
            .set({
                status: "failed",
                lastError: error,
                attempts: sql`${sweepQueue.attempts} + 1`,
                updatedAt: new Date(),
            })
            .where(eq(sweepQueue.id, id));
    }

    async requeueStale(sweepId: string, olderThanMs: number): Promise<number> {
        const cutoff = new Date(Date.now() - olderThanMs);
        const requeued = await this.db
            .update(sweepQueue)
            .set({ status: "pending", claimedAt: null, updatedAt: new Date() })
            .where(and(eq(sweepQueue.sweepId, sweepId), eq(sweepQueue.status, "running"), lt(sweepQueue.claimedAt, cutoff)))
            .returning({ id: sweepQueue.id });
        return requeued.length;
    }

    async release(ids: number[]): Promise<void> {
        if (ids.length === 0) return;
        await this.db
            .update(sweepQueue)
            .set({ status: "pending", claimedAt: null, updatedAt: new Date() })
            // Só o que ainda está "em andamento": nunca desfaz um item já concluído.
            .where(and(inArray(sweepQueue.id, ids), eq(sweepQueue.status, "running")));
    }

    async countOpen(sweepId: string): Promise<number> {
        const [row] = await this.db
            .select({ total: sql<number>`count(*)::int` })
            .from(sweepQueue)
            .where(and(eq(sweepQueue.sweepId, sweepId), inArray(sweepQueue.status, ["pending", "running"])));
        return row?.total ?? 0;
    }
}
