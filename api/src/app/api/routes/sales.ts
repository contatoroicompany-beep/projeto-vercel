import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import { MLApiError } from "../../../core/domain/errors.js";
import { toCents } from "../../../core/domain/money.js";
import type { PricingSettingsRepository } from "../../../core/ports/pricing-settings-repository.js";
import { importCosts } from "../../../core/use-cases/import-costs.js";
import { refreshCatalogFromSales, type KitDeps } from "../../../core/use-cases/kits.js";
import { historyStart, SALES_HISTORY_DAYS, syncSales, type SyncSalesDeps } from "../../../core/use-cases/sync-sales.js";
import { createVerifyAuth } from "../auth.js";

const MAX_IMPORT_ROWS = 2000;

const importSchema = z.object({
    rows: z
        .array(
            z.object({
                key: z.string().trim().min(1).max(120),
                cost: z.number().int().min(0).max(100_000_000).transform((value) => toCents(value)),
            }),
        )
        .min(1)
        .max(MAX_IMPORT_ROWS),
    dryRun: z.boolean().default(true),
});

export function registerSalesRoutes(
    app: FastifyInstance,
    deps: SyncSalesDeps & KitDeps & { pricingSettingsRepository: PricingSettingsRepository },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    /** Runs one bounded chunk of the import; the painel calls it in a loop until `done`. */
    app.post<{ Body: { restart?: unknown } | null }>("/sales/sync", { preHandler: verifyAuth }, async (request, reply) => {
        try {
            // restart: re-import the whole window from scratch (idempotent; fixes a bad import).
            const result = await syncSales(deps, request.userId!, { restart: request.body?.restart === true });
            // New SKUs (and new kits, linked to their unit) show up in Produtos without a click.
            if (result.ordersImported > 0 || result.done) await refreshCatalogFromSales(deps, request.userId!);
            return result;
        } catch (error) {
            // 401/403 from the orders API means the ML app lacks the orders permission.
            if (error instanceof MLApiError && (error.status === 401 || error.status === 403)) {
                return reply.status(403).send({ error: "orders_permission_missing" });
            }
            throw error;
        }
    });

    app.get("/sales/status", { preHandler: verifyAuth }, async (request) => {
        const state = await deps.salesRepository.getSyncState(request.userId!);
        const stats = await deps.salesRepository.listStats(request.userId!, historyStart());
        return { ...state, listings: stats.length, windowDays: SALES_HISTORY_DAYS };
    });

    app.get("/sales/stats", { preHandler: verifyAuth }, async (request) => {
        return deps.salesRepository.listStats(request.userId!, historyStart());
    });

    /** Real commission paid per category over the window, revenue-weighted. */
    app.get("/sales/commission-by-category", { preHandler: verifyAuth }, async (request) => {
        const stats = await deps.salesRepository.listStats(request.userId!, historyStart());
        const groups = new Map<string, { revenue: number; fees: number; units: number; listings: number }>();
        for (const entry of stats) {
            const name = entry.categoryName ?? entry.categoryId ?? "Sem categoria";
            const group = groups.get(name) ?? { revenue: 0, fees: 0, units: 0, listings: 0 };
            group.revenue += entry.revenue;
            group.fees += entry.revenue * entry.commissionRate;
            group.units += entry.units;
            group.listings += 1;
            groups.set(name, group);
        }
        return [...groups]
            .map(([category, group]) => ({
                category,
                commissionRate: group.revenue > 0 ? Math.round((group.fees / group.revenue) * 10000) / 10000 : 0,
                revenue: Math.round(group.revenue),
                units: group.units,
                listings: group.listings,
            }))
            .sort((a, b) => b.revenue - a.revenue);
    });

    /** Bulk costs by SKU or MLB. dryRun (default) returns the plan without writing. */
    app.post("/product-costs/import", { preHandler: verifyAuth }, async (request) => {
        const { rows, dryRun } = importSchema.parse(request.body ?? {});
        return importCosts(deps, request.userId!, rows, { dryRun });
    });
}
