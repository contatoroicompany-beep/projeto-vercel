export interface ExtensionTokenInfo {
    id: string;
    label: string | null;
    createdAt: Date;
    lastUsedAt: Date | null;
}

export interface ExtensionTokenRepository {
    /** Stores a token's hash for the user; returns its id. */
    create(userId: string, tokenHash: string, label: string | null): Promise<string>;
    /** The user a token hash belongs to (marking it used), or null when unknown or revoked. */
    resolve(tokenHash: string): Promise<string | null>;
    list(userId: string): Promise<ExtensionTokenInfo[]>;
    revoke(userId: string, id: string): Promise<boolean>;
}
