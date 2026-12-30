export interface MlAccount {
    userId: string;
    mlUserId: string;
    /** The seller's ML nickname; null until fetched. */
    nickname: string | null;
    credentialId: string;
    accessToken: string;
    refreshToken: string;
    expiresAt: Date;
    /** Newest order date imported for this account. */
    salesSyncedThrough: Date | null;
}

export interface MlAccountTokens {
    accessToken: string;
    refreshToken: string;
    expiresAt: Date;
}

// A store can sell through several ML accounts. credentialId records which
// ml_api_credentials row produced each connection — a refresh_token is bound
// to the client_id that obtained it, so refreshing needs the SAME credential
// (see ADR-0013). Methods that take an optional mlUserId act on the user's
// primary (first connected) account when it is omitted.
export interface MLAccountRepository {
    getAccount(userId: string, mlUserId?: string): Promise<MlAccount | null>;
    /** Every account of the user, first connected first. */
    listAccounts(userId: string): Promise<MlAccount[]>;
    updateTokens(userId: string, tokens: MlAccountTokens, mlUserId?: string): Promise<void>;
    /** Connects an account, or refreshes the tokens of one already connected. */
    linkAccount(
        userId: string,
        mlUserId: string,
        credentialId: string,
        tokens: MlAccountTokens,
        nickname?: string | null,
    ): Promise<void>;
    // Idempotent: deletes the given account (every account when mlUserId is omitted); a missing row is a no-op.
    unlinkAccount(userId: string, mlUserId?: string): Promise<void>;
    setSalesSyncedThrough(userId: string, mlUserId: string, syncedThrough: Date | null): Promise<void>;
    // Returns the subset of the given users that have a linked account; does not decrypt tokens.
    listLinkedUserIds(userIds: string[]): Promise<Set<string>>;
    /**
     * Roda `fn` com uma trava exclusiva por conta do Mercado Livre (vale entre processos). A
     * renovação do token precisa dela: o refresh_token é de uso único, e duas renovações ao mesmo
     * tempo invalidam uma à outra.
     */
    withRefreshLock?<T>(userId: string, mlUserId: string, fn: () => Promise<T>): Promise<T>;
}
