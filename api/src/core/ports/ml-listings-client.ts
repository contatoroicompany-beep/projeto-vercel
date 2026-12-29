import type { MLListingResult } from "../domain/ml-listings.js";

/** ML's item multiget accepts at most this many ids per call. */
export const ML_MULTIGET_MAX_IDS = 20;

export interface ActiveItemIdsPage {
    ids: string[];
    total: number;
}

export interface MLListingsClient {
    listActiveItemIds(
        accessToken: string,
        mlUserId: string,
        page: { offset: number; limit: number },
    ): Promise<ActiveItemIdsPage>;
    /** At most ML_MULTIGET_MAX_IDS ids per call. Results are returned in the order of the requested ids,
     * regardless of the order ML's multiget response uses. */
    getItems(accessToken: string, ids: string[]): Promise<MLListingResult[]>;
}
