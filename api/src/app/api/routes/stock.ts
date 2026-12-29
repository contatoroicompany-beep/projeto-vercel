import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import { normalizeSku, type ProductRepository } from "../../../core/ports/product-repository.js";
import type { StockRepository } from "../../../core/ports/stock-repository.js";
import { createVerifyAuth } from "../auth.js";

const skuSchema = z.string().trim().min(1).max(120).transform(normalizeSku);

const movementSchema = z.discriminatedUnion("kind", [
    // Goods received: always adds.
    z.object({ kind: z.literal("entrada"), sku: skuSchema, quantity: z.number().int().min(1).max(1_000_000), note: z.string().trim().max(200).optional() }),
    // Physical count: the balance becomes exactly what was counted.
    z.object({ kind: z.literal("ajuste"), sku: skuSchema, countedQty: z.number().int().min(0).max(1_000_000), note: z.string().trim().max(200).optional() }),
]);

const componentsSchema = z.object({
    components: z
        .array(z.object({ componentSku: skuSchema, quantity: z.number().int().min(1).max(10_000) }))
        .max(50),
});

export function registerStockRoutes(
    app: FastifyInstance,
    deps: { stockRepository: StockRepository; productRepository: ProductRepository },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    app.get<{ Querystring: { sku?: string; limit?: string } }>("/stock/movements", { preHandler: verifyAuth }, async (request) => {
        const limit = Math.min(500, Math.max(1, Number(request.query.limit) || 100));
        return deps.stockRepository.listMovements(request.userId!, { sku: request.query.sku || undefined, limit });
    });

    app.post("/stock/movements", { preHandler: verifyAuth }, async (request, reply) => {
        const input = movementSchema.parse(request.body ?? {});
        if (input.kind === "entrada") {
            const movement = await deps.stockRepository.applyMovement(request.userId!, {
                sku: input.sku,
                delta: input.quantity,
                kind: "entrada",
                note: input.note,
            });
            return reply.status(201).send(movement);
        }
        const current = (await deps.productRepository.get(request.userId!, input.sku))?.stockQty ?? 0;
        const delta = input.countedQty - current;
        if (delta === 0) {
            return reply.status(200).send({ unchanged: true, balanceAfter: current });
        }
        const movement = await deps.stockRepository.applyMovement(request.userId!, {
            sku: input.sku,
            delta,
            kind: "ajuste",
            note: input.note ?? `Contagem: ${input.countedQty}`,
        });
        return reply.status(201).send(movement);
    });

    app.get("/stock/components", { preHandler: verifyAuth }, async (request) => {
        return deps.stockRepository.listComponents(request.userId!);
    });

    app.put<{ Params: { sku: string } }>("/products/:sku/components", { preHandler: verifyAuth }, async (request, reply) => {
        const kitSku = skuSchema.parse(request.params.sku);
        const { components } = componentsSchema.parse(request.body ?? {});
        if (components.some((component) => component.componentSku === kitSku)) {
            return reply.status(400).send({ error: "kit_cannot_contain_itself" });
        }
        await deps.stockRepository.setComponents(request.userId!, kitSku, components);
        return reply.status(204).send();
    });
}
