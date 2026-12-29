import { asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import type {
    RunningSweep,
    SweepQueueCounts,
    SweepRunRepository,
    SweepRunSummary,
    SweepTotals,
} from "../../../core/ports/sweep-run-repository.js";
import { INCREMENT_SWEEP_RUN_TOTALS_SQL } from "../drizzle/queries.js";
import { sweepQueue, sweepRuns } from "../drizzle/schema.js";

export class DrizzleSweepRunRepository implements SweepRunRepository {
    constructor(
        private readonly db: NodePgDatabase,
        private readonly pool: Pool,
    ) {}

    async create(userId: string): Promise<{ id: string }> {
        const [row] = await this.db
            .insert(sweepRuns)
            .values({ userId })
            .returning({ id: sweepRuns.id });
        return row;
    }

    async findOldestRunning(): Promise<RunningSweep | null> {
        const [row] = await this.db
            .select({ id: sweepRuns.id, userId: sweepRuns.userId })
            .from(sweepRuns)
            .where(eq(sweepRuns.status, "running"))
            .orderBy(asc(sweepRuns.startedAt))
            .limit(1);
        return row ?? null;
    }

    async incrementTotals(sweepId: string, delta: SweepTotals): Promise<void> {
        await this.pool.query(INCREMENT_SWEEP_RUN_TOTALS_SQL, [
            sweepId,
            delta.auto,
            delta.pending,
            delta.skip,
            delta.failed,
        ]);
    }

    async listRecentForUser(userId: string, limit: number): Promise<SweepRunSummary[]> {
        const runs = await this.db
            .select()
            .from(sweepRuns)
            .where(eq(sweepRuns.userId, userId))
            .orderBy(desc(sweepRuns.startedAt))
            .limit(limit);
        if (runs.length === 0) {
            return [];
        }

        const counts = await this.db
            .select({ sweepId: sweepQueue.sweepId, status: sweepQueue.status, count: count() })
            .from(sweepQueue)
            .where(inArray(sweepQueue.sweepId, runs.map((run) => run.id)))
            .groupBy(sweepQueue.sweepId, sweepQueue.status);

        return runs.map((run) => {
            const queue: SweepQueueCounts = { pending: 0, running: 0, done: 0, failed: 0 };
            for (const row of counts) {
                if (row.sweepId === run.id) {
                    queue[row.status] = row.count;
                }
            }
            const totals = run.totals as Partial<SweepTotals>;
            return {
                id: run.id,
                status: run.status,
                totals: {
                    auto: totals.auto ?? 0,
                    pending: totals.pending ?? 0,
                    skip: totals.skip ?? 0,
                    failed: totals.failed ?? 0,
                },
                queue,
                startedAt: run.startedAt,
                finishedAt: run.finishedAt,
            };
        });
    }

    async markCompleted(sweepId: string): Promise<void> {
        await this.db
            .update(sweepRuns)
            .set({ status: "completed", finishedAt: sql`now()` })
            .where(eq(sweepRuns.id, sweepId));
    }
}
