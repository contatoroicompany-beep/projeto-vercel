import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import type { AdsRepository } from "../../../core/ports/ads-repository.js";
import type { PricingRepository } from "../../../core/ports/pricing-repository.js";
import type { SalesRepository } from "../../../core/ports/sales-repository.js";
import { buildAdsOverview, daysBetween, MAX_PERIOD_DAYS } from "../../../core/ads/overview.js";
import { commitImport, previewImport } from "../../../core/ads/import.js";
import { AuthenticationError } from "../../../core/domain/errors.js";
import { isRealDay } from "../../../core/domain/ads.js";
import { createVerifyAuth } from "../auth.js";

const day = z.string().refine(isRealDay, "data inválida");
const nullableText = z.string().max(2000).nullable();

const rowSchema = z.object({
    day,
    adKey: z.string().trim().min(1).max(200),
    campaign: z.string().max(300).nullable(),
    roasTarget: z.number().min(0).max(1000).nullable(),
    paused: z.boolean(),
    keyword: z.string().max(200).nullable(),
    page: z.number().int().min(0).max(1000).nullable(),
    position: z.number().int().min(0).max(100000).nullable(),
    investCents: z.number().int().min(0).max(2_000_000_000),
    revenueCents: z.number().int().min(0).max(2_000_000_000),
    unitsAds: z.number().int().min(0).max(1_000_000),
    unitsOrganic: z.number().int().min(0).max(1_000_000).nullable(),
    marginCents: z.number().int().min(0).max(2_000_000_000).nullable(),
    note: nullableText,
    isPartial: z.boolean(),
});

const adjustmentSchema = z.object({
    code: z.string().trim().min(1).max(40),
    day: day.nullable(),
    target: nullableText,
    change: nullableText,
    hypothesis: nullableText,
    expected: nullableText,
    rollback: nullableText,
    beforeText: nullableText,
    reviewOn: day.nullable(),
    afterText: nullableText,
    result: nullableText,
    learning: nullableText,
    status: nullableText,
});

/** 12.000 linhas ≈ 3 MB de JSON: cabe no limite de 4,5 MB da Vercel. */
export const MAX_IMPORT_ROWS = 12_000;

const importSchema = z.object({
    filename: z.string().max(300).nullish(),
    rows: z.array(rowSchema).max(MAX_IMPORT_ROWS),
    adjustments: z.array(adjustmentSchema).max(2_000).default([]),
});

const rangeQuery = z.object({ from: day.optional(), to: day.optional() });
const overviewQuery = rangeQuery.extend({ compare: z.enum(["previous", "month", "none"]).optional() });
const mapSchema = z.object({
    adKey: z.string().trim().min(1).max(200),
    mlb: z.string().trim().toUpperCase().regex(/^MLB\d+$/).nullable(),
});

export interface AdsRouteDeps {
    adsRepository: AdsRepository;
    salesRepository: Pick<SalesRepository, "listOrderLines" | "listStats">;
    pricingRepository: Pick<PricingRepository, "getComputeInput">;
}

export function registerAdsRoutes(
    app: FastifyInstance,
    deps: AdsRouteDeps,
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });
    const userOf = (userId: string | undefined): string => {
        if (!userId) throw new AuthenticationError("missing user");
        return userId;
    };
    // Arquivos de planilha viram JSON: o limite da Vercel (4,5 MB) é o teto real.
    const bigBody = { bodyLimit: 4 * 1024 * 1024 };

    app.get("/ads/overview", { preHandler: verifyAuth }, async (request, reply) => {
        const query = overviewQuery.parse(request.query);
        // Período livre (hoje, 7 dias, 30 dias, mês, datas à escolha), no máximo 366 dias.
        if ((query.from && query.to && query.from > query.to) || (query.from && query.to && daysBetween(query.from, query.to) > MAX_PERIOD_DAYS)) {
            return reply.status(400).send({ error: "invalid_period" });
        }
        return buildAdsOverview(deps, userOf(request.userId), query);
    });

    app.get("/ads/daily", { preHandler: verifyAuth }, async (request) => {
        const userId = userOf(request.userId);
        const query = rangeQuery.parse(request.query);
        const range = await deps.adsRepository.dailyRange(userId);
        if (!range) return { range: null, rows: [] };
        const to = query.to ?? range.to;
        const from = query.from ?? range.from;
        return { range, rows: await deps.adsRepository.listDaily(userId, from, to) };
    });

    app.get("/ads/adjustments", { preHandler: verifyAuth }, async (request) => deps.adsRepository.listAdjustments(userOf(request.userId)));

    app.get("/ads/map", { preHandler: verifyAuth }, async (request) => {
        return Object.fromEntries(await deps.adsRepository.getAdMap(userOf(request.userId)));
    });

    app.put("/ads/map", { preHandler: verifyAuth }, async (request) => {
        const { adKey, mlb } = mapSchema.parse(request.body);
        await deps.adsRepository.setAdMapping(userOf(request.userId), adKey, mlb);
        return { ok: true };
    });

    // Prévia: nada é gravado. Mostra o que seria criado, mudado e repetido.
    app.post("/ads/import/preview", { preHandler: verifyAuth, ...bigBody }, async (request) => {
        const input = importSchema.parse(request.body);
        const { preview } = await previewImport(deps.adsRepository, userOf(request.userId), { ...input, adjustments: input.adjustments });
        return preview;
    });

    app.post("/ads/import/commit", { preHandler: verifyAuth, ...bigBody }, async (request) => {
        const input = importSchema.parse(request.body);
        return commitImport(deps.adsRepository, userOf(request.userId), input);
    });

    app.get("/ads/imports", { preHandler: verifyAuth }, async (request) => deps.adsRepository.listImports(userOf(request.userId), 20));

    app.post<{ Params: { id: string } }>("/ads/imports/:id/undo", { preHandler: verifyAuth }, async (request, reply) => {
        const id = z.uuid().parse(request.params.id);
        const result = await deps.adsRepository.undoImport(userOf(request.userId), id);
        if (result === "later_import_exists") return reply.status(409).send({ error: "later_import_exists" });
        if (!result) return reply.status(404).send({ error: "not_found_or_already_undone" });
        return result;
    });
}
