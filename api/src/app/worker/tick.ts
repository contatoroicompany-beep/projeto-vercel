import { pathToFileURL } from "node:url";
import { env } from "../../config/env.js";
import type { EnqueueSweepDeps } from "../../core/use-cases/enqueue-sweep.js";
import { enqueueSweep } from "../../core/use-cases/enqueue-sweep.js";
import type { RunSweepTickDeps } from "../../core/use-cases/run-sweep-tick.js";
import { runSweepTick } from "../../core/use-cases/run-sweep-tick.js";
import { createDbClient } from "../../infra/db/drizzle/client.js";
import { DrizzleAuditLogRepository } from "../../infra/db/repositories/drizzle-audit-log-repository.js";
import { DrizzleMLAccountRepository } from "../../infra/db/repositories/drizzle-ml-account-repository.js";
import { DrizzleMLCredentialsRepository } from "../../infra/db/repositories/drizzle-ml-credentials-repository.js";
import { DrizzleListingSettingsRepository } from "../../infra/db/repositories/drizzle-listing-settings-repository.js";
import { DrizzlePricingSettingsRepository } from "../../infra/db/repositories/drizzle-pricing-settings-repository.js";
import { DrizzleProductRepository } from "../../infra/db/repositories/drizzle-product-repository.js";
import { DrizzleStockRepository } from "../../infra/db/repositories/drizzle-stock-repository.js";
import { DrizzleSalesRepository } from "../../infra/db/repositories/drizzle-sales-repository.js";
import { SheetPricingRepository } from "../../core/use-cases/listing-sheets.js";
import { DrizzleAccountControlsRepository } from "../../infra/db/repositories/drizzle-account-controls-repository.js";
import { DrizzleQueueRepository } from "../../infra/db/repositories/drizzle-queue-repository.js";
import { DrizzleScenarioRepository } from "../../infra/db/repositories/drizzle-scenario-repository.js";
import { DrizzleSweepRunRepository } from "../../infra/db/repositories/drizzle-sweep-run-repository.js";
import { HttpMLApiClient } from "../../infra/ml/http-ml-api-client.js";
import { HttpMLAuthTokenProvider } from "../../infra/ml/http-ml-auth-token-provider.js";

export async function tick(deps: RunSweepTickDeps & EnqueueSweepDeps): Promise<void> {
    const running = await deps.sweepRunRepository.findOldestRunning();

    if (running !== null) {
        const result = await runSweepTick(running.id, deps);
        console.log(JSON.stringify({ action: "continued", sweepId: running.id, ...result }));
        return;
    }

    const { sweepsCreated, itemsEnqueued, usersSkippedNoAccount } = await enqueueSweep(deps);
    if (sweepsCreated === 0) {
        console.log(JSON.stringify({ action: "noop", usersSkippedNoAccount }));
        return;
    }

    const newlyCreated = await deps.sweepRunRepository.findOldestRunning();
    if (newlyCreated !== null) {
        const result = await runSweepTick(newlyCreated.id, deps);
        console.log(
            JSON.stringify({
                action: "enqueued_and_ran",
                sweepsCreated,
                itemsEnqueued,
                usersSkippedNoAccount,
                sweepId: newlyCreated.id,
                ...result,
            }),
        );
    }
}

async function main(): Promise<void> {
    const { db, pool } = createDbClient();
    const mlAccountRepository = new DrizzleMLAccountRepository(db);
    const mlCredentialsRepository = new DrizzleMLCredentialsRepository(db);

    const deps: RunSweepTickDeps & EnqueueSweepDeps = {
        mlAuthTokenProvider: new HttpMLAuthTokenProvider(mlAccountRepository, mlCredentialsRepository, {
            baseUrl: env.ML_API_BASE_URL,
        }),
        mlApiClient: new HttpMLApiClient(env.ML_API_BASE_URL),
        pricingRepository: new SheetPricingRepository({
            listingSettingsRepository: new DrizzleListingSettingsRepository(db),
            productRepository: new DrizzleProductRepository(db),
            stockRepository: new DrizzleStockRepository(db),
            salesRepository: new DrizzleSalesRepository(db),
            pricingSettingsRepository: new DrizzlePricingSettingsRepository(db),
        }),
        auditLogRepository: new DrizzleAuditLogRepository(db),
        accountControlsRepository: new DrizzleAccountControlsRepository(db),
        queueRepository: new DrizzleQueueRepository(db, pool),
        sweepRunRepository: new DrizzleSweepRunRepository(db, pool),
        scenarioRepository: new DrizzleScenarioRepository(db),
        mlAccountRepository,
    };

    try {
        await tick(deps);
    } finally {
        await pool.end();
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch((err) => {
        console.error(err);
        process.exitCode = 1;
    });
}
