import type { QueueItem, QueueRepository } from "../ports/queue-repository.js";
import type { SweepRunRepository, SweepTotals } from "../ports/sweep-run-repository.js";
import type { ActOnProductDeps, ActOnProductResult } from "./act-on-product.js";
import { actOnProduct } from "./act-on-product.js";

const BATCH_LIMIT = 15;
const TIME_BUDGET_MS = 40_000;
const THROTTLE_MS = 500;

export interface RunSweepTickDeps extends ActOnProductDeps {
    queueRepository: QueueRepository;
    sweepRunRepository: Omit<SweepRunRepository, "listRecentForUser">;
}

export interface RunSweepTickResult {
    processed: number;
    auto: number;
    pending: number;
    skip: number;
    failed: number;
    completed: boolean;
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runSweepTick(
    sweepId: string,
    deps: RunSweepTickDeps,
): Promise<RunSweepTickResult> {
    await deps.queueRepository.requeueRemaining(sweepId);

    const batch: QueueItem[] = await deps.queueRepository.claimBatch(sweepId, BATCH_LIMIT);
    if (batch.length === 0) {
        await deps.sweepRunRepository.markCompleted(sweepId);
        return { processed: 0, auto: 0, pending: 0, skip: 0, failed: 0, completed: true };
    }

    const startedAt = Date.now();
    const delta: SweepTotals = { auto: 0, pending: 0, skip: 0, failed: 0 };
    let processed = 0;

    try {
        for (const item of batch) {
            if (Date.now() - startedAt >= TIME_BUDGET_MS) {
                break;
            }
            // Parada geral: o que ainda está na fila não é processado; volta para a fila (abaixo).
            if ((await deps.accountControlsRepository.get(item.userId)).stopAll) {
                break;
            }

            let result: ActOnProductResult | undefined;
            let error: unknown;
            try {
                result = await actOnProduct(
                    {
                        mlb: item.mlb,
                        userId: item.userId,
                        scenarioId: item.scenarioId,
                        sweepId: item.sweepId,
                    },
                    deps,
                );
            } catch (err) {
                error = err;
            }

            if (result !== undefined) {
                delta.auto += result.auto;
                delta.pending += result.pending;
                delta.skip += result.skip;
                await deps.queueRepository.markDone(item.id);
            } else {
                delta.failed++;
                const message = error instanceof Error ? error.message : String(error);
                await deps.queueRepository.markFailed(item.id, message.slice(0, 500));
            }

            processed++;
            if (processed < batch.length) {
                await sleep(THROTTLE_MS);
            }
        }

        if (processed < batch.length) {
            await deps.queueRepository.requeueRemaining(sweepId);
        }
    } finally {
        await deps.sweepRunRepository.incrementTotals(sweepId, delta);
    }

    return { processed, ...delta, completed: false };
}
