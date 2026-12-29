import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import { toCents } from "../../../core/domain/money.js";
import type { FinanceRepository } from "../../../core/ports/finance-repository.js";
import type { StockRepository } from "../../../core/ports/stock-repository.js";
import type { ListingSettingsRepository } from "../../../core/ports/listing-settings-repository.js";
import type { PricingSettingsRepository } from "../../../core/ports/pricing-settings-repository.js";
import type { ProductRepository } from "../../../core/ports/product-repository.js";
import type { SalesRepository } from "../../../core/ports/sales-repository.js";
import { computeDre, lastMonths } from "../../../core/use-cases/dre.js";
import { createVerifyAuth } from "../auth.js";

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, "month must be YYYY-MM-01");

const expenseSchema = z.object({
    month: monthSchema,
    category: z.string().trim().min(1).max(80),
    description: z.string().trim().max(200).nullable().default(null),
    amount: z.number().int().min(1).max(1_000_000_000).transform((value) => toCents(value)),
});

const statementSchema = z.object({
    lines: z
        .array(
            z.object({
                releaseDate: z.iso.date(),
                description: z.string().trim().min(1).max(200),
                referenceId: z.string().trim().max(60).nullable().default(null),
                amount: z.number().int().min(-1_000_000_000).max(1_000_000_000).transform((value) => toCents(value)),
            }),
        )
        .min(1)
        .max(20_000),
});

export function registerFinanceRoutes(
    app: FastifyInstance,
    deps: {
        financeRepository: FinanceRepository;
        salesRepository: SalesRepository;
        productRepository: ProductRepository;
        pricingSettingsRepository: PricingSettingsRepository;
        listingSettingsRepository: ListingSettingsRepository;
        stockRepository: StockRepository;
    },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    app.get<{ Querystring: { months?: string } }>("/finance/dre", { preHandler: verifyAuth }, async (request) => {
        const count = Math.min(12, Math.max(1, Number(request.query.months) || 6));
        return computeDre(deps, request.userId!, lastMonths(count));
    });

    app.get<{ Querystring: { from?: string; to?: string } }>("/expenses", { preHandler: verifyAuth }, async (request) => {
        const months = lastMonths(12);
        const from = monthSchema.safeParse(request.query.from).success ? request.query.from! : months[0]!;
        const to = monthSchema.safeParse(request.query.to).success ? request.query.to! : months[months.length - 1]!;
        return deps.financeRepository.listExpenses(request.userId!, from, to);
    });

    app.post("/expenses", { preHandler: verifyAuth }, async (request, reply) => {
        const input = expenseSchema.parse(request.body ?? {});
        return reply.status(201).send(await deps.financeRepository.createExpense(request.userId!, input));
    });

    app.delete<{ Params: { id: string } }>("/expenses/:id", { preHandler: verifyAuth }, async (request, reply) => {
        const id = z.uuid().safeParse(request.params.id);
        const deleted = id.success && (await deps.financeRepository.deleteExpense(request.userId!, id.data));
        return deleted ? reply.status(204).send() : reply.status(404).send({ error: "expense_not_found" });
    });

    /** Lines parsed from a Mercado Pago statement CSV by the painel; repeated imports are skipped. */
    app.post("/finance/mp-statement", { preHandler: verifyAuth }, async (request) => {
        const { lines } = statementSchema.parse(request.body ?? {});
        const imported = await deps.financeRepository.importStatementLines(request.userId!, lines);
        return { received: lines.length, imported, skipped: lines.length - imported };
    });
}
