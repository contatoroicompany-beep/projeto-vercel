import { pathToFileURL } from "node:url";
import Fastify from "fastify";
import type { FastifyInstance } from "fastify";
import { createRemoteJWKSet } from "jose";
import type { JWTVerifyGetKey } from "jose";
import { ZodError } from "zod";
import { env } from "../../config/env.js";
import {
    AuthenticationError,
    MLAccountNotLinkedError,
    MLApiError,
    MLAuthError,
    OAuthStateError,
    OperationStoppedError,
} from "../../core/domain/errors.js";
import type { EnqueueSweepDeps } from "../../core/use-cases/enqueue-sweep.js";
import type { BulkExitDeps } from "../../core/use-cases/bulk-exit-dry-run.js";
import type { MLAccountRepository } from "../../core/ports/ml-account-repository.js";
import type { MLCredentialsRepository } from "../../core/ports/ml-credentials-repository.js";
import type { PricingRepository } from "../../core/ports/pricing-repository.js";
import type { MLListingsClient } from "../../core/ports/ml-listings-client.js";
import type { ListingSettingsRepository } from "../../core/ports/listing-settings-repository.js";
import type { OperationSettingsRepository } from "../../core/ports/operation-settings-repository.js";
import { DrizzleOperationSettingsRepository } from "../../infra/db/repositories/drizzle-operation-settings-repository.js";
import type { PricingSettingsRepository } from "../../core/ports/pricing-settings-repository.js";
import type { ScenarioRepository } from "../../core/ports/scenario-repository.js";
import type { MLOrdersClient } from "../../core/ports/ml-orders-client.js";
import type { SalesRepository } from "../../core/ports/sales-repository.js";
import type { ProductRepository } from "../../core/ports/product-repository.js";
import type { StockRepository } from "../../core/ports/stock-repository.js";
import type { PickingRepository } from "../../core/ports/picking-repository.js";
import type { FinanceRepository } from "../../core/ports/finance-repository.js";
import type { SweepRunRepository } from "../../core/ports/sweep-run-repository.js";
import { createDbClient } from "../../infra/db/drizzle/client.js";
import { DrizzleMLAccountRepository } from "../../infra/db/repositories/drizzle-ml-account-repository.js";
import { DrizzleMLCredentialsRepository } from "../../infra/db/repositories/drizzle-ml-credentials-repository.js";
import { DrizzleListingSettingsRepository } from "../../infra/db/repositories/drizzle-listing-settings-repository.js";
import { SheetPricingRepository } from "../../core/use-cases/listing-sheets.js";
import { DrizzlePricingSettingsRepository } from "../../infra/db/repositories/drizzle-pricing-settings-repository.js";
import { DrizzleSalesRepository } from "../../infra/db/repositories/drizzle-sales-repository.js";
import { DrizzleProductRepository } from "../../infra/db/repositories/drizzle-product-repository.js";
import { DrizzleStockRepository } from "../../infra/db/repositories/drizzle-stock-repository.js";
import { DrizzlePickingRepository } from "../../infra/db/repositories/drizzle-picking-repository.js";
import { DrizzleFinanceRepository } from "../../infra/db/repositories/drizzle-finance-repository.js";
import { DrizzleScenarioRepository } from "../../infra/db/repositories/drizzle-scenario-repository.js";
import { DrizzleSweepRunRepository } from "../../infra/db/repositories/drizzle-sweep-run-repository.js";
import { DrizzleQueueRepository } from "../../infra/db/repositories/drizzle-queue-repository.js";
import { DrizzleAccountControlsRepository } from "../../infra/db/repositories/drizzle-account-controls-repository.js";
import type { AccountControlsRepository } from "../../core/ports/account-controls-repository.js";
import { registerControlsRoutes } from "./routes/controls.js";
import { registerAdsRoutes } from "./routes/ads.js";
import { DrizzleAdsRepository } from "../../infra/db/repositories/drizzle-ads-repository.js";
import type { AdsRepository } from "../../core/ports/ads-repository.js";
import { DrizzleAuditLogRepository } from "../../infra/db/repositories/drizzle-audit-log-repository.js";
import { HttpMLApiClient } from "../../infra/ml/http-ml-api-client.js";
import { HttpMLAuthTokenProvider } from "../../infra/ml/http-ml-auth-token-provider.js";
import { supabaseJwksUrl } from "./auth.js";
import { registerOAuthRoutes } from "./routes/oauth.js";
import { registerSweepRoutes } from "./routes/sweep.js";
import { registerBulkActionsRoutes } from "./routes/bulk-actions.js";
import { registerScenarioRoutes } from "./routes/scenarios.js";
import { registerActionLogRoutes } from "./routes/action-log.js";
import { registerMlAccountRoutes } from "./routes/ml-account.js";
import { registerMlCredentialsRoutes } from "./routes/ml-credentials.js";
import { registerMlItemsRoutes } from "./routes/ml-items.js";
import { registerPricingSettingsRoutes } from "./routes/pricing-settings.js";
import { registerSalesRoutes } from "./routes/sales.js";
import { registerProductRoutes } from "./routes/products.js";
import { registerStockRoutes } from "./routes/stock.js";
import { registerPickingRoutes } from "./routes/picking.js";
import { registerFinanceRoutes } from "./routes/finance.js";
import { registerListingSheetRoutes } from "./routes/listing-sheets.js";
import { registerOperationRoutes } from "./routes/operation.js";
import { registerAiRoutes } from "./routes/ai.js";
import type { ListingCopywriter } from "../../core/ports/listing-copywriter.js";
import type { AiUsageRepository } from "../../core/ports/ai-usage-repository.js";
import type { MLListingContentClient } from "../../core/ports/ml-listing-content-client.js";
import { ClaudeListingCopywriter } from "../../infra/ai/claude-listing-copywriter.js";
import { DrizzleAiUsageRepository } from "../../infra/db/repositories/drizzle-ai-usage-repository.js";
import { DrizzleExtensionTokenRepository } from "../../infra/db/repositories/drizzle-extension-token-repository.js";
import type { ExtensionTokenRepository } from "../../core/ports/extension-token-repository.js";

export interface ApiDeps extends EnqueueSweepDeps, BulkExitDeps {
    mlAccountRepository: MLAccountRepository;
    mlCredentialsRepository: MLCredentialsRepository;
    mlListingsClient: MLListingsClient;
    pricingRepository: PricingRepository;
    pricingSettingsRepository: PricingSettingsRepository;
    listingSettingsRepository: ListingSettingsRepository;
    operationSettingsRepository: OperationSettingsRepository;
    mlListingContentClient: MLListingContentClient;
    listingCopywriter: ListingCopywriter;
    aiUsageRepository: AiUsageRepository;
    extensionTokenRepository: ExtensionTokenRepository;
    // The sweep use cases only need a read subset of these; the painel routes need all of it.
    scenarioRepository: ScenarioRepository;
    sweepRunRepository: SweepRunRepository;
    salesRepository: SalesRepository;
    mlOrdersClient: MLOrdersClient;
    productRepository: ProductRepository;
    stockRepository: StockRepository;
    pickingRepository: PickingRepository;
    financeRepository: FinanceRepository;
    accountControlsRepository: AccountControlsRepository;
    adsRepository: AdsRepository;
}

export interface ApiConfig {
    getKey: JWTVerifyGetKey;
    /** Expected `iss` claim for session JWTs — `${SUPABASE_URL}/auth/v1`. */
    issuer: string;
    /** Expected `aud` claim for session JWTs — `"authenticated"` for Supabase. */
    audience: string;
    stateSecret: string;
    /** Origin of the web app (apps/web) — the OAuth callback redirects back to `${webAppUrl}/ml-account`. */
    webAppUrl: string;
    /** Global — same callback endpoint for every user's credential. */
    mlRedirectUri: string;
    mlApiBaseUrl?: string;
    mlAuthBaseUrl?: string;
    logger?: boolean;
    /** Enables GET /internal/cron/tick (scheduled sweeps) when set. */
    cronSecret?: string;
}

export function buildServer(deps: ApiDeps, config: ApiConfig): FastifyInstance {
    const app = Fastify({ logger: config.logger ?? true });

    app.get("/health", async () => ({ status: "ok" }));

    registerOAuthRoutes(app, {
        mlAccountRepository: deps.mlAccountRepository,
        mlCredentialsRepository: deps.mlCredentialsRepository,
    }, {
        getKey: config.getKey,
        issuer: config.issuer,
        audience: config.audience,
        stateSecret: config.stateSecret,
        redirectUri: config.mlRedirectUri,
        mlApiBaseUrl: config.mlApiBaseUrl,
        mlAuthBaseUrl: config.mlAuthBaseUrl,
        webAppUrl: config.webAppUrl,
    });

    registerSweepRoutes(app, deps, {
        getKey: config.getKey,
        issuer: config.issuer,
        audience: config.audience,
        cronSecret: config.cronSecret,
    });
    registerBulkActionsRoutes(app, deps, { getKey: config.getKey, issuer: config.issuer, audience: config.audience });
    registerScenarioRoutes(
        app,
        { scenarioRepository: deps.scenarioRepository },
        { getKey: config.getKey, issuer: config.issuer, audience: config.audience },
    );
    registerActionLogRoutes(
        app,
        { auditLogRepository: deps.auditLogRepository },
        { getKey: config.getKey, issuer: config.issuer, audience: config.audience },
    );
    registerMlAccountRoutes(
        app,
        { mlAccountRepository: deps.mlAccountRepository, mlCredentialsRepository: deps.mlCredentialsRepository },
        { getKey: config.getKey, issuer: config.issuer, audience: config.audience },
    );
    registerMlCredentialsRoutes(
        app,
        { mlCredentialsRepository: deps.mlCredentialsRepository },
        { getKey: config.getKey, issuer: config.issuer, audience: config.audience },
    );
    registerMlItemsRoutes(
        app,
        {
            mlAccountRepository: deps.mlAccountRepository,
            mlAuthTokenProvider: deps.mlAuthTokenProvider,
            mlListingsClient: deps.mlListingsClient,
            mlApiClient: deps.mlApiClient,
            pricingRepository: deps.pricingRepository,
        },
        { getKey: config.getKey, issuer: config.issuer, audience: config.audience },
    );

    registerPricingSettingsRoutes(
        app,
        { pricingSettingsRepository: deps.pricingSettingsRepository, pricingRepository: deps.pricingRepository },
        { getKey: config.getKey, issuer: config.issuer, audience: config.audience },
    );
    registerSalesRoutes(app, deps, { getKey: config.getKey, issuer: config.issuer, audience: config.audience });
    registerProductRoutes(app, deps, { getKey: config.getKey, issuer: config.issuer, audience: config.audience });
    registerStockRoutes(app, deps, { getKey: config.getKey, issuer: config.issuer, audience: config.audience });
    registerPickingRoutes(app, deps, { getKey: config.getKey, issuer: config.issuer, audience: config.audience });
    registerFinanceRoutes(app, deps, { getKey: config.getKey, issuer: config.issuer, audience: config.audience });
    registerListingSheetRoutes(app, deps, { getKey: config.getKey, issuer: config.issuer, audience: config.audience });
    registerOperationRoutes(app, deps, { getKey: config.getKey, issuer: config.issuer, audience: config.audience });
    registerAiRoutes(app, deps, { getKey: config.getKey, issuer: config.issuer, audience: config.audience });
    registerAdsRoutes(app, deps, { getKey: config.getKey, issuer: config.issuer, audience: config.audience });
    registerControlsRoutes(app, deps, { getKey: config.getKey, issuer: config.issuer, audience: config.audience });

    app.setErrorHandler((err, _request, reply) => {
        if (err instanceof AuthenticationError) {
            return reply.status(401).send({ error: err.message });
        }
        if (err instanceof OperationStoppedError) {
            return reply.status(423).send({ error: "stopped" });
        }
        if (err instanceof OAuthStateError) {
            return reply.status(400).send({ error: err.message });
        }
        if (err instanceof ZodError) {
            return reply.status(400).send({ error: "validation_failed", issues: err.issues });
        }
        if (err instanceof MLAccountNotLinkedError) {
            return reply.status(409).send({ error: "ml_account_not_linked" });
        }
        if (err instanceof MLApiError || err instanceof MLAuthError) {
            app.log.error(err);
            return reply.status(502).send({ error: "ml_upstream_error" });
        }
        app.log.error(err);
        return reply.status(500).send({ error: "internal_error" });
    });

    return app;
}

/** Production wiring shared by the local server (main) and the Vercel function (vercel.ts). */
export function createApiDeps(): ApiDeps {
    const { db, pool } = createDbClient();
    const mlAccountRepository = new DrizzleMLAccountRepository(db);
    const mlCredentialsRepository = new DrizzleMLCredentialsRepository(db);
    const mlApiClient = new HttpMLApiClient(env.ML_API_BASE_URL);
    const listingSettingsRepository = new DrizzleListingSettingsRepository(db);
    const productRepository = new DrizzleProductRepository(db);
    const salesRepository = new DrizzleSalesRepository(db);
    const pricingSettingsRepository = new DrizzlePricingSettingsRepository(db);
    const stockRepository = new DrizzleStockRepository(db);

    const deps: ApiDeps = {
        mlAccountRepository,
        mlCredentialsRepository,
        scenarioRepository: new DrizzleScenarioRepository(db),
        sweepRunRepository: new DrizzleSweepRunRepository(db, pool),
        queueRepository: new DrizzleQueueRepository(db, pool),
        mlAuthTokenProvider: new HttpMLAuthTokenProvider(mlAccountRepository, mlCredentialsRepository, {
            baseUrl: env.ML_API_BASE_URL,
        }),
        mlApiClient,
        mlListingsClient: mlApiClient,
        pricingRepository: new SheetPricingRepository({
            listingSettingsRepository,
            productRepository,
            stockRepository,
            salesRepository,
            pricingSettingsRepository,
        }),
        pricingSettingsRepository,
        listingSettingsRepository,
        operationSettingsRepository: new DrizzleOperationSettingsRepository(db),
        mlListingContentClient: mlApiClient,
        listingCopywriter: new ClaudeListingCopywriter(),
        aiUsageRepository: new DrizzleAiUsageRepository(db),
        extensionTokenRepository: new DrizzleExtensionTokenRepository(db),
        salesRepository,
        mlOrdersClient: mlApiClient,
        productRepository,
        stockRepository,
        pickingRepository: new DrizzlePickingRepository(db),
        financeRepository: new DrizzleFinanceRepository(db),
        auditLogRepository: new DrizzleAuditLogRepository(db),
        accountControlsRepository: new DrizzleAccountControlsRepository(db),
        adsRepository: new DrizzleAdsRepository(db),
    };
    return deps;
}

export function createApiConfig(): ApiConfig {
    return {
        getKey: createRemoteJWKSet(supabaseJwksUrl(env.SUPABASE_URL)),
        issuer: new URL("/auth/v1", env.SUPABASE_URL).toString(),
        audience: "authenticated",
        stateSecret: env.OAUTH_STATE_SECRET,
        webAppUrl: env.WEB_APP_URL,
        mlRedirectUri: env.ML_REDIRECT_URI,
        mlApiBaseUrl: env.ML_API_BASE_URL,
        cronSecret: env.CRON_SECRET,
    };
}

async function main(): Promise<void> {
    const app = buildServer(createApiDeps(), createApiConfig());
    await app.listen({ port: env.PORT, host: "0.0.0.0" });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch((err) => {
        console.error(err);
        process.exitCode = 1;
    });
}
