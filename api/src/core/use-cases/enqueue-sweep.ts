import type { MLAccountRepository } from "../ports/ml-account-repository.js";
import type { EnqueueItem, QueueRepository } from "../ports/queue-repository.js";
import type { Scenario, ScenarioRepository } from "../ports/scenario-repository.js";
import type { SweepRunRepository } from "../ports/sweep-run-repository.js";

export interface EnqueueSweepDeps {
    scenarioRepository: Pick<ScenarioRepository, "listActiveScenarios" | "listItemsForScenario">;
    sweepRunRepository: Omit<SweepRunRepository, "listRecentForUser">;
    queueRepository: QueueRepository;
    mlAccountRepository: Pick<MLAccountRepository, "listLinkedUserIds">;
}

export interface EnqueueSweepResult {
    sweepsCreated: number;
    itemsEnqueued: number;
    usersSkippedNoAccount: number;
}

export async function enqueueSweep(
    deps: EnqueueSweepDeps,
    userId?: string,
): Promise<EnqueueSweepResult> {
    const activeScenarios = await deps.scenarioRepository.listActiveScenarios(userId);

    const scenariosByUser = new Map<string, Scenario[]>();
    for (const scenario of activeScenarios) {
        const existing = scenariosByUser.get(scenario.userId) ?? [];
        existing.push(scenario);
        scenariosByUser.set(scenario.userId, existing);
    }

    const linkedUserIds =
        scenariosByUser.size === 0
            ? new Set<string>()
            : await deps.mlAccountRepository.listLinkedUserIds([...scenariosByUser.keys()]);

    let sweepsCreated = 0;
    let itemsEnqueued = 0;
    let usersSkippedNoAccount = 0;

    for (const [userId, scenarios] of scenariosByUser) {
        if (!linkedUserIds.has(userId)) {
            usersSkippedNoAccount++;
            continue;
        }

        const pending: Array<Omit<EnqueueItem, "sweepId">> = [];
        for (const scenario of scenarios) {
            const mlbs = await deps.scenarioRepository.listItemsForScenario(scenario.id);
            for (const mlb of mlbs) {
                pending.push({ userId, scenarioId: scenario.id, mlb });
            }
        }
        if (pending.length === 0) {
            continue;
        }

        const { id: sweepId } = await deps.sweepRunRepository.create(userId);
        const items: EnqueueItem[] = pending.map((item) => ({ ...item, sweepId }));
        await deps.queueRepository.enqueue(items);

        sweepsCreated++;
        itemsEnqueued += items.length;
    }

    return { sweepsCreated, itemsEnqueued, usersSkippedNoAccount };
}
