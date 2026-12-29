import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import { CredentialInUseError } from "../../../core/domain/errors.js";
import type { MLCredentialsRepository, UpdateCredentialInput } from "../../../core/ports/ml-credentials-repository.js";
import { createVerifyAuth } from "../auth.js";

export interface MlCredentialsRoutesDeps {
    mlCredentialsRepository: MLCredentialsRepository;
}

interface CreateCredentialBody {
    label: string;
    clientId: string;
    clientSecret: string;
}

function isNonEmptyString(value: unknown): value is string {
    return typeof value === "string" && value.trim().length > 0;
}

export function registerMlCredentialsRoutes(
    app: FastifyInstance,
    deps: MlCredentialsRoutesDeps,
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    app.get("/ml-credentials", { preHandler: verifyAuth }, async (request) => {
        return deps.mlCredentialsRepository.listCredentials(request.userId!);
    });

    app.post<{ Body: Partial<CreateCredentialBody> }>(
        "/ml-credentials",
        { preHandler: verifyAuth },
        async (request, reply) => {
            const { label, clientId, clientSecret } = request.body;
            if (!isNonEmptyString(label) || !isNonEmptyString(clientId) || !isNonEmptyString(clientSecret)) {
                return reply.status(400).send({ error: "invalid_credential" });
            }

            // Trim here, not just validate — a pasted-in leading/trailing space or newline is a
            // real ML API rejects-with-invalid_client footgun, and this is the one place every
            // caller of this endpoint goes through.
            const credential = await deps.mlCredentialsRepository.createCredential(request.userId!, {
                label: label.trim(),
                clientId: clientId.trim(),
                clientSecret: clientSecret.trim(),
            });
            return reply.status(201).send(credential);
        },
    );

    app.delete<{ Params: { id: string } }>(
        "/ml-credentials/:id",
        { preHandler: verifyAuth },
        async (request, reply) => {
            try {
                await deps.mlCredentialsRepository.deleteCredential(request.userId!, request.params.id);
            } catch (err) {
                if (err instanceof CredentialInUseError) {
                    return reply.status(409).send({ error: "credential_in_use" });
                }
                throw err;
            }
            return reply.status(204).send();
        },
    );

    app.patch<{ Params: { id: string }; Body: Partial<Record<keyof UpdateCredentialInput, unknown>> | null }>(
        "/ml-credentials/:id",
        { preHandler: verifyAuth },
        async (request, reply) => {
            const body = request.body ?? {};
            const input: UpdateCredentialInput = {};
            for (const field of ["label", "clientId", "clientSecret"] as const) {
                const value = body[field];
                if (value === undefined) {
                    continue;
                }
                if (!isNonEmptyString(value)) {
                    return reply.status(400).send({ error: "invalid_credential" });
                }
                input[field] = value.trim();
            }
            if (Object.keys(input).length === 0) {
                return reply.status(400).send({ error: "invalid_credential" });
            }

            try {
                const credential = await deps.mlCredentialsRepository.updateCredential(
                    request.userId!,
                    request.params.id,
                    input,
                );
                if (!credential) {
                    return reply.status(404).send({ error: "credential_not_found" });
                }
                return credential;
            } catch (err) {
                if (err instanceof CredentialInUseError) {
                    return reply.status(409).send({ error: "credential_in_use" });
                }
                throw err;
            }
        },
    );
}
