import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import { toCents } from "../../../core/domain/money.js";
import type { PricingRepository } from "../../../core/ports/pricing-repository.js";
import type { PricingSettingsRepository } from "../../../core/ports/pricing-settings-repository.js";
import { computeCurrentMargins } from "../../../core/use-cases/compute-current-margins.js";
import { createVerifyAuth } from "../auth.js";

// Rates travel as fractions (0.16 = 16%), exactly as the engine and the numeric(5,4) columns
// hold them; the web app converts to/from percent at the edge.
const rateSchema = z.number().min(0).max(0.9999);

const parametersSchema = z
    .object({
        commissionRate: rateSchema,
        commissionCreditRate: rateSchema,
        salesTaxRate: rateSchema,
        floorMarginPct: rateSchema,
        targetMarginPct: rateSchema,
    })
    .refine((p) => p.targetMarginPct >= p.floorMarginPct, {
        message: "targetMarginPct must be >= floorMarginPct",
        path: ["targetMarginPct"],
    });

const categorySchema = z.string().trim().min(1).max(200);

const centsSchema = z
    .number()
    .int()
    .min(0)
    .max(100_000_000)
    .transform((value) => toCents(value));

const productCostSchema = z.object({
    category: categorySchema,
    finalCost: centsSchema,
    shippingCost: centsSchema,
    shippingTaxCredit: centsSchema.default(toCents(0)),
});

const mlbParamSchema = z
    .string()
    .transform((value) => value.trim().toUpperCase())
    .pipe(z.string().regex(/^MLB\d+$/));

const MAX_MARGIN_ITEMS = 100;

const currentMarginsSchema = z.object({
    items: z
        .array(z.object({ mlb: mlbParamSchema, price: centsSchema.refine((cents) => cents > 0) }))
        .min(1)
        .max(MAX_MARGIN_ITEMS),
});

export function registerPricingSettingsRoutes(
    app: FastifyInstance,
    deps: { pricingSettingsRepository: PricingSettingsRepository; pricingRepository: PricingRepository },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });
    const repository = deps.pricingSettingsRepository;

    app.get("/pricing-parameters", { preHandler: verifyAuth }, async (request) => {
        return repository.listParameters(request.userId!);
    });

    app.put("/pricing-parameters/global", { preHandler: verifyAuth }, async (request) => {
        const parameters = parametersSchema.parse(request.body ?? {});
        return repository.upsertParameters(request.userId!, null, parameters);
    });

    app.put<{ Params: { category: string } }>(
        "/pricing-parameters/categories/:category",
        { preHandler: verifyAuth },
        async (request) => {
            const category = categorySchema.parse(request.params.category);
            const parameters = parametersSchema.parse(request.body ?? {});
            return repository.upsertParameters(request.userId!, category, parameters);
        },
    );

    app.delete<{ Params: { category: string } }>(
        "/pricing-parameters/categories/:category",
        { preHandler: verifyAuth },
        async (request, reply) => {
            const category = categorySchema.parse(request.params.category);
            const deleted = await repository.deleteCategoryParameters(request.userId!, category);
            if (!deleted) {
                return reply.status(404).send({ error: "pricing_parameters_not_found" });
            }
            return reply.status(204).send();
        },
    );

    app.post("/pricing/current-margins", { preHandler: verifyAuth }, async (request) => {
        const { items } = currentMarginsSchema.parse(request.body ?? {});
        return computeCurrentMargins({ pricingRepository: deps.pricingRepository }, request.userId!, items);
    });

    app.get("/product-costs", { preHandler: verifyAuth }, async (request) => {
        return repository.listProductCosts(request.userId!);
    });

    app.put<{ Params: { mlb: string } }>("/product-costs/:mlb", { preHandler: verifyAuth }, async (request) => {
        const mlb = mlbParamSchema.parse(request.params.mlb);
        const input = productCostSchema.parse(request.body ?? {});
        return repository.upsertProductCost(request.userId!, mlb, input);
    });

    app.delete<{ Params: { mlb: string } }>(
        "/product-costs/:mlb",
        { preHandler: verifyAuth },
        async (request, reply) => {
            const mlb = mlbParamSchema.parse(request.params.mlb);
            const deleted = await repository.deleteProductCost(request.userId!, mlb);
            if (!deleted) {
                return reply.status(404).send({ error: "product_cost_not_found" });
            }
            return reply.status(204).send();
        },
    );
}
