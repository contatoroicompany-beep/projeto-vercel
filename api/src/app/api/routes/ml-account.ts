import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import type { MLAccountRepository } from "../../../core/ports/ml-account-repository.js";
import type { MLCredentialsRepository } from "../../../core/ports/ml-credentials-repository.js";
import { AuthenticationError } from "../../../core/domain/errors.js";
import { createVerifyAuth } from "../auth.js";

export interface MlAccountSummary {
    mlUserId: string;
    nickname: string | null;
    credentialId: string;
    credentialLabel: string;
    /** The first connected account: used where an operation has no account of its own. */
    primary: boolean;
}

/** The primary account's fields stay at the top level for older painel builds. */
export type MlAccountStatus =
    | { connected: false; accounts: [] }
    | { connected: true; mlUserId: string; credentialId: string; credentialLabel: string; accounts: MlAccountSummary[] };

export function registerMlAccountRoutes(
    app: FastifyInstance,
    deps: { mlAccountRepository: MLAccountRepository; mlCredentialsRepository: MLCredentialsRepository },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    app.get("/ml-account/status", { preHandler: verifyAuth }, async (request): Promise<MlAccountStatus> => {
        if (!request.userId) {
            throw new AuthenticationError("missing user");
        }

        // listAccounts returns whole rows (including tokens) — project only what the web app may see.
        const accounts = await deps.mlAccountRepository.listAccounts(request.userId);
        if (accounts.length === 0) {
            return { connected: false, accounts: [] };
        }

        // A credential should never be missing — ON DELETE RESTRICT prevents deleting one in use —
        // but fall back rather than 500 a read-only status check if it is.
        const summaries: MlAccountSummary[] = await Promise.all(
            accounts.map(async (account, index) => {
                const credential = await deps.mlCredentialsRepository.getCredential(request.userId!, account.credentialId);
                return {
                    mlUserId: account.mlUserId,
                    nickname: account.nickname,
                    credentialId: account.credentialId,
                    credentialLabel: credential?.label ?? "credencial removida",
                    primary: index === 0,
                };
            }),
        );
        const primary = summaries[0]!;
        return { connected: true, mlUserId: primary.mlUserId, credentialId: primary.credentialId, credentialLabel: primary.credentialLabel, accounts: summaries };
    });

    // Local-only disconnect (no revocation at Mercado Livre). Idempotent: 204 even when nothing is linked.
    // ?mlUserId= disconnects one account; without it, every account.
    app.delete<{ Querystring: { mlUserId?: string } }>("/ml-account", { preHandler: verifyAuth }, async (request, reply) => {
        if (!request.userId) {
            throw new AuthenticationError("missing user");
        }

        const mlUserId = typeof request.query.mlUserId === "string" && request.query.mlUserId.trim() !== "" ? request.query.mlUserId.trim() : undefined;
        await deps.mlAccountRepository.unlinkAccount(request.userId, mlUserId);
        return reply.status(204).send();
    });
}
