import { MLAccountNotLinkedError, MLAuthError } from "../../core/domain/errors.js";
import type {
    MlAccountTokens,
    MLAccountRepository,
} from "../../core/ports/ml-account-repository.js";
import type { MLCredentialsRepository } from "../../core/ports/ml-credentials-repository.js";
import type { MLAuthTokenProvider } from "../../core/ports/ml-auth-token-provider.js";

const EXPIRY_SKEW_MS = 5 * 60 * 1000;
const DEFAULT_BASE_URL = "https://api.mercadolibre.com";

export interface HttpMLAuthTokenProviderConfig {
    baseUrl?: string;
}

export class HttpMLAuthTokenProvider implements MLAuthTokenProvider {
    private readonly baseUrl: string;

    constructor(
        private readonly mlAccountRepository: MLAccountRepository,
        private readonly mlCredentialsRepository: MLCredentialsRepository,
        config: HttpMLAuthTokenProviderConfig = {},
    ) {
        this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
    }

    // KNOWN RACE (accepted for this slice — see
    // docs/superpowers/specs/2026-09-11-ml-api-client-design.md sec6 and ADR-0008):
    // Mercado Livre's refresh_token is single-use and rotates on every renewal.
    // Two concurrent calls to this method for the SAME userId that both see a
    // near-expired token will race to refresh: whichever POST /oauth/token
    // lands second is using a refresh_token the first call's success already
    // invalidated, and fails. No mutex/single-flight is implemented here —
    // today's only caller is a single worker reading one row per tick. A future
    // concurrent caller (e.g. feat/queue-worker running more than one worker, or
    // overlapping ticks) MUST account for this before relying on concurrent
    // calls to this method for the same userId.
    /** Listing → seller id, learned once per process: a listing never changes owner. */
    private readonly itemOwners = new Map<string, string | null>();

    async getAccessTokenForItem(userId: string, mlb: string): Promise<string> {
        if (!this.itemOwners.has(mlb)) {
            // Public endpoint: the seller of any listing, no token needed.
            const seller = await fetch(`${this.baseUrl}/items/${encodeURIComponent(mlb)}?attributes=seller_id`)
                .then(async (response) => (response.ok ? String(((await response.json()) as { seller_id?: number | string }).seller_id ?? "") || null : null))
                .catch(() => null);
            this.itemOwners.set(mlb, seller);
        }
        const seller = this.itemOwners.get(mlb) ?? null;
        const owned = seller ? await this.mlAccountRepository.getAccount(userId, seller) : null;
        return this.getValidAccessToken(userId, owned?.mlUserId);
    }

    async getValidAccessToken(userId: string, mlUserId?: string): Promise<string> {
        const account = await this.mlAccountRepository.getAccount(userId, mlUserId);
        if (!account) {
            throw new MLAccountNotLinkedError(`no ML account linked for user ${userId}`);
        }

        if (account.expiresAt.getTime() - EXPIRY_SKEW_MS > Date.now()) {
            return account.accessToken;
        }

        const credential = await this.mlCredentialsRepository.getCredential(userId, account.credentialId);
        if (!credential) {
            throw new MLAuthError(`ML credential ${account.credentialId} not found for user ${userId}`);
        }

        const response = await fetch(`${this.baseUrl}/oauth/token`, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                Accept: "application/json",
            },
            body: new URLSearchParams({
                grant_type: "refresh_token",
                client_id: credential.clientId,
                client_secret: credential.clientSecret,
                refresh_token: account.refreshToken,
            }),
        });

        if (!response.ok) {
            const bodyText = await response.text().catch(() => "");
            throw new MLAuthError(`ML token refresh failed (${response.status}): ${bodyText}`);
        }

        const body = (await response.json()) as {
            access_token: string;
            refresh_token: string;
            expires_in: number;
        };

        const tokens: MlAccountTokens = {
            accessToken: body.access_token,
            refreshToken: body.refresh_token,
            expiresAt: new Date(Date.now() + body.expires_in * 1000),
        };
        await this.mlAccountRepository.updateTokens(userId, tokens, account.mlUserId);

        return tokens.accessToken;
    }
}
