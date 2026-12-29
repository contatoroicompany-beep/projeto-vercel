export interface MLAuthTokenProvider {
    /** A valid token of the given ML account (the user's primary account when omitted), refreshed if needed. */
    getValidAccessToken(userId: string, mlUserId?: string): Promise<string>;
    /**
     * A valid token of the account that owns this listing — every action on a listing must use
     * its owner's token when the store has several ML accounts. Falls back to the primary account.
     */
    getAccessTokenForItem?(userId: string, mlb: string): Promise<string>;
}

/** The owner's token when the provider can tell, otherwise the primary account's. */
export function tokenForItem(provider: MLAuthTokenProvider, userId: string, mlb: string): Promise<string> {
    return provider.getAccessTokenForItem ? provider.getAccessTokenForItem(userId, mlb) : provider.getValidAccessToken(userId);
}
