import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import { toCents } from "../../../core/domain/money.js";
import type { StockRepository } from "../../../core/ports/stock-repository.js";
import type { ListingSettingsRepository } from "../../../core/ports/listing-settings-repository.js";
import type { PricingSettingsRepository } from "../../../core/ports/pricing-settings-repository.js";
import { normalizeSku, type ProductRepository } from "../../../core/ports/product-repository.js";
import type { SalesRepository } from "../../../core/ports/sales-repository.js";
import { effectiveSkuCosts } from "../../../core/domain/kits.js";
import { applyKits, planKits, refreshCatalogFromSales } from "../../../core/use-cases/kits.js";
import { computeSalesProfit, type SaleProfit } from "../../../core/use-cases/sales-profit.js";
import { createVerifyAuth } from "../auth.js";

const skuSchema = z.string().trim().min(1).max(120).transform(normalizeSku);
const centsOrNull = z.number().int().min(0).max(100_000_000).transform((value) => toCents(value)).nullable();
const rateOrNull = z.number().min(0).max(0.9999).nullable();

const productSchema = z
    .object({
        name: z.string().trim().max(200).nullable(),
        gtin: z.string().trim().max(32).nullable(),
        cost: centsOrNull,
        taxRate: rateOrNull,
        minStock: z.number().int().min(0).max(1_000_000).nullable(),
        location: z.string().trim().max(60).nullable(),
    })
    .partial();

const importSchema = z.object({
    rows: z
        .array(z.object({ sku: skuSchema, name: z.string().trim().max(200).optional(), cost: centsOrNull.optional(), taxRate: rateOrNull.optional() }))
        .min(1)
        .max(5000),
});

const kitLinksSchema = z.object({
    links: z
        .array(
            z.object({
                kitSku: skuSchema,
                baseSku: skuSchema,
                quantity: z.number().int().min(2).max(1000),
                unitCost: centsOrNull,
            }),
        )
        .min(1)
        .max(2000)
        .refine((links) => links.every((link) => link.kitSku !== link.baseSku), { message: "a kit cannot contain itself" }),
});

const profitQuerySchema = z.object({
    from: z.iso.date(),
    to: z.iso.date(),
    filter: z.enum(["all", "loss", "incomplete"]).default("all"),
    page: z.coerce.number().int().min(1).default(1),
});
const PROFIT_PAGE_SIZE = 100;

export function registerProductRoutes(
    app: FastifyInstance,
    deps: {
        productRepository: ProductRepository;
        salesRepository: SalesRepository;
        pricingSettingsRepository: PricingSettingsRepository;
        listingSettingsRepository: ListingSettingsRepository;
        stockRepository: StockRepository;
    },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    /** Each product with its kit composition and the cost it ends up with (a kit sums its units). */
    app.get("/products", { preHandler: verifyAuth }, async (request) => {
        const [catalog, parts] = await Promise.all([
            deps.productRepository.list(request.userId!),
            deps.stockRepository.listComponents(request.userId!),
        ]);
        const costs = effectiveSkuCosts(catalog, parts);
        return catalog.map((product) => ({
            ...product,
            components: parts
                .filter((part) => part.kitSku === product.sku)
                .map((part) => ({ sku: part.componentSku, quantity: part.quantity })),
            effectiveCost: costs.get(product.sku) ?? null,
        }));
    });

    /** Kits recognizable by SKU ("KIT12-X") not yet linked to their unit, with the unit cost each implies. */
    app.get("/products/kits/suggestions", { preHandler: verifyAuth }, async (request) => {
        return planKits(deps, request.userId!);
    });

    app.post("/products/kits/apply", { preHandler: verifyAuth }, async (request) => {
        const { links } = kitLinksSchema.parse(request.body ?? {});
        return applyKits(deps, request.userId!, links);
    });

    app.put<{ Params: { sku: string } }>("/products/:sku", { preHandler: verifyAuth }, async (request) => {
        const sku = skuSchema.parse(request.params.sku);
        const input = productSchema.parse(request.body ?? {});
        const product = await deps.productRepository.upsert(request.userId!, sku, input);
        return product;
    });

    app.delete<{ Params: { sku: string } }>("/products/:sku", { preHandler: verifyAuth }, async (request, reply) => {
        const deleted = await deps.productRepository.delete(request.userId!, skuSchema.parse(request.params.sku));
        return deleted ? reply.status(204).send() : reply.status(404).send({ error: "product_not_found" });
    });

    /** Brings every SKU seen in the sales history into the catalog (names from the listings). */
    app.post("/products/sync-from-sales", { preHandler: verifyAuth }, async (request) => {
        const { added, kitsLinked } = await refreshCatalogFromSales(deps, request.userId!);
        const sold = await deps.salesRepository.listSoldSkus(request.userId!);
        return { added, kitsLinked, total: sold.length };
    });

    /** Bulk catalog import (e.g. the SKU list migrated from Mercado Turbo). */
    app.post("/products/import", { preHandler: verifyAuth }, async (request) => {
        const { rows } = importSchema.parse(request.body ?? {});
        for (const row of rows) {
            await deps.productRepository.upsert(request.userId!, row.sku, {
                ...(row.name !== undefined ? { name: row.name || null } : {}),
                ...(row.cost !== undefined ? { cost: row.cost } : {}),
                ...(row.taxRate !== undefined ? { taxRate: row.taxRate } : {}),
            });
        }
        const withCost = rows.filter((row) => typeof row.cost === "number").length;
        return { imported: rows.length, withCost };
    });

    app.get<{ Querystring: Record<string, string> }>("/sales/profit", { preHandler: verifyAuth }, async (request) => {
        const query = profitQuerySchema.parse(request.query);
        const from = new Date(`${query.from}T00:00:00-03:00`);
        const to = new Date(new Date(`${query.to}T00:00:00-03:00`).getTime() + 24 * 60 * 60 * 1000);
        const report = await computeSalesProfit(deps, request.userId!, { from, to });
        const filtered = report.sales.filter((sale: SaleProfit) =>
            query.filter === "loss"
                ? sale.profit !== null && sale.profit < 0
                : query.filter === "incomplete"
                  ? sale.profit === null
                  : true,
        );
        const start = (query.page - 1) * PROFIT_PAGE_SIZE;
        return {
            summary: report.summary,
            total: filtered.length,
            page: query.page,
            pageSize: PROFIT_PAGE_SIZE,
            sales: filtered.slice(start, start + PROFIT_PAGE_SIZE),
        };
    });
}
