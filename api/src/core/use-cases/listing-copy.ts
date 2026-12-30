import type { AccountControlsRepository } from "../ports/account-controls-repository.js";
import type { AuditLogRepository } from "../ports/audit-log-repository.js";
import { OperationStoppedError, MLAccountNotLinkedError, MLApiError } from "../domain/errors.js";
import type { AiUsageRepository } from "../ports/ai-usage-repository.js";
import type { ListingCopySuggestion, ListingCopywriter } from "../ports/listing-copywriter.js";
import type { MLAccountRepository } from "../ports/ml-account-repository.js";
import { tokenForItem, type MLAuthTokenProvider } from "../ports/ml-auth-token-provider.js";
import type { ListingContent, MLListingContentClient } from "../ports/ml-listing-content-client.js";

/** Default monthly cap of AI suggestions per user (env AI_MONTHLY_LIMIT overrides it). */
export const DEFAULT_AI_MONTHLY_LIMIT = 300;

export class ListingNotOwnedError extends Error {
    constructor(mlb: string) {
        super(`listing ${mlb} does not belong to any connected ML account`);
        this.name = "ListingNotOwnedError";
    }
}

export class AiLimitReachedError extends Error {
    constructor(readonly limit: number) {
        super(`monthly AI limit of ${limit} suggestions reached`);
        this.name = "AiLimitReachedError";
    }
}

export interface ListingCopyDeps {
    mlAccountRepository: Pick<MLAccountRepository, "listAccounts">;
    mlAuthTokenProvider: MLAuthTokenProvider;
    mlListingContentClient: MLListingContentClient;
    listingCopywriter: ListingCopywriter;
    aiUsageRepository: AiUsageRepository;
    accountControlsRepository: Pick<AccountControlsRepository, "get">;
    auditLogRepository: Pick<AuditLogRepository, "record">;
}

const MONTH = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" });

/** "YYYY-MM-01" of the São Paulo month `now` falls in. */
export function usageMonth(now: Date): string {
    return `${MONTH.format(now)}-01`;
}

/** Reads a listing with its owner's token, refusing listings of other sellers. */
async function ownedListing(deps: Omit<ListingCopyDeps, "listingCopywriter" | "aiUsageRepository">, userId: string, mlb: string) {
    const accounts = await deps.mlAccountRepository.listAccounts(userId);
    if (accounts.length === 0) throw new MLAccountNotLinkedError(`user ${userId} has no linked ML account`);
    const accessToken = await tokenForItem(deps.mlAuthTokenProvider, userId, mlb);
    const listing = await deps.mlListingContentClient.getListingContent(accessToken, mlb);
    if (!accounts.some((account) => account.mlUserId === listing.sellerId)) throw new ListingNotOwnedError(mlb);
    return { accessToken, listing };
}

export interface ListingCopyProposal {
    listing: Pick<ListingContent, "mlb" | "title" | "description" | "soldQuantity" | "pictures" | "permalink"> & {
        attributes: ListingContent["attributes"];
    };
    suggestion: ListingCopySuggestion;
    usage: { month: string; calls: number; limit: number };
}

/** Asks the AI for a better title, description and technical sheet. Applies nothing. */
export async function suggestListingCopy(
    deps: ListingCopyDeps,
    userId: string,
    mlb: string,
    options: { goal?: string | null; monthlyLimit?: number; now?: Date } = {},
): Promise<ListingCopyProposal> {
    const limit = options.monthlyLimit ?? DEFAULT_AI_MONTHLY_LIMIT;
    const month = usageMonth(options.now ?? new Date());
    const used = await deps.aiUsageRepository.get(userId, month);
    if (used.calls >= limit) throw new AiLimitReachedError(limit);

    const { listing } = await ownedListing(deps, userId, mlb);
    const categoryAttributes = await deps.mlListingContentClient.getCategoryAttributes(listing.categoryId).catch(() => []);
    const { suggestion, usage } = await deps.listingCopywriter.suggest({ listing, categoryAttributes, goal: options.goal?.trim() || null });
    await deps.aiUsageRepository.add(userId, month, usage);

    return {
        listing: {
            mlb: listing.mlb,
            title: listing.title,
            description: listing.description,
            soldQuantity: listing.soldQuantity,
            pictures: listing.pictures,
            permalink: listing.permalink,
            attributes: listing.attributes,
        },
        suggestion,
        usage: { month, calls: used.calls + 1, limit },
    };
}

export type ApplyOutcome = { status: "applied" } | { status: "skipped" } | { status: "failed"; message: string };

export interface ApplyListingCopyResult {
    title: ApplyOutcome;
    description: ApplyOutcome;
    attributes: ApplyOutcome;
}

/**
 * Writes what the seller approved, part by part: ML may accept the description and refuse the
 * title (listings with sales), so each part reports its own outcome instead of failing them all.
 */
export async function applyListingCopy(
    deps: Omit<ListingCopyDeps, "listingCopywriter" | "aiUsageRepository">,
    userId: string,
    mlb: string,
    changes: { title?: string; description?: string; attributes?: { id: string; value: string }[] },
): Promise<ApplyListingCopyResult> {
    // A parada geral vale para toda escrita na conta, inclusive título e descrição.
    if ((await deps.accountControlsRepository.get(userId)).stopAll) throw new OperationStoppedError();
    const { accessToken } = await ownedListing(deps, userId, mlb);
    const run = async (wanted: boolean, write: () => Promise<void>): Promise<ApplyOutcome> => {
        if (!wanted) return { status: "skipped" };
        try {
            await write();
            return { status: "applied" };
        } catch (error) {
            if (error instanceof MLApiError) return { status: "failed", message: error.message };
            throw error;
        }
    };
    const client = deps.mlListingContentClient;
    const result = {
        title: await run(changes.title !== undefined, () => client.updateListing(accessToken, mlb, { title: changes.title! })),
        description: await run(changes.description !== undefined, () => client.updateDescription(accessToken, mlb, changes.description!)),
        attributes: await run(Boolean(changes.attributes?.length), () => client.updateListing(accessToken, mlb, { attributes: changes.attributes! })),
    };
    // Auditoria: o que foi pedido e o que o Mercado Livre aceitou (quem, quando, o quê).
    await deps.auditLogRepository.record({
        userId,
        sweepId: null,
        scenarioId: null,
        mlb,
        branch: "upgrade",
        action: "copy_applied",
        reason: `title:${result.title.status},description:${result.description.status},attributes:${result.attributes.status}`,
        request: { changes },
        response: result,
    });
    return result;
}
