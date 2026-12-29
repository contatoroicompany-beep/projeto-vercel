import { MLAccountNotLinkedError } from "../domain/errors.js";
import type { ActiveListingsPage, MLListingResult } from "../domain/ml-listings.js";
import type { MLAccountRepository } from "../ports/ml-account-repository.js";
import type { MLAuthTokenProvider } from "../ports/ml-auth-token-provider.js";
import { ML_MULTIGET_MAX_IDS, type MLListingsClient } from "../ports/ml-listings-client.js";

export const ACTIVE_LISTINGS_PAGE_SIZE = 50;
/** ML's plain item search only accepts offset <= 1000 — deeper pages need search_type=scan (out of scope). */
export const ACTIVE_LISTINGS_MAX_PAGE = 20;
/** Must equal ML_MULTIGET_MAX_IDS: each batch becomes one getItems multiget call. */
export const ACTIVE_LISTINGS_BATCH_SIZE = ML_MULTIGET_MAX_IDS;

export interface ListActiveListingsDeps {
    mlAccountRepository: Pick<MLAccountRepository, "listAccounts">;
    mlAuthTokenProvider: MLAuthTokenProvider;
    mlListingsClient: MLListingsClient;
}

function chunk<T>(values: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let start = 0; start < values.length; start += size) {
        chunks.push(values.slice(start, start + size));
    }
    return chunks;
}

/** `page` is 1-based and already validated by the caller (1..ACTIVE_LISTINGS_MAX_PAGE). */
export async function listActiveListings(
    deps: ListActiveListingsDeps,
    userId: string,
    page: number,
): Promise<ActiveListingsPage> {
    const accounts = await deps.mlAccountRepository.listAccounts(userId);
    if (accounts.length === 0) {
        throw new MLAccountNotLinkedError(`user ${userId} has no linked ML account`);
    }

    // The accounts' listings are paged as one list, the first account's first: each page
    // asks each account only for the slice of it that falls inside the page.
    const pageStart = (page - 1) * ACTIVE_LISTINGS_PAGE_SIZE;
    const pageEnd = pageStart + ACTIVE_LISTINGS_PAGE_SIZE;
    const listings: MLListingResult[] = [];
    let total = 0;
    for (const account of accounts) {
        const accessToken = await deps.mlAuthTokenProvider.getValidAccessToken(userId, account.mlUserId);
        const accountStart = total;
        const offset = Math.max(0, pageStart - accountStart);
        const wanted = Math.max(0, Math.min(pageEnd, Number.MAX_SAFE_INTEGER) - Math.max(pageStart, accountStart));
        const first = await deps.mlListingsClient.listActiveItemIds(accessToken, account.mlUserId, {
            offset,
            limit: Math.max(1, Math.min(ACTIVE_LISTINGS_PAGE_SIZE, wanted)),
        });
        total += first.total;
        if (wanted === 0 || accountStart >= pageEnd) continue;
        const ids = first.ids.slice(0, Math.max(0, pageEnd - Math.max(pageStart, accountStart)));
        for (const batch of chunk(ids, ACTIVE_LISTINGS_BATCH_SIZE)) {
            listings.push(...(await deps.mlListingsClient.getItems(accessToken, batch)));
        }
    }

    return { listings, total, page, pageSize: ACTIVE_LISTINGS_PAGE_SIZE };
}
