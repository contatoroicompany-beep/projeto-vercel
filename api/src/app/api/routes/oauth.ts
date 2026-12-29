import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import { MLApiError, MLAuthError, OAuthStateError } from "../../../core/domain/errors.js";
import type { MLAccountRepository } from "../../../core/ports/ml-account-repository.js";
import type { MLCredentialsRepository } from "../../../core/ports/ml-credentials-repository.js";
import { exchangeAuthorizationCode } from "../../../infra/ml/exchange-authorization-code.js";
import { signOAuthState, verifyOAuthState } from "../oauth-state.js";
import { createVerifyAuth } from "../auth.js";

const DEFAULT_ML_AUTH_BASE_URL = "https://auth.mercadolibre.com";

export interface OAuthRoutesDeps {
    mlAccountRepository: MLAccountRepository;
    mlCredentialsRepository: MLCredentialsRepository;
}

export interface OAuthRoutesConfig {
    getKey: JWTVerifyGetKey;
    issuer: string;
    audience: string;
    stateSecret: string;
    /** Global — same callback endpoint for every credential; each user must register this exact URL in their own ML app. */
    redirectUri: string;
    /** api.mercadolibre.com base — global, not credential-specific. */
    mlApiBaseUrl?: string;
    /** Host of the user-facing authorize page — a different ML domain from the token API. Defaults to auth.mercadolibre.com. */
    mlAuthBaseUrl?: string;
    /** Origin of the web app (apps/web) the callback redirects back to, e.g. http://localhost:3000. */
    webAppUrl: string;
}

type ConnectFailureReason = "access_denied" | "invalid_state" | "exchange_failed" | "server_error";

type ConnectOutcome = { status: "connected" } | { status: "error"; reason: ConnectFailureReason };

function buildWebAppRedirectUrl(webAppUrl: string, outcome: ConnectOutcome): string {
    const url = new URL("/ml-account", webAppUrl);
    url.searchParams.set("status", outcome.status);
    if (outcome.status === "error") {
        url.searchParams.set("reason", outcome.reason);
    }
    return url.toString();
}

function failureReasonFor(error: unknown): ConnectFailureReason {
    if (error instanceof OAuthStateError) {
        return "invalid_state";
    }
    if (error instanceof MLAuthError || error instanceof MLApiError) {
        return "exchange_failed";
    }
    return "server_error";
}

export function registerOAuthRoutes(
    app: FastifyInstance,
    deps: OAuthRoutesDeps,
    config: OAuthRoutesConfig,
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    app.get<{ Querystring: { credentialId?: string } }>(
        "/oauth/ml/start",
        { preHandler: verifyAuth },
        async (request, reply) => {
            const { credentialId } = request.query;
            if (typeof credentialId !== "string" || !credentialId) {
                return reply.status(400).send({ error: "missing_credential_id" });
            }

            const credential = await deps.mlCredentialsRepository.getCredential(request.userId!, credentialId);
            if (!credential) {
                return reply.status(404).send({ error: "credential_not_found" });
            }

            const state = signOAuthState(request.userId!, credentialId, config.stateSecret);
            const url = new URL(`${config.mlAuthBaseUrl ?? DEFAULT_ML_AUTH_BASE_URL}/authorization`);
            url.searchParams.set("response_type", "code");
            url.searchParams.set("client_id", credential.clientId);
            url.searchParams.set("redirect_uri", config.redirectUri);
            url.searchParams.set("state", state);
            return { url: url.toString() };
        },
    );

    // Public on purpose: ML redirects the browser here without an Authorization header, so the
    // signed `state` is the only protection. Every outcome is a redirect back to the web app.
    app.get<{ Querystring: { code?: string; state?: string; error?: string } }>(
        "/oauth/ml/callback",
        async (request, reply) => {
            const { code, state, error } = request.query;

            // ML sends ?error=access_denied (and no code) when the user cancels. The value is
            // never echoed back — its presence alone selects a fixed reason.
            if (error) {
                return reply.redirect(
                    buildWebAppRedirectUrl(config.webAppUrl, { status: "error", reason: "access_denied" }),
                );
            }

            try {
                // Fastify yields string[] for repeated keys despite the Querystring typing.
                if (typeof code !== "string" || typeof state !== "string" || !code || !state) {
                    throw new OAuthStateError("missing code or state");
                }

                const { userId, credentialId } = verifyOAuthState(state, config.stateSecret);
                const credential = await deps.mlCredentialsRepository.getCredential(userId, credentialId);
                if (!credential) {
                    // Deleted between /start and /callback — RESTRICT doesn't cover this window
                    // since the credential isn't linked to an account yet. Same bucket as any
                    // other "this state doesn't lead anywhere valid" failure.
                    throw new OAuthStateError("credential no longer exists");
                }

                const { mlUserId, tokens } = await exchangeAuthorizationCode(code, {
                    clientId: credential.clientId,
                    clientSecret: credential.clientSecret,
                    redirectUri: config.redirectUri,
                    baseUrl: config.mlApiBaseUrl,
                });
                // The nickname tells the accounts apart in the painel; not having it never blocks the connection.
                const nickname = await fetch(`${config.mlApiBaseUrl}/users/me`, { headers: { Authorization: `Bearer ${tokens.accessToken}` } })
                    .then(async (response) => (response.ok ? (((await response.json()) as { nickname?: string }).nickname ?? null) : null))
                    .catch(() => null);
                await deps.mlAccountRepository.linkAccount(userId, mlUserId, credentialId, tokens, nickname);
            } catch (failure) {
                const reason = failureReasonFor(failure);
                // Log exchange_failed too, not just server_error — MLAuthError/MLApiError carry
                // ML's actual response body (e.g. "invalid client_id or client_secret"), and
                // without this it was impossible to tell a bad credential from anything else
                // that maps to the same generic banner. access_denied/invalid_state are normal,
                // expected user-driven outcomes (cancelled, link expired/reused) — not logged.
                if (reason === "server_error" || reason === "exchange_failed") {
                    request.log.error(failure);
                }
                return reply.redirect(buildWebAppRedirectUrl(config.webAppUrl, { status: "error", reason }));
            }

            return reply.redirect(buildWebAppRedirectUrl(config.webAppUrl, { status: "connected" }));
        },
    );
}
