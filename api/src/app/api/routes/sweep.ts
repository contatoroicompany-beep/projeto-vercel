import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import type { EnqueueSweepDeps } from "../../../core/use-cases/enqueue-sweep.js";
import { enqueueSweep } from "../../../core/use-cases/enqueue-sweep.js";
import type { SweepRunRepository } from "../../../core/ports/sweep-run-repository.js";
import { runSweepTick, type RunSweepTickDeps } from "../../../core/use-cases/run-sweep-tick.js";
import { tick } from "../../worker/tick.js";
import { syncSales, type SyncSalesDeps } from "../../../core/use-cases/sync-sales.js";
import { refreshCatalogFromSales, type KitDeps } from "../../../core/use-cases/kits.js";
import { createVerifyAuth } from "../auth.js";

/** Of the function's 300 s: most for the sales/freight import, the rest for the sweep tick. */
const CRON_SYNC_BUDGET_MS = 200_000;

const runsQuerySchema = z.object({
    limit: z.coerce.number().int().positive().max(50).optional(),
});

export function registerSweepRoutes(
    app: FastifyInstance,
    deps: EnqueueSweepDeps & RunSweepTickDeps & SyncSalesDeps & KitDeps & { sweepRunRepository: SweepRunRepository },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string; cronSecret?: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    app.post("/sweep/trigger", { preHandler: verifyAuth }, async (request) => {
        return enqueueSweep(deps, request.userId!);
    });

    /**
     * Processes one batch (BATCH_LIMIT items, within the tick's time budget) of the caller's
     * oldest running sweep. The painel calls it in a loop while the sweep is on screen, so a
     * sweep progresses without a frequent cron — the claim is atomic, so overlapping calls
     * (or the cron) never process the same item twice.
     */
    app.post("/sweep/process", { preHandler: verifyAuth }, async (request) => {
        const runs = await deps.sweepRunRepository.listRecentForUser(request.userId!, 10);
        const running = runs.filter((run) => run.status === "running").at(-1);
        if (!running) {
            return { status: "idle" as const };
        }
        const result = await runSweepTick(running.id, deps);
        return { status: "processed" as const, sweepId: running.id, ...result };
    });

    /** Scheduled sweep (Vercel Cron). Disabled unless CRON_SECRET is configured. */
    app.get("/internal/cron/tick", async (request, reply) => {
        if (!config.cronSecret) {
            return reply.status(404).send({ error: "not_found" });
        }
        if (request.headers.authorization !== `Bearer ${config.cronSecret}`) {
            return reply.status(401).send({ error: "unauthorized" });
        }
        // Fresh sales and freight first, so the scheduled sweep decides on up-to-date margins.
        // The budget is split across users and leaves room for the sweep inside maxDuration.
        // A user whose import fails (e.g. missing orders permission) doesn't block the others.
        const users = await deps.salesRepository.listUsersWithMlAccount();
        const perUser = Math.max(15_000, Math.floor(CRON_SYNC_BUDGET_MS / Math.max(1, users.length)));
        for (const userId of users) {
            await syncSales(deps, userId, { timeBudgetMs: perUser })
                .then(() => refreshCatalogFromSales(deps, userId))
                .catch((error: unknown) => {
                    request.log.warn({ userId, err: error }, "scheduled sales sync failed");
                });
        }
        await tick(deps);
        return { status: "ok" };
    });

    app.get<{ Querystring: { limit?: string } }>("/sweep/runs", { preHandler: verifyAuth }, async (request) => {
        const { limit } = runsQuerySchema.parse(request.query);
        return deps.sweepRunRepository.listRecentForUser(request.userId!, limit ?? 10);
    });
}
