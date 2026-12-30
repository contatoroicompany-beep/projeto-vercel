import { resilientFetch } from "./resilient-fetch.js";
import { MLAccountNotLinkedError, MLAuthError } from "../../core/domain/errors.js";
import type {
    MlAccount,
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

    /** Listing → seller id, learned once per process: a listing never changes owner. Só guarda respostas reais. */
    private readonly itemOwners = new Map<string, string>();

    async getAccessTokenForItem(userId: string, mlb: string): Promise<string> {
        let seller = this.itemOwners.get(mlb) ?? null;
        if (seller === null) {
            // Public endpoint: the seller of any listing, no token needed.
            seller = await resilientFetch(`${this.baseUrl}/items/${encodeURIComponent(mlb)}?attributes=seller_id`)
                .then(async (response) => (response.ok ? String(((await response.json()) as { seller_id?: number | string }).seller_id ?? "") || null : null))
                .catch(() => null);
            // Falha de rede não vira "sem dono" para sempre: só guarda quando o Mercado Livre respondeu.
            if (seller !== null) this.itemOwners.set(mlb, seller);
        }
        const owned = seller ? await this.mlAccountRepository.getAccount(userId, seller) : null;
        return this.getValidAccessToken(userId, owned?.mlUserId);
    }

    /** Renovações em andamento neste processo: chamadas iguais esperam a mesma renovação. */
    private readonly inFlight = new Map<string, Promise<string>>();

    async getValidAccessToken(userId: string, mlUserId?: string): Promise<string> {
        const account = await this.mlAccountRepository.getAccount(userId, mlUserId);
        if (!account) {
            throw new MLAccountNotLinkedError(`no ML account linked for user ${userId}`);
        }

        if (this.isFresh(account.expiresAt)) {
            return account.accessToken;
        }

        const key = `${userId}:${account.mlUserId}`;
        const running = this.inFlight.get(key);
        if (running) return running;
        const refresh = this.refreshLocked(userId, account.mlUserId).finally(() => this.inFlight.delete(key));
        this.inFlight.set(key, refresh);
        return refresh;
    }

    private isFresh(expiresAt: Date): boolean {
        return expiresAt.getTime() - EXPIRY_SKEW_MS > Date.now();
    }

    /** Renova sob trava entre processos e relê a conta: outra instância pode já ter renovado. */
    private async refreshLocked(userId: string, mlUserId: string): Promise<string> {
        const run = async (): Promise<string> => {
            const account = await this.mlAccountRepository.getAccount(userId, mlUserId);
            if (!account) {
                throw new MLAccountNotLinkedError(`no ML account linked for user ${userId}`);
            }
            if (this.isFresh(account.expiresAt)) {
                return account.accessToken;
            }
            return this.refresh(userId, account);
        };
        const lock = this.mlAccountRepository.withRefreshLock?.bind(this.mlAccountRepository);
        return lock ? lock(userId, mlUserId, run) : run();
    }

    private async refresh(userId: string, account: MlAccount): Promise<string> {
        const credential = await this.mlCredentialsRepository.getCredential(userId, account.credentialId);
        if (!credential) {
            throw new MLAuthError(`ML credential ${account.credentialId} not found for user ${userId}`);
        }

        const response = await resilientFetch(`${this.baseUrl}/oauth/token`, {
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
        // O novo refresh_token é gravado ANTES de soltar a trava: quem esperava já lê o novo.
        await this.mlAccountRepository.updateTokens(userId, tokens, account.mlUserId);

        return tokens.accessToken;
    }
}
