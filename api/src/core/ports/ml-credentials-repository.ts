export interface MLCredential {
    id: string;
    userId: string;
    label: string;
    clientId: string;
}

export interface MLCredentialWithSecret extends MLCredential {
    clientSecret: string;
}

export interface CreateCredentialInput {
    label: string;
    clientId: string;
    clientSecret: string;
}

export interface UpdateCredentialInput {
    label?: string;
    clientId?: string;
    clientSecret?: string;
}

// Every method is scoped by userId — nobody reads, resolves, or deletes
// another user's credential. getCredential/deleteCredential return
// null/no-op (not an error) when the id doesn't belong to that user, so
// callers never learn whether the id exists at all (see ADR-0013).
export interface MLCredentialsRepository {
    listCredentials(userId: string): Promise<MLCredential[]>;
    createCredential(userId: string, input: CreateCredentialInput): Promise<MLCredential>;
    getCredential(userId: string, credentialId: string): Promise<MLCredentialWithSecret | null>;
    deleteCredential(userId: string, credentialId: string): Promise<void>;
    // Updates only the provided fields: an omitted clientSecret keeps the stored one, a
    // provided one is re-encrypted. Returns the public fields (never the secret), or null
    // when the id doesn't exist or doesn't belong to userId (same not-found-not-forbidden
    // convention as getCredential). Throws CredentialInUseError when an active connection
    // uses the credential (see ADR-0015).
    updateCredential(
        userId: string,
        credentialId: string,
        input: UpdateCredentialInput,
    ): Promise<MLCredential | null>;
}
