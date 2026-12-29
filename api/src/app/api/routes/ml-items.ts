import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import {
    ACTIVE_LISTINGS_MAX_PAGE,
    listActiveListings,
    type ListActiveListingsDeps,
} from "../../../core/use-cases/list-active-listings.js";
import {
    previewPromotionCandidates,
    type PreviewPromotionCandidatesDeps,
} from "../../../core/use-cases/preview-promotion-candidates.js";
import { createVerifyAuth } from "../auth.js";

const listQuerySchema = z.object({
    page: z.coerce.number().int().min(1).max(ACTIVE_LISTINGS_MAX_PAGE).optional(),
});

const mlbParamSchema = z.object({
    mlb: z.string().regex(/^MLB\d+$/),
});

export function registerMlItemsRoutes(
    app: FastifyInstance,
    deps: ListActiveListingsDeps & PreviewPromotionCandidatesDeps,
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    app.get<{ Querystring: { page?: string } }>("/ml-items", { preHandler: verifyAuth }, async (request) => {
        const { page } = listQuerySchema.parse(request.query);
        return listActiveListings(deps, request.userId!, page ?? 1);
    });

    app.get<{ Params: { mlb: string } }>(
        "/ml-items/:mlb/promotions",
        { preHandler: verifyAuth },
        async (request) => {
            const { mlb } = mlbParamSchema.parse(request.params);
            return previewPromotionCandidates(deps, request.userId!, mlb);
        },
    );
}
