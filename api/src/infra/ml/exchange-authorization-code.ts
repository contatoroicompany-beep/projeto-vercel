import { MLAuthError } from "../../core/domain/errors.js";
import type { MlAccountTokens } from "../../core/ports/ml-account-repository.js";

export interface ExchangeAuthorizationCodeConfig {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    baseUrl?: string;
}

export interface ExchangeAuthorizationCodeResult {
    mlUserId: string;
    tokens: MlAccountTokens;
}

const DEFAULT_BASE_URL = "https://api.mercadolibre.com";

export async function exchangeAuthorizationCode(
    code: string,
    config: ExchangeAuthorizationCodeConfig,
): Promise<ExchangeAuthorizationCodeResult> {
    const baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;

    const response = await fetch(`${baseUrl}/oauth/token`, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
        },
        body: new URLSearchParams({
            grant_type: "authorization_code",
            client_id: config.clientId,
            client_secret: config.clientSecret,
            code,
            redirect_uri: config.redirectUri,
        }),
    });

    if (!response.ok) {
        const bodyText = await response.text().catch(() => "");
        throw new MLAuthError(`ML authorization_code exchange failed (${response.status}): ${bodyText}`);
    }

    const body = (await response.json()) as {
        access_token: string;
        refresh_token: string;
        expires_in: number;
        user_id: number | string;
    };

    return {
        mlUserId: String(body.user_id),
        tokens: {
            accessToken: body.access_token,
            refreshToken: body.refresh_token,
            expiresAt: new Date(Date.now() + body.expires_in * 1000),
        },
    };
}
