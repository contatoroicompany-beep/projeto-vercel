import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance, FastifyReply } from "fastify";
import { MLAccountNotLinkedError } from "../../../core/domain/errors.js";
import type { PricingRepository } from "../../../core/ports/pricing-repository.js";
import type { SalesRepository } from "../../../core/ports/sales-repository.js";
import { resolveProtection } from "../../../core/use-cases/resolve-protection.js";
import {
    AiLimitReachedError,
    applyListingCopy,
    DEFAULT_AI_MONTHLY_LIMIT,
    ListingNotOwnedError,
    suggestListingCopy,
    usageMonth,
    type ListingCopyDeps,
} from "../../../core/use-cases/listing-copy.js";
import { CopywriterNotConfiguredError, CopywriterRefusedError, ML_TITLE_MAX } from "../../../infra/ai/claude-listing-copywriter.js";
import type { ExtensionTokenRepository } from "../../../core/ports/extension-token-repository.js";
import { createVerifyAuth, createVerifyAuthOrExtension, hashExtensionToken, newExtensionToken } from "../auth.js";

const mlbSchema = z
    .string()
    .transform((value) => value.trim().toUpperCase().replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^MLB\d+$/));

const suggestSchema = z.object({ goal: z.string().trim().max(300).nullable().optional() });

const applySchema = z
    .object({
        title: z.string().trim().min(3).max(ML_TITLE_MAX).optional(),
        description: z.string().max(50_000).optional(),
        attributes: z
            .array(z.object({ id: z.string().trim().regex(/^[A-Z0-9_]{2,60}$/), value: z.string().trim().min(1).max(255) }))
            .max(60)
            .optional(),
    })
    .refine((body) => body.title !== undefined || body.description !== undefined || Boolean(body.attributes?.length), {
        message: "nothing to apply",
    });

function monthlyLimit(): number {
    const configured = Number(process.env.AI_MONTHLY_LIMIT);
    return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_AI_MONTHLY_LIMIT;
}

/** The failures a seller can act on, as stable codes the painel and the extension translate. */
function knownFailure(error: unknown, reply: FastifyReply) {
    if (error instanceof ListingNotOwnedError) return reply.status(403).send({ error: "not_owned" });
    if (error instanceof AiLimitReachedError) return reply.status(429).send({ error: "ai_limit", limit: error.limit });
    if (error instanceof CopywriterNotConfiguredError) return reply.status(503).send({ error: "ai_not_configured" });
    if (error instanceof CopywriterRefusedError) return reply.status(422).send({ error: "ai_refused" });
    if (error instanceof MLAccountNotLinkedError) return reply.status(409).send({ error: "ml_account_not_linked" });
    // Busy or rate-limited AI: retryable, never a 500.
    if (error instanceof Anthropic.RateLimitError || error instanceof Anthropic.InternalServerError || error instanceof Anthropic.APIConnectionError) {
        return reply.status(503).send({ error: "ai_unavailable" });
    }
    return null;
}

/** AI help on listings, and the listing summary the browser extension shows on ML pages. */
export function registerAiRoutes(
    app: FastifyInstance,
    deps: ListingCopyDeps & {
        pricingRepository: PricingRepository;
        salesRepository: Pick<SalesRepository, "getStats">;
        extensionTokenRepository: ExtensionTokenRepository;
    },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });
    // The routes the browser extension calls also take its own token.
    const verifyAny = createVerifyAuthOrExtension(config.getKey, { issuer: config.issuer, audience: config.audience }, (hash) =>
        deps.extensionTokenRepository.resolve(hash),
    );

    /** Connects a browser: the token is returned once and only its hash is kept. */
    app.post("/extension/tokens", { preHandler: verifyAuth }, async (request, reply) => {
        const { label } = z.object({ label: z.string().trim().max(80).nullable().optional() }).parse(request.body ?? {});
        const token = newExtensionToken();
        const id = await deps.extensionTokenRepository.create(request.userId!, hashExtensionToken(token), label ?? null);
        return reply.status(201).send({ id, token });
    });

    app.get("/extension/tokens", { preHandler: verifyAuth }, async (request) => deps.extensionTokenRepository.list(request.userId!));

    app.delete<{ Params: { id: string } }>("/extension/tokens/:id", { preHandler: verifyAuth }, async (request, reply) => {
        const id = z.uuid().parse(request.params.id);
        const revoked = await deps.extensionTokenRepository.revoke(request.userId!, id);
        return revoked ? reply.status(204).send() : reply.status(404).send({ error: "token_not_found" });
    });

    /** The extension checks its connection: which ML accounts it acts for. */
    app.get("/extension/me", { preHandler: verifyAny }, async (request) => {
        const accounts = await deps.mlAccountRepository.listAccounts(request.userId!);
        return { accounts: accounts.map((account) => ({ mlUserId: account.mlUserId, nickname: account.nickname })) };
    });

    app.post<{ Params: { mlb: string } }>("/ai/listing-copy/:mlb", { preHandler: verifyAny }, async (request, reply) => {
        const mlb = mlbSchema.parse(request.params.mlb);
        const { goal } = suggestSchema.parse(request.body ?? {});
        try {
            return await suggestListingCopy(deps, request.userId!, mlb, { goal: goal ?? null, monthlyLimit: monthlyLimit() });
        } catch (error) {
            const handled = knownFailure(error, reply);
            if (handled) return handled;
            throw error;
        }
    });

    app.post<{ Params: { mlb: string } }>("/listings/:mlb/apply-copy", { preHandler: verifyAny }, async (request, reply) => {
        const mlb = mlbSchema.parse(request.params.mlb);
        const changes = applySchema.parse(request.body ?? {});
        try {
            return await applyListingCopy(deps, request.userId!, mlb, changes);
        } catch (error) {
            const handled = knownFailure(error, reply);
            if (handled) return handled;
            throw error;
        }
    });

    app.get("/ai/usage", { preHandler: verifyAny }, async (request) => {
        const month = usageMonth(new Date());
        const usage = await deps.aiUsageRepository.get(request.userId!, month);
        return { month, ...usage, limit: monthlyLimit(), configured: Boolean(process.env.ANTHROPIC_API_KEY) };
    });

    /** What the extension shows next to a listing: its sheet, margin now, safe floor and last 30 days. */
    app.get<{ Params: { mlb: string } }>("/extension/listing/:mlb", { preHandler: verifyAny }, async (request, reply) => {
        const mlb = mlbSchema.parse(request.params.mlb);
        const userId = request.userId!;
        try {
            const accounts = await deps.mlAccountRepository.listAccounts(userId);
            const accessToken = await (deps.mlAuthTokenProvider.getAccessTokenForItem?.(userId, mlb) ?? deps.mlAuthTokenProvider.getValidAccessToken(userId));
            const listing = await deps.mlListingContentClient.getListingContent(accessToken, mlb);
            const owner = accounts.find((account) => account.mlUserId === listing.sellerId);
            if (!owner) {
                return { owned: false, mlb, title: listing.title, price: listing.price, soldQuantity: listing.soldQuantity };
            }
            const [protection, stats, sheets] = await Promise.all([
                resolveProtection(deps, userId, mlb, listing.price),
                deps.salesRepository.getStats(userId, mlb, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
                deps.pricingRepository.getSheets?.(userId, [mlb]),
            ]);
            const pricing = protection.kind === "margin" && protection.pricing.status === "computed" ? protection.pricing : null;
            return {
                owned: true,
                mlb,
                account: owner.nickname ?? owner.mlUserId,
                title: listing.title,
                price: listing.price,
                status: listing.status,
                soldQuantity: listing.soldQuantity,
                pictures: listing.pictures,
                sheet: sheets?.get(mlb) ?? null,
                margin: pricing
                    ? { currentPct: pricing.currentMarginPct, zone: pricing.marginZone, minSafePrice: pricing.minSafePrice, maxDiscountPct: pricing.ceilingPct }
                    : { missing: protection.kind === "margin" ? "floor_unreachable" : protection.kind },
                last30: stats ? { units: stats.units, revenue: stats.revenue, averagePrice: stats.averagePrice } : null,
            };
        } catch (error) {
            const handled = knownFailure(error, reply);
            if (handled) return handled;
            throw error;
        }
    });
}
